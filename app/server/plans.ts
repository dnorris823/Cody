// Plans (issue 201): an event with a date, and the tasks to do for it. The tasks
// are rows in `chores`, written through repo.ts like any other. Every change
// here that touches several rows is one batch, so one undo takes it all back.

import { isYmd } from "../shared/calendarDates.ts";
import { guardWrite, NeverStoreError } from "../shared/neverStore.ts";
import { daysFrom, planCard, planDates, withTasks } from "../shared/plans.ts";
import { isFinished } from "../shared/tasks.ts";
import type { Chore, Plan, PlanCard, PlanKind, User } from "../shared/types.ts";
import { addDays, localDate } from "./dates.ts";
import type { Db } from "./db.ts";
import {
  type Actor,
  addWait,
  archiveChore,
  type ChoreInput,
  ChoreInputError,
  createChore,
  followEvent,
  getChore,
  inBatch,
  listChores,
  MADE_COLUMNS,
  madeValues,
  markChecked,
  NotFoundError,
  PlanError,
  recordChange,
  restoreChore,
  saveChoreSteps,
  toMade,
} from "./repo.ts";

type Row = Record<string, unknown>;

// A task counts as done once it has a completion, as `isFinished` has it.
const PLAN_SELECT = `
  SELECT p.*,
         (SELECT COUNT(*) FROM chores c WHERE c.plan_id = p.id AND c.archived = 0) AS tasks,
         (SELECT COUNT(*) FROM chores c WHERE c.plan_id = p.id AND c.archived = 0
            AND EXISTS (SELECT 1 FROM completions d WHERE d.chore_id = c.id)) AS done,
         t.title AS template_title
  FROM plans p LEFT JOIN plan_templates t ON t.id = p.template_id AND t.archived = 0
  WHERE p.archived = 0
`;

function toPlan(row: Row): Plan {
  return {
    id: row.id as number,
    title: row.title as string,
    kind: row.kind as PlanKind,
    eventOn: row.event_on as string,
    endsOn: row.ends_on as string,
    closedAt: (row.closed_at as string | null) ?? null,
    createdAt: row.created_at as string,
    tasks: row.tasks as number,
    done: row.done as number,
    template:
      row.template_title === null
        ? null
        : { id: row.template_id as number, title: row.template_title as string },
    made: toMade(row),
  };
}

/** Every plan nobody removed, open or closed, soonest first. */
export function listPlans(db: Db): Plan[] {
  return (db.prepare(`${PLAN_SELECT} ORDER BY p.event_on, p.title, p.id`).all() as Row[]).map(
    toPlan,
  );
}

export function getPlan(db: Db, id: number): Plan {
  const row = db.prepare(`${PLAN_SELECT} AND p.id = ?`).get(id) as Row | undefined;
  if (!row) throw new NotFoundError("That plan isn't here any more.");
  return toPlan(row);
}

/** A plan's tasks, done or not. */
export function tasksIn(db: Db, actor: Actor, timezone: string, planId: number): Chore[] {
  return listChores(db, timezone, actor.userId).filter((c) => c.plan?.id === planId);
}

/** The plan cards on one person's Summary page, soonest event first. */
export function planCards(db: Db, me: User, timezone: string, at = new Date()): PlanCard[] {
  const plans = listPlans(db).filter((p) => p.closedAt === null);
  if (plans.length === 0) return [];
  const chores = listChores(db, timezone, me.id, at);
  const today = localDate(at, timezone);
  const offered = new Set(
    (
      db.prepare("SELECT plan_id FROM event_offers WHERE plan_id IS NOT NULL").all() as Array<{
        plan_id: number;
      }>
    ).map((r) => r.plan_id),
  );
  // Today and tomorrow, so the other person sees what their offer became.
  const fresh = (plan: Plan) =>
    offered.has(plan.id) && localDate(new Date(plan.createdAt), timezone) >= addDays(today, -1);
  return plans.flatMap((plan) => planCard(plan, chores, me.id, today, fresh(plan)) ?? []);
}

/** A task for a new plan. Its dates are `dueOffset` or `dueOn`, and `showDays`. */
export type PlanTaskInput = Partial<Omit<ChoreInput, "cadence" | "planId">> & { title: string };

export interface PlanInput {
  title: string;
  kind: PlanKind;
  /** The event's first day, as YYYY-MM-DD. */
  eventOn: string;
  /** The last day. Null or left out means the same as `eventOn`. */
  endsOn?: string | null;
}

function checkDays(eventOn: string, endsOn: string): void {
  if (!isYmd(eventOn) || !isYmd(endsOn)) {
    throw new ChoreInputError("A plan's days are real days, written YYYY-MM-DD.");
  }
  if (endsOn < eventOn) throw new ChoreInputError("A plan can't end before it starts.");
}

/**
 * Make a plan with its tasks, all or nothing, as one line in the history. The
 * tasks come back in the order they were given. Each belongs to nobody unless it
 * says otherwise. `templateId` is the template the tasks came from.
 */
export function createPlan(
  db: Db,
  actor: Actor,
  timezone: string,
  input: PlanInput & { tasks?: readonly PlanTaskInput[]; templateId?: number | null },
): { plan: Plan; tasks: Chore[] } {
  const title = input.title.trim();
  guardWrite(title);
  const endsOn = input.endsOn ?? input.eventOn;
  checkDays(input.eventOn, endsOn);
  return inBatch(db, () => {
    const at = new Date().toISOString();
    const id = Number(
      db
        .prepare(
          // Someone may have removed the template while the sheet was open.
          `INSERT INTO plans (title, kind, event_on, ends_on, created_at, template_id, ${MADE_COLUMNS})
           VALUES (?, ?, ?, ?, ?, (SELECT id FROM plan_templates WHERE id = ? AND archived = 0),
                   ?, ?, ?, ?, ?)`,
        )
        .run(
          title,
          input.kind,
          input.eventOn,
          endsOn,
          at,
          input.templateId ?? null,
          ...madeValues(actor, at),
        ).lastInsertRowid,
    );
    const wanted = input.tasks ?? [];
    recordChange(
      db,
      actor,
      {
        entity: "plan",
        entityId: id,
        action: "create",
        summary: `Made the plan ${title}${withTasks(wanted.length)}`,
      },
      null,
      getPlan(db, id),
    );
    const tasks = wanted.map((task) =>
      createChore(db, actor, timezone, {
        areaId: null,
        assigneeId: null,
        ...task,
        cadence: "once",
        planId: id,
      }),
    );
    return { plan: getPlan(db, id), tasks };
  });
}

/** A task to save with a new plan, with its steps and what it waits for. */
export interface NewPlanTask extends PlanTaskInput {
  steps?: readonly string[];
  /** Where in the list of tasks the ones it waits for are. */
  waitsFor?: readonly number[];
}

/**
 * Save a plan someone looked over, with its tasks, their steps and their waits
 * (issue 202). It is all or nothing, and one line in the history with one undo.
 * A task the never-store guard refuses saves none of them, and the error says
 * which one without repeating it. Any draft saves through here, whoever wrote it.
 */
export function savePlan(
  db: Db,
  actor: Actor,
  timezone: string,
  input: PlanInput & { tasks?: readonly NewPlanTask[]; templateId?: number | null },
): { plan: Plan; tasks: Chore[] } {
  const wanted = input.tasks ?? [];
  for (const [i, task] of wanted.entries()) {
    try {
      guardWrite(task.title, ...(task.steps ?? []));
    } catch (error) {
      if (!(error instanceof NeverStoreError)) throw error;
      throw new NeverStoreError(`Nothing was saved. Task ${i + 1}: ${error.message}`);
    }
  }
  return inBatch(db, () => {
    // The plan goes first, so it names the line in the history.
    const { plan, tasks } = createPlan(db, actor, timezone, {
      ...input,
      tasks: wanted.map(({ steps: _steps, waitsFor: _waitsFor, ...task }) => task),
    });
    const idAt = (i: number) => {
      const task = tasks[i];
      if (!task) throw new ChoreInputError("A task waits for one that isn't in the plan.");
      return task.id;
    };
    for (const [i, { steps, waitsFor }] of wanted.entries()) {
      if (steps && steps.length > 0) {
        saveChoreSteps(db, actor, timezone, idAt(i), [...steps]);
      }
      for (const first of waitsFor ?? []) addWait(db, actor, timezone, idAt(i), idAt(first));
    }
    return { plan, tasks: tasks.map((t) => getChore(db, t.id, timezone, actor.userId)) };
  });
}

/**
 * Change a plan. A new first day moves every unfinished task that counts from
 * it. Exact dates and finished tasks stay. It moves the last day too, so the
 * event keeps its length, unless `endsOn` says otherwise.
 */
export function updatePlan(
  db: Db,
  actor: Actor,
  timezone: string,
  id: number,
  input: Partial<PlanInput>,
): Plan {
  const newTitle = input.title?.trim();
  guardWrite(newTitle);
  return inBatch(db, () => {
    const before = getPlan(db, id);
    if (before.closedAt !== null) {
      throw new PlanError(
        `${before.title} is closed. To change it, undo that on the History page.`,
      );
    }
    const title = newTitle ?? before.title;
    const eventOn = input.eventOn ?? before.eventOn;
    if (!isYmd(eventOn)) checkDays(eventOn, eventOn);
    const endsOn =
      input.endsOn === undefined
        ? addDays(before.endsOn, daysFrom(before.eventOn, eventOn))
        : (input.endsOn ?? eventOn);
    checkDays(eventOn, endsOn);
    markChecked(db, actor, "plan", id);
    db.prepare("UPDATE plans SET title = ?, kind = ?, event_on = ?, ends_on = ? WHERE id = ?").run(
      title,
      input.kind ?? before.kind,
      eventOn,
      endsOn,
      id,
    );
    const after = getPlan(db, id);
    const moving =
      before.eventOn === eventOn
        ? []
        : tasksIn(db, actor, timezone, id).filter(
            (c) => c.plan !== null && c.plan.dueOffset !== null && !isFinished(c),
          );
    let summary = `Changed the plan ${title}`;
    if (before.eventOn !== eventOn) {
      summary = `Moved ${title} to ${planDates(after)}${withTasks(moving.length)}`;
    } else if (before.endsOn !== endsOn) {
      summary = `${title} is now ${planDates(after)}`;
    } else if (before.title !== title) {
      summary = `Renamed the plan ${before.title} to ${title}`;
    }
    recordChange(
      db,
      actor,
      { entity: "plan", entityId: id, action: "update", summary },
      before,
      after,
    );
    for (const task of moving) followEvent(db, actor, timezone, task.id);
    return after;
  });
}

/** Remove a plan and every task in it. Points already earned stay. */
export function archivePlan(db: Db, actor: Actor, timezone: string, id: number): void {
  inBatch(db, () => {
    const before = getPlan(db, id);
    recordChange(
      db,
      actor,
      {
        entity: "plan",
        entityId: id,
        action: "archive",
        summary: `Removed the plan ${before.title}${withTasks(before.tasks)}`,
      },
      before,
    );
    for (const task of tasksIn(db, actor, timezone, id)) {
      archiveChore(db, actor, timezone, task.id);
    }
    // Last, so each task's own entry still says which plan it was in.
    db.prepare("UPDATE plans SET archived = 1 WHERE id = ?").run(id);
  });
}

/**
 * Bring back a removed plan with the tasks that went with it. `taskIds` are
 * those tasks, so one that someone removed earlier stays removed. Used by undo.
 */
export function restorePlan(
  db: Db,
  actor: Actor,
  timezone: string,
  id: number,
  taskIds: readonly number[],
): Plan {
  return inBatch(db, () => {
    db.prepare("UPDATE plans SET archived = 0 WHERE id = ?").run(id);
    const { title } = getPlan(db, id);
    recordChange(db, actor, {
      entity: "plan",
      entityId: id,
      action: "restore",
      summary: `Brought back the plan ${title}${withTasks(taskIds.length)}`,
    });
    for (const taskId of taskIds) restoreChore(db, actor, timezone, taskId);
    return getPlan(db, id);
  });
}
