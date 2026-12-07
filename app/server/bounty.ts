// Rising bounties on neglected chores (issue 101).
//
// A chore pays once per recurrence window: the local day for a daily chore,
// the Monday-to-Sunday week for a weekly one, N days from the last payment
// for an every-N-days one, and once ever for a one-time chore. The first completion in a window earns 1 point, plus 1 for each day
// the chore sat overdue, up to 10. Later completions in the same window earn
// nothing. Days are counted in the family's timezone, the same way `isDue`
// counts them, so a chore is "on time" on the day it falls due.

import type { Cadence } from "../shared/types.ts";
import { addDays, daysBetween, intervalDays, localDate, weekStart } from "./dates.ts";

export const BOUNTY_ON_TIME = 1;
export const BOUNTY_MAX = 10;

/** What the bounty math needs to know about a chore. */
export interface Bountiable {
  cadence: Cadence;
  /** Required for an `every` chore. Ignored for the others. */
  everyDays?: number | null;
  lastDoneAt: string | null;
  createdAt: string;
  /**
   * When this chore last paid points, from the `points` table. Null if it
   * never did, or if undo took the points back.
   */
  paidAt: string | null;
}

/**
 * The day a chore fell due or falls due next, as YYYY-MM-DD in the family's
 * timezone. Null for a one-time chore that is done.
 *
 * A chore never done has been due since the day it was added. A daily chore
 * falls due the day after it was done, a weekly one seven days after, and an
 * every-N-days one N days after. This
 * agrees with `isDue`: a chore is due exactly when this day is today or
 * earlier.
 */
export function fellDueOn(chore: Bountiable, timezone: string): string | null {
  if (chore.lastDoneAt === null) return localDate(new Date(chore.createdAt), timezone);
  const interval = intervalDays(chore);
  if (interval === null) return null;
  return addDays(localDate(new Date(chore.lastDoneAt), timezone), interval);
}

/** Whole days a chore has been overdue at `now`. 0 on the day it falls due. */
export function daysOverdue(chore: Bountiable, now: Date, timezone: string): number {
  const dueOn = fellDueOn(chore, timezone);
  if (dueOn === null) return 0;
  return Math.max(0, daysBetween(dueOn, localDate(now, timezone)));
}

/**
 * Whether the chore already paid points in the window that holds `now`.
 *
 * An every-N-days chore has no calendar window to line up with, so its window
 * runs N days from the day it last paid. Done twice in that span, it pays once.
 */
function paidThisWindow(chore: Bountiable, now: Date, timezone: string): boolean {
  if (chore.paidAt === null) return false;
  const paid = localDate(new Date(chore.paidAt), timezone);
  const today = localDate(now, timezone);
  switch (chore.cadence) {
    case "once":
      return true;
    case "daily":
      return paid === today;
    case "weekly":
      return weekStart(paid) === weekStart(today);
    case "every":
      return daysBetween(paid, today) < (intervalDays(chore) ?? 1);
  }
}

/**
 * Points for doing a chore at `now`.
 *
 * 0 if the chore already paid in this window. Otherwise 1, plus 1 for each
 * day overdue, up to 10. A chore done early in its window, before it falls
 * due, still earns 1.
 */
export function bounty(chore: Bountiable, now: Date, timezone: string): number {
  if (paidThisWindow(chore, now, timezone)) return 0;
  return Math.min(BOUNTY_MAX, BOUNTY_ON_TIME + daysOverdue(chore, now, timezone));
}
