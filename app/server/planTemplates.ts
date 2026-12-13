// Plan templates (issue 203): lists of tasks to start a plan from. A template keeps
// what there is to do and when, counted from the event. It has no dates and no
// people. Every write here goes through the guard and appends a history entry, like
// the ones in repo.ts. The comparing is in shared/planTemplates.ts.

import { guardWrite, NeverStoreError } from "../shared/neverStore.ts";
import { wouldCircle } from "../shared/planDraft.ts";
import { byPlanOrder, daysFrom, PLAN_DAYS_MAX, withTasks } from "../shared/plans.ts";
import {
  applyChanges,
  byTemplateDay,
  matchTasks,
  templateChanges,
} from "../shared/planTemplates.ts";
import { cleanSteps } from "../shared/steps.ts";
import { isFinished } from "../shared/tasks.ts";
import type {
  Chore,
  Plan,
  PlanKind,
  PlanTemplate,
  PlanTemplateTask,
  TemplateChange,
} from "../shared/types.ts";
import { addDays, localDate } from "./dates.ts";
import { type Db, transaction } from "./db.ts";
import { getPlan, listPlans } from "./plans.ts";
import {
  type Actor,
  ChoreInputError,
  listChores,
  listTags,
  NotFoundError,
  recordChange,
} from "./repo.ts";

type Row = Record<string, unknown>;

/** A template that can't be saved, such as a second one with the same name. */
export class TemplateError extends Error {
  override name = "TemplateError";
}

/** Every template nobody removed, by name. */
export function listPlanTemplates(db: Db): PlanTemplate[] {
  const live = new Set(listTags(db).map((t) => t.id));
  const tasks = new Map<number, PlanTemplateTask[]>();
  const rows = db
    .prepare("SELECT * FROM plan_template_tasks ORDER BY template_id, position")
    .all() as Row[];
  for (const row of rows) {
    const id = row.template_id as number;
    const task: PlanTemplateTask = {
      title: row.title as string,
      dueOffset: row.due_offset as number,
      fromEnd: row.from_end === 1,
      showDays: row.show_days as number,
      estimateMinutes: (row.estimate_minutes as number | null) ?? null,
      steps: JSON.parse(row.steps as string) as string[],
      tagIds: (JSON.parse(row.tag_ids as string) as number[]).filter((tag) => live.has(tag)),
      waitsFor: JSON.parse(row.waits_for as string) as number[],
    };
    tasks.set(id, [...(tasks.get(id) ?? []), task]);
  }
  const templates = db
    .prepare("SELECT * FROM plan_templates WHERE archived = 0 ORDER BY title COLLATE NOCASE, id")
    .all() as Row[];
  return templates.map((row) => ({
    id: row.id as number,
    title: row.title as string,
    kind: row.kind as PlanKind,
    tasks: tasks.get(row.id as number) ?? [],
  }));
}

export function getPlanTemplate(db: Db, id: number): PlanTemplate {
  const template = listPlanTemplates(db).find((t) => t.id === id);
  if (!template) throw new NotFoundError("That template isn't here any more.");
  return template;
}

/** Throw if another template already has this name, whatever its case. */
function checkTitle(db: Db, title: string, ownId: number | null): void {
  if (title === "") throw new ChoreInputError("A template needs a name.");
  const key = title.toLowerCase();
  const taken = listPlanTemplates(db).find((t) => t.id !== ownId && t.title.toLowerCase() === key);
  if (taken) {
    throw new TemplateError(
      `There is already a template called ${taken.title}. Pick another name.`,
    );
  }
}

/**
 * Guard, check and tidy the tasks, and put them in day order with their waits. A
 * tag that is gone drops out, so undo works after someone deleted one.
 */
function cleanTasks(db: Db, tasks: readonly PlanTemplateTask[]): PlanTemplateTask[] {
  if (tasks.length === 0) throw new ChoreInputError("A template needs at least one task.");
  const live = new Set(listTags(db).map((t) => t.id));
  const waits = new Map<number, readonly number[]>();
  for (const [i, task] of tasks.entries()) {
    try {
      guardWrite(task.title, ...task.steps);
    } catch (error) {
      if (!(error instanceof NeverStoreError)) throw error;
      throw new NeverStoreError(`Nothing was saved. Task ${i + 1}: ${error.message}`);
    }
    const { dueOffset, showDays } = task;
    if (task.title.trim() === "") throw new ChoreInputError("Every task needs a name.");
    if (!(Number.isInteger(dueOffset) && Math.abs(dueOffset) <= PLAN_DAYS_MAX)) {
      throw new ChoreInputError(`A plan's task is at most ${PLAN_DAYS_MAX} days from the event.`);
    }
    if (!(Number.isInteger(showDays) && showDays >= 0 && showDays <= PLAN_DAYS_MAX)) {
      throw new ChoreInputError(
        `A plan's task shows from 0 to ${PLAN_DAYS_MAX} days before it is due.`,
      );
    }
    for (const first of task.waitsFor) {
      if (!tasks[first]) {
        throw new ChoreInputError("A task waits for one that isn't in the template.");
      }
      if (wouldCircle(waits, i, first)) {
        throw new TemplateError(`"${task.title}" would wait for itself, around a circle.`);
      }
      waits.set(i, [...(waits.get(i) ?? []), first]);
    }
  }
  const order = [...tasks.keys()].sort((a, b) =>
    byTemplateDay(tasks[a] as PlanTemplateTask, tasks[b] as PlanTemplateTask),
  );
  return order.map((at) => {
    const task = tasks[at] as PlanTemplateTask;
    return {
      ...task,
      title: task.title.trim(),
      steps: cleanSteps(task.steps),
      tagIds: [...new Set(task.tagIds)].filter((id) => live.has(id)),
      waitsFor: [...new Set(task.waitsFor)].map((first) => order.indexOf(first)),
    };
  });
}

function writeTasks(db: Db, id: number, tasks: readonly PlanTemplateTask[]): void {
  db.prepare("DELETE FROM plan_template_tasks WHERE template_id = ?").run(id);
  const insert = db.prepare(
    `INSERT INTO plan_template_tasks
       (template_id, position, title, due_offset, from_end, show_days, estimate_minutes, steps, tag_ids, waits_for)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const [position, task] of cleanTasks(db, tasks).entries()) {
    insert.run(
      id,
      position,
      task.title,
      task.dueOffset,
      task.fromEnd ? 1 : 0,
      task.showDays,
      task.estimateMinutes,
      JSON.stringify(task.steps),
      JSON.stringify(task.tagIds),
      JSON.stringify(task.waitsFor),
    );
  }
}

export type PlanTemplateInput = Omit<PlanTemplate, "id">;

/** Change a template. `tasks` is the whole list. Plans already made from it stay as they are. */
export function updatePlanTemplate(
  db: Db,
  actor: Actor,
  id: number,
  input: Partial<PlanTemplateInput>,
): PlanTemplate {
  const newTitle = input.title?.trim();
  guardWrite(newTitle);
  return transaction(db, () => {
    const before = getPlanTemplate(db, id);
    const title = newTitle ?? before.title;
    checkTitle(db, title, id);
    db.prepare("UPDATE plan_templates SET title = ?, kind = ? WHERE id = ?").run(
      title,
      input.kind ?? before.kind,
      id,
    );
    if (input.tasks) writeTasks(db, id, input.tasks);
    const after = getPlanTemplate(db, id);
    recordChange(
      db,
      actor,
      {
        entity: "plan_template",
        entityId: id,
        action: "update",
        summary:
          before.title === after.title
            ? `Changed the ${after.title} template`
            : `Renamed the ${before.title} template to ${after.title}`,
      },
      before,
      after,
    );
    return after;
  });
}

/** Remove a template. Plans made from it stay. */
export function archivePlanTemplate(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const before = getPlanTemplate(db, id);
    db.prepare("UPDATE plan_templates SET archived = 1 WHERE id = ?").run(id);
    recordChange(
      db,
      actor,
      {
        entity: "plan_template",
        entityId: id,
        action: "archive",
        summary: `Removed the ${before.title} template`,
      },
      before,
    );
  });
}

/** Bring back a removed template, for the plans made from it too. Used by undo. */
export function restorePlanTemplate(db: Db, actor: Actor, id: number): PlanTemplate {
  return transaction(db, () => {
    const row = db.prepare("SELECT title FROM plan_templates WHERE id = ?").get(id) as
      | { title: string }
      | undefined;
    if (!row) throw new NotFoundError("That template isn't here any more.");
    checkTitle(db, row.title, id);
    db.prepare("UPDATE plan_templates SET archived = 0 WHERE id = ?").run(id);
    const template = getPlanTemplate(db, id);
    recordChange(db, actor, {
      entity: "plan_template",
      entityId: id,
      action: "restore",
      summary: `Brought back the ${template.title} template`,
    });
    return template;
  });
}

// ---------------------------------------------------------------- from a plan

/** Whether a task moved because something before it was done after its due day. */
function delayed(chore: Chore, byId: ReadonlyMap<number, Chore>, timezone: string): boolean {
  return chore.waitsFor.some(({ id, lateDays }) => {
    const first = byId.get(id);
    if (!first || lateDays === 0) return false;
    const doneLate =
      first.lastDoneAt !== null &&
      first.dueOn !== null &&
      localDate(new Date(first.lastDoneAt), timezone) > first.dueOn;
    return doneLate || delayed(first, byId, timezone);
  });
}

/**
 * A plan's tasks as a template keeps them, done or not. An exact date becomes days
 * from the event. `template` is the one to compare with, if any.
 *
 * A day that only this one time changed stays out. A task that moved because
 * another ran late goes back to its own day. So does one that was due the day
 * someone made the plan, because the plan started too late for its usual day.
 */
function tasksOf(
  plan: Plan,
  chores: readonly Chore[],
  timezone: string,
  template: PlanTemplate | null,
): PlanTemplateTask[] {
  const byId = new Map(chores.map((c) => [c.id, c]));
  const mine = chores.filter((c) => c.plan?.id === plan.id).sort(byPlanOrder);
  const length = daysFrom(plan.eventOn, plan.endsOn);
  const planned = (chore: Chore): number => {
    const now = chore.plan?.dueOffset ?? daysFrom(plan.eventOn, chore.dueOn ?? plan.eventOn);
    if (!delayed(chore, byId, timezone)) return now;
    const late = Math.max(...chore.waitsFor.map((w) => w.lateDays));
    // A task that ran out of room moved fewer days than the delay. It still comes
    // after what it waits for.
    const firsts = chore.waitsFor.flatMap(({ id }) => {
      const first = byId.get(id);
      return first?.plan?.id === plan.id ? [planned(first)] : [];
    });
    return Math.min(now, Math.max(now - late, ...firsts));
  };
  const tasks = mine.map((chore): PlanTemplateTask => {
    const offset = Math.max(-PLAN_DAYS_MAX, Math.min(PLAN_DAYS_MAX, planned(chore)));
    const fromEnd = offset > length;
    return {
      title: chore.title,
      dueOffset: fromEnd ? offset - length : offset,
      fromEnd,
      showDays: chore.plan?.showDays ?? 0,
      estimateMinutes: chore.typedEstimateMinutes,
      steps: chore.steps.map((s) => s.text),
      tagIds: chore.tags.map((t) => t.id),
      // Only a wait inside the plan. What it waits for elsewhere may be long gone.
      waitsFor: chore.waitsFor
        .map((w) => mine.findIndex((c) => c.id === w.id))
        .filter((at) => at >= 0),
    };
  });
  if (template === null) return tasks;
  const matched = matchTasks(template.tasks, tasks);
  return tasks.map((task, i) => {
    const [was, chore] = [matched[i], mine[i] as Chore];
    if (!was) return task;
    const usual = addDays(was.fromEnd ? plan.endsOn : plan.eventOn, was.dueOffset);
    const madeOn = localDate(new Date(chore.createdAt), timezone);
    const tooLate = chore.dueOn === madeOn && usual < madeOn;
    return tooLate || delayed(chore, byId, timezone)
      ? { ...task, dueOffset: was.dueOffset, fromEnd: was.fromEnd }
      : task;
  });
}

/**
 * Save a plan's tasks as a new template. The plan keeps the link to it, unless it
 * came from another one that is still here.
 */
export function saveAsTemplate(
  db: Db,
  actor: Actor,
  timezone: string,
  planId: number,
  input: { title: string },
): PlanTemplate {
  const title = input.title.trim();
  guardWrite(title);
  return transaction(db, () => {
    const plan = getPlan(db, planId);
    checkTitle(db, title, null);
    const tasks = tasksOf(plan, listChores(db, timezone, actor.userId), timezone, null);
    const id = Number(
      db
        .prepare("INSERT INTO plan_templates (title, kind, created_at) VALUES (?, ?, ?)")
        .run(title, plan.kind, new Date().toISOString()).lastInsertRowid,
    );
    writeTasks(db, id, tasks);
    if (plan.template === null) {
      db.prepare("UPDATE plans SET template_id = ? WHERE id = ?").run(id, planId);
    }
    const template = getPlanTemplate(db, id);
    recordChange(
      db,
      actor,
      {
        entity: "plan_template",
        entityId: id,
        action: "create",
        summary:
          title === plan.title
            ? `Saved ${title} as a template${withTasks(tasks.length)}`
            : `Saved ${plan.title} as the template ${title}${withTasks(tasks.length)}`,
      },
      null,
      template,
    );
    return template;
  });
}

/** A plan, the template it came from, and its tasks as that template would keep them. */
function comparison(db: Db, actor: Actor, timezone: string, planId: number) {
  const plan = getPlan(db, planId);
  if (plan.template === null) {
    throw new NotFoundError("This plan didn't come from a template that is still here.");
  }
  const template = getPlanTemplate(db, plan.template.id);
  const chores = listChores(db, timezone, actor.userId);
  return { plan, template, tasks: tasksOf(plan, chores, timezone, template) };
}

/** What updating the plan's template would change. An empty list when they match. */
export function changesForTemplate(
  db: Db,
  actor: Actor,
  timezone: string,
  planId: number,
): { template: Pick<PlanTemplate, "id" | "title">; changes: TemplateChange[] } {
  const { template, tasks } = comparison(db, actor, timezone, planId);
  const names = new Map(listTags(db).map((t) => [t.id, t.name]));
  return {
    template: { id: template.id, title: template.title },
    changes: templateChanges(template.tasks, tasks, (id) => names.get(id) ?? "a tag"),
  };
}

/**
 * Update the template a plan came from with the plan's tasks. The name and the kind
 * stay. `leaveOut` holds the keys of the changes a person unticked.
 */
export function updateTemplateFromPlan(
  db: Db,
  actor: Actor,
  timezone: string,
  planId: number,
  leaveOut: readonly string[] = [],
): PlanTemplate {
  return transaction(db, () => {
    const { template, tasks } = comparison(db, actor, timezone, planId);
    return updatePlanTemplate(db, actor, template.id, {
      tasks: applyChanges(template.tasks, tasks, new Set(leaveOut)),
    });
  });
}

// ---------------------------------------------------------------- for Cody

/** How many past plans Cody sees, and how many of those with their tasks. */
export const PAST_PLANS = 20;
export const PAST_PLANS_IN_FULL = 3;

/** A task in the words a draft's answer uses, so Cody can copy it. Blank fields stay out. */
function forCody(task: PlanTemplateTask, i: number) {
  return {
    n: i + 1,
    title: task.title,
    ...(task.fromEnd ? { days_after: task.dueOffset } : { days_before: 0 - task.dueOffset }),
    show_days: task.showDays,
    ...(task.estimateMinutes === null ? {} : { minutes: task.estimateMinutes }),
    ...(task.steps.length === 0 ? {} : { steps: task.steps }),
    ...(task.tagIds.length === 0 ? {} : { tag_ids: task.tagIds }),
    ...(task.waitsFor.length === 0 ? {} : { waits_for: task.waitsFor.map((first) => first + 1) }),
  };
}

/** The plans that are over, the latest first. */
export function listPastPlans(db: Db, timezone: string, at = new Date()): Plan[] {
  const today = localDate(at, timezone);
  return listPlans(db)
    .filter((p) => p.tasks > 0 && (p.closedAt !== null || p.endsOn < today))
    .reverse()
    .slice(0, PAST_PLANS);
}

/**
 * The templates and past plans Cody can start a plan from. Only the ones of `kinds`
 * come with their tasks, so the answer stays short however many there are.
 */
export function planLibrary(db: Db, timezone: string, kinds: readonly PlanKind[], at = new Date()) {
  const chores = listChores(db, timezone, null, at);
  let full = 0;
  return {
    templates: listPlanTemplates(db).map(({ id, title, kind, tasks }) => ({
      id,
      title,
      kind,
      ...(kinds.includes(kind) ? { tasks: tasks.map(forCody) } : {}),
    })),
    pastPlans: listPastPlans(db, timezone, at).map((plan) => {
      const { id, title, kind, eventOn, endsOn } = plan;
      const about = { id, title, kind, eventOn, endsOn };
      if (!kinds.includes(kind) || full >= PAST_PLANS_IN_FULL) return about;
      full++;
      const left = chores.filter((c) => c.plan?.id === id && !isFinished(c)).map((c) => c.title);
      return {
        ...about,
        tasks: tasksOf(plan, chores, timezone, null).map(forCody),
        ...(left.length > 0 ? { neverDone: left } : {}),
      };
    }),
  };
}
