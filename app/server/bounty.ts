// Rising bounties on neglected chores (issue 101).
//
// A chore done on time is worth 1 point. Each day it sits overdue adds 1,
// up to 10. Days are counted in the family's timezone, the same way `isDue`
// counts them, so a chore is "on time" on the day it falls due.

import type { Cadence } from "../shared/types.ts";
import { addDays, daysBetween, localDate } from "./dates.ts";

export const BOUNTY_ON_TIME = 1;
export const BOUNTY_MAX = 10;

/** What the bounty math needs to know about a chore. */
export interface Bountiable {
  cadence: Cadence;
  lastDoneAt: string | null;
  createdAt: string;
}

/**
 * The day a chore fell due or falls due next, as YYYY-MM-DD in the family's
 * timezone. Null for a one-time chore that is done.
 *
 * A chore never done has been due since the day it was added. A daily chore
 * falls due the day after it was done, a weekly one seven days after. This
 * agrees with `isDue`: a chore is due exactly when this day is today or
 * earlier.
 */
export function fellDueOn(chore: Bountiable, timezone: string): string | null {
  if (chore.lastDoneAt === null) return localDate(new Date(chore.createdAt), timezone);
  if (chore.cadence === "once") return null;
  const last = localDate(new Date(chore.lastDoneAt), timezone);
  return addDays(last, chore.cadence === "daily" ? 1 : 7);
}

/** Whole days a chore has been overdue at `now`. 0 on the day it falls due. */
export function daysOverdue(chore: Bountiable, now: Date, timezone: string): number {
  const dueOn = fellDueOn(chore, timezone);
  if (dueOn === null) return 0;
  return Math.max(0, daysBetween(dueOn, localDate(now, timezone)));
}

/**
 * Points for doing a chore at `now`. 0 if it isn't due, so marking a chore
 * done twice in one day earns nothing the second time.
 */
export function bounty(chore: Bountiable, now: Date, timezone: string): number {
  const dueOn = fellDueOn(chore, timezone);
  if (dueOn === null || dueOn > localDate(now, timezone)) return 0;
  return Math.min(BOUNTY_MAX, BOUNTY_ON_TIME + daysOverdue(chore, now, timezone));
}
