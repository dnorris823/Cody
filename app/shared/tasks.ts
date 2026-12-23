// A chore repeats. A task is done once (issue 197). Both are rows in `chores`,
// and the cadence tells them apart: `once` is a task. Ask `isTask` for it here,
// so no screen works it out its own way.

import { addDays, isYmd } from "./calendarDates.ts";
import type { ChoreDates } from "./choreDates.ts";
import { byJustOneOrder } from "./pickChore.ts";
import type { Chore } from "./types.ts";

/** Whether this is done once, and not on a schedule. */
export function isTask(chore: Pick<Chore, "cadence">): boolean {
  return chore.cadence === "once";
}

/** A task someone did. It leaves the lists for good. A repeating chore never finishes. */
export function isFinished(chore: Pick<Chore, "cadence" | "lastDoneAt">): boolean {
  return isTask(chore) && chore.lastDoneAt !== null;
}

/**
 * Whether someone did it and it hasn't come round again. A chore outside its dates or
 * season, one that waits for another and one nobody ever did are not due either, but
 * nobody may read them as ticked off.
 */
export function isDoneForNow(
  chore: Pick<Chore, "due" | "closed" | "waiting" | "lastDoneAt">,
): boolean {
  return !chore.due && chore.closed === null && !chore.waiting && chore.lastDoneAt !== null;
}

/**
 * A task nobody owns (issue 198): no person is set, and it has no area or its
 * area has no owner. Anyone can take it. A repeating chore is never one, even
 * with no owner.
 */
export function isUnowned(chore: Pick<Chore, "cadence" | "effectiveAssigneeId">): boolean {
  return isTask(chore) && chore.effectiveAssigneeId === null;
}

/** The tasks nobody owns that are ready to do, the soonest due first. */
export function upForGrabs(chores: readonly Chore[]): Chore[] {
  return chores.filter((c) => c.due && isUnowned(c)).sort(byJustOneOrder);
}

/**
 * A chore that has waited since before today: due, not flexible, and it fell
 * due on an earlier day. A flexible chore is fine a little late, so it is
 * never late. Rows carry this as the class `late` for themes to use; the app
 * itself shows nothing for it. `today` is YYYY-MM-DD in the family's timezone.
 */
export function isLate(chore: Pick<Chore, "due" | "flexible" | "points">, today: string): boolean {
  const dueOn = chore.points.dueOn;
  return chore.due && !chore.flexible && dueOn !== null && dueOn < today;
}

/** "task" or "chore", for a sentence about one of them. */
export function kindOf(chore: Pick<Chore, "cadence">): "task" | "chore" {
  return isTask(chore) ? "task" : "chore";
}

/** "2 chores and 1 task", "3 tasks". "0 chores" for none. */
export function countChoresAndTasks(list: ReadonlyArray<Pick<Chore, "cadence">>): string {
  const tasks = list.filter(isTask).length;
  const chores = list.length - tasks;
  const parts = [];
  if (chores > 0 || tasks === 0) parts.push(chores === 1 ? "1 chore" : `${chores} chores`);
  if (tasks > 0) parts.push(tasks === 1 ? "1 task" : `${tasks} tasks`);
  return parts.join(" and ");
}

/**
 * Whether the evening nudge names this now. It must be ready. A task with a
 * due day joins from `nudgeDays` days before it, and stays until it is done.
 * `today` is YYYY-MM-DD in the family's timezone.
 */
export function inNudge(
  chore: Pick<Chore, "cadence" | "due" | "dueOn">,
  today: string,
  nudgeDays: number,
): boolean {
  if (!chore.due) return false;
  return !isTask(chore) || chore.dueOn === null || chore.dueOn <= addDays(today, nudgeDays);
}

/**
 * "Due today", "Due tomorrow", "Due Thursday" within a week, else "Due Dec 20".
 * A day in another year names the year. A past day is only named, never counted
 * as late. Null without a due day, and once the task is done.
 */
export function dueByLabel(
  chore: Pick<Chore, "cadence" | "lastDoneAt" | "dueOn">,
  today: string,
): string | null {
  const { dueOn } = chore;
  if (dueOn === null || !isYmd(dueOn) || !isTask(chore) || isFinished(chore)) return null;
  return dueLabel(dueOn, today);
}

/** "Due today", "Due Thursday" or "Due Dec 20", for any day. */
export function dueLabel(dueOn: string, today: string): string {
  if (dueOn === today) return "Due today";
  if (dueOn === addDays(today, 1)) return "Due tomorrow";
  if (dueOn === addDays(today, -1)) return "Due yesterday";
  const day = new Date(`${dueOn}T12:00:00Z`);
  const soon = dueOn > today && dueOn < addDays(today, 7);
  const label = day.toLocaleDateString("en-US", {
    timeZone: "UTC",
    ...(soon
      ? { weekday: "long" }
      : {
          month: "short",
          day: "numeric",
          ...(dueOn.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
        }),
  });
  return `Due ${label}`;
}

/** The two dates a task can have, as the forms edit them. */
export type TaskDates = Pick<ChoreDates, "startsOn" | "dueOn">;
