// One chore or task waits for another (issue 200). The server works out what
// still holds a chore up, and puts it on the chore as `waitsFor`, `holdsUp` and
// `waiting`. This file words it, finds circles, and works out which tasks move
// when one before them runs late. It only reads chores. repo.ts does the writing.

import { addDays } from "./calendarDates.ts";
import { closedLabel } from "./choreDates.ts";
import { daysFrom, PLAN_DAYS_MAX } from "./plans.ts";
import { dueLabel, isFinished, isTask } from "./tasks.ts";
import type { Chore, WaitEnd } from "./types.ts";

/** "Waiting for Pick the dates", "Waiting for Pick the dates and 2 more". Null if nothing holds it up. */
export function waitingLabel(chore: Pick<Chore, "waiting" | "waitsFor">): string | null {
  const [first, ...rest] = chore.waitsFor.filter((w) => w.holding);
  if (!chore.waiting || !first) return null;
  return `Waiting for ${first.title}${rest.length > 0 ? ` and ${rest.length} more` : ""}`;
}

/** "Done", "Ended", "Starts April 1" or "Due Friday", for one line of a list of waits. */
export function waitEndLabel(end: WaitEnd, today: string): string {
  if (end.done) return "Done";
  // A task that doesn't show yet still has a due day, which says more.
  const closed = isTask(end) ? null : closedLabel(end, today);
  if (closed) return closed;
  return end.dueOn === null ? "No due day" : dueLabel(end.dueOn, today);
}

/**
 * The last day a plan's task can move to when something before it runs late: the
 * event's first day for a task due by then, else the plan's last day.
 */
function lastDay(plan: NonNullable<Chore["plan"]>, dueOn: string): string {
  return dueOn <= plan.eventOn ? plan.eventOn : plan.endsOn;
}

/**
 * Whether a plan's task ran out of room: something before it ran late, and it
 * can't move any further. A new due day, set by a person, clears it.
 */
export function isTight(
  chore: Pick<Chore, "cadence" | "lastDoneAt" | "plan" | "dueOn" | "waitsFor">,
): boolean {
  const { plan, dueOn } = chore;
  return (
    plan !== null &&
    dueOn !== null &&
    !isFinished(chore) &&
    chore.waitsFor.some((w) => w.lateDays > 0) &&
    dueOn >= lastDay(plan, dueOn)
  );
}

/**
 * The circle that making `choreId` wait for `waitsForId` would close, in order
 * from `choreId`. Null if there is none.
 */
export function findCircle(
  chores: readonly Chore[],
  choreId: number,
  waitsForId: number,
): Chore[] | null {
  const byId = new Map(chores.map((c) => [c.id, c]));
  const seen = new Set<number>();
  const pathTo = (id: number): Chore[] | null => {
    const chore = byId.get(id);
    if (!chore || seen.has(id)) return null;
    seen.add(id);
    if (id === choreId) return [];
    for (const next of chore.waitsFor) {
      const path = pathTo(next.id);
      if (path) return [chore, ...path];
    }
    return null;
  };
  const start = byId.get(choreId);
  const path = pathTo(waitsForId);
  return start && path ? [start, ...path] : null;
}

/** `"Fold" waits for "Wash", and "Wash" waits for "Fold"`, around a circle. */
export function circleLabel(circle: readonly Pick<Chore, "title">[]): string {
  const links = circle.map(
    (c, i) => `"${c.title}" waits for "${circle[(i + 1) % circle.length]?.title}"`,
  );
  return links.length < 2
    ? links.join("")
    : `${links.slice(0, -1).join(", ")}, and ${links.at(-1)}`;
}

/** One waiting task, and what a delay before it does to it. */
export interface Move {
  chore: Chore;
  /** How many days its dates move. 0 if it has no due day, no room, or moved enough already. */
  days: number;
  /** What `lateDays` becomes on each of its links, by the id it waits for. */
  lateDays: Record<number, number>;
}

/** The unfinished tasks that wait for `fromId`, and the ones that wait for those, in order. */
function tasksBehind(byId: ReadonlyMap<number, Chore>, fromId: number): Chore[] {
  const seen = new Set<number>();
  const order: Chore[] = [];
  const visit = (id: number) => {
    for (const { id: next } of byId.get(id)?.holdsUp ?? []) {
      const chore = byId.get(next);
      // A repeating chore never moves, so nothing behind one moves either.
      if (!chore || seen.has(next) || !isTask(chore) || isFinished(chore)) continue;
      seen.add(next);
      visit(next);
      order.push(chore);
    }
  };
  visit(fromId);
  // Each task went in after everything behind it, so backwards puts it first.
  return order.reverse();
}

/** `days`, cut down to what the task's plan has room for. A task outside a plan has no limit. */
function withRoom({ plan, dueOn }: Chore, days: number): number {
  if (plan === null || dueOn === null) return days;
  const room = Math.max(0, daysFrom(dueOn, lastDay(plan, dueOn)));
  const offset = plan.dueOffset;
  const most = offset === null ? room : Math.min(room, PLAN_DAYS_MAX - offset);
  const least = offset === null ? days : -PLAN_DAYS_MAX - offset;
  return Math.max(least, Math.min(most, days));
}

/**
 * What happens to every task waiting for `fromId`, however far down the chain,
 * when `fromId` moves by `days`.
 *
 * When it finished that much late, a task moves only as far as its largest delay,
 * so two late tasks in front of it never add up. `byHand` is a person who moved
 * the day and asked for the rest to come along. Those all move the same number of
 * days, which can be earlier. A plan's task stops at its limit either way, and
 * whatever waits for it moves only as far as it did.
 */
export function movesBehind(
  chores: readonly Chore[],
  fromId: number,
  days: number,
  byHand = false,
): Move[] {
  const shifts = new Map([[fromId, days]]);
  const moves: Move[] = [];
  for (const chore of tasksBehind(new Map(chores.map((c) => [c.id, c])), fromId)) {
    const passed = chore.waitsFor.map((w) => shifts.get(w.id) ?? 0).filter((n) => n !== 0);
    if (passed.length === 0) continue;
    const before = chore.waitsFor.map((w) => w.lateDays);
    const after = chore.waitsFor.map((w) => Math.max(0, w.lateDays + (shifts.get(w.id) ?? 0)));
    const wanted = byHand
      ? days > 0
        ? Math.max(...passed)
        : Math.min(...passed)
      : Math.max(...after) - Math.max(...before);
    // A task with no due day stays as it is, and passes the delay on.
    const shift = withRoom(chore, wanted);
    shifts.set(chore.id, shift);
    moves.push({
      chore,
      days: chore.dueOn === null ? 0 : shift,
      lateDays: Object.fromEntries(chore.waitsFor.map((w, i) => [w.id, after[i] as number])),
    });
  }
  return moves;
}

/** The due day a move leaves a task with. */
export const movedTo = ({ chore, days }: Move): string | null =>
  chore.dueOn === null ? null : addDays(chore.dueOn, days);
