// Closing a plan once its event is over (issue 204). Summary asks everyone what to do
// with the tasks nobody finished, and the first person to close the plan settles it.
// A plan with nothing left closes itself, and so does one nobody answered for a week.
// Closing is one batch, so one undo opens the plan again with its tasks.

import { byPlanOrder, isOver, leftoversLabel } from "../shared/plans.ts";
import { isFinished } from "../shared/tasks.ts";
import type { Chore, Plan } from "../shared/types.ts";
import { addDays, localDate } from "./dates.ts";
import type { Db } from "./db.ts";
import { getPlan, listPlans, tasksIn } from "./plans.ts";
import {
  type Actor,
  archiveChore,
  inBatch,
  leavePlan,
  PlanError,
  recordChange,
  restoreChore,
  updateChore,
  userName,
} from "./repo.ts";
import type { Job } from "./scheduler.ts";

/** How many days the question waits for an answer before the plan closes itself. */
export const ANSWER_DAYS = 7;

const CODY: Actor = { userId: null, via: "cody" };

/** Who closed a plan, and when someone last opened it again. From the history. */
function lastEntry(db: Db, planId: number, action: "close" | "reopen") {
  return db
    .prepare(
      `SELECT actor_id, at FROM history WHERE entity = 'plan' AND entity_id = ? AND action = ?
       ORDER BY id DESC LIMIT 1`,
    )
    .get(planId, action) as { actor_id: number | null; at: string } | undefined;
}

/** Close a plan in one batch. `keep` are tasks that go on without it. The rest go. */
function settle(
  db: Db,
  actor: Actor,
  timezone: string,
  before: Plan,
  keep: readonly number[],
  says: string,
): Plan {
  return inBatch(db, () => {
    const left = tasksIn(db, actor, timezone, before.id)
      .filter((c) => !isFinished(c))
      .sort(byPlanOrder);
    const kept = left.filter((c) => keep.includes(c.id));
    const dropped = left.filter((c) => !keep.includes(c.id));
    const closedAt = new Date().toISOString();
    db.prepare("UPDATE plans SET closed_at = ? WHERE id = ?").run(closedAt, before.id);
    const did = leftoversLabel(dropped.length, kept.length);
    const joined = dropped.length > 0 && kept.length > 0 ? `, ${did}` : ` and ${did}`;
    // It goes first, so it names the line in the history.
    recordChange(
      db,
      actor,
      {
        entity: "plan",
        entityId: before.id,
        action: "close",
        summary: did === null ? says : says + joined,
      },
      before,
      { ...before, closedAt },
    );
    for (const { id } of kept) leavePlan(db, actor, timezone, id);
    // Nothing waits for a task that is gone, so this frees whatever waited for it.
    for (const { id } of dropped) archiveChore(db, actor, timezone, id);
    return getPlan(db, before.id);
  });
}

/**
 * "Close the plan". The tasks in `keep` become tasks of their own, with no due day, and
 * every other task that isn't done goes. An id that isn't one of them does nothing,
 * because someone may have done it since. Throws a PlanError when the event isn't over,
 * so a plan that just moved keeps its tasks, and when someone closed it already.
 */
export function closePlan(
  db: Db,
  actor: Actor,
  timezone: string,
  id: number,
  keep: readonly number[],
): Plan {
  const plan = getPlan(db, id);
  if (plan.closedAt !== null) {
    const by = lastEntry(db, id, "close")?.actor_id ?? null;
    throw new PlanError(`${by === null ? "Cody" : userName(db, by)} already closed ${plan.title}.`);
  }
  if (!isOver(plan, localDate(new Date(), timezone))) {
    throw new PlanError(`${plan.title} isn't over yet.`);
  }
  return settle(db, actor, timezone, plan, keep, `Closed ${plan.title}`);
}

/**
 * Open a plan again. `dropped` and `kept` are the tasks that left when it closed. A
 * kept one that someone removed, made repeat or put in another plan since stays as it
 * is. Used by undo.
 */
export function reopenPlan(
  db: Db,
  actor: Actor,
  timezone: string,
  id: number,
  dropped: readonly number[],
  kept: readonly Chore[],
): Plan {
  return inBatch(db, () => {
    db.prepare("UPDATE plans SET closed_at = NULL WHERE id = ?").run(id);
    const { title } = getPlan(db, id);
    recordChange(db, actor, {
      entity: "plan",
      entityId: id,
      action: "reopen",
      summary: `Opened ${title} again`,
    });
    for (const taskId of dropped) restoreChore(db, actor, timezone, taskId);
    const alone = db.prepare(
      "SELECT 1 FROM chores WHERE id = ? AND archived = 0 AND cadence = 'once' AND plan_id IS NULL",
    );
    for (const was of kept) {
      if (!was.plan || !alone.get(was.id)) continue;
      const { dueOffset, showDays } = was.plan;
      updateChore(
        db,
        actor,
        timezone,
        was.id,
        { planId: id, dueOffset, showDays, ...(dueOffset === null ? { dueOn: was.dueOn } : {}) },
        {
          lateDays: Object.fromEntries(was.waitsFor.map((w) => [w.id, w.lateDays])),
          summary: `"${was.title}" is back in ${title}`,
        },
      );
    }
    return getPlan(db, id);
  });
}

/**
 * The first day an open plan closes itself: the day after the event, or a week later
 * while there is something to ask about. The week starts no sooner than the last task's
 * own day, so "Unpack" is never dropped before it is due. It starts again when someone
 * opens the plan again, or the next tick would undo their undo.
 */
function closesOn(db: Db, plan: Plan, left: readonly Chore[], timezone: string): string {
  const reopened = lastEntry(db, plan.id, "reopen");
  if (left.length === 0 && !reopened) return addDays(plan.endsOn, 1);
  const days = [
    plan.endsOn,
    ...left.flatMap((c) => c.dueOn ?? []),
    ...(reopened ? [localDate(new Date(reopened.at), timezone)] : []),
  ];
  return addDays(
    days.reduce((a, b) => (b > a ? b : a)),
    ANSWER_DAYS + 1,
  );
}

/** Close every plan that nobody has to answer for, or that nobody did. */
export function closeOldPlans(db: Db, timezone: string, at = new Date()): void {
  const today = localDate(at, timezone);
  for (const plan of listPlans(db)) {
    if (plan.closedAt !== null || !isOver(plan, today)) continue;
    const left = tasksIn(db, CODY, timezone, plan.id).filter((c) => !isFinished(c));
    if (today < closesOn(db, plan, left, timezone)) continue;
    const says =
      left.length === 0
        ? `Closed ${plan.title}, with nothing left to do`
        : `Closed ${plan.title} after ${ANSWER_DAYS} days with no answer`;
    settle(db, CODY, timezone, plan, [], says);
  }
}

/**
 * Every tick. It goes by the date alone, so a week that ran out while Cody was off
 * closes the plan as soon as Cody is back.
 */
export const closePlansJob: Job = {
  name: "close-plans",
  due: () => true,
  run: (ctx) => closeOldPlans(ctx.db, ctx.timezone, ctx.now),
};
