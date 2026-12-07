// Cody counts what got done, never what got missed. A person who comes back
// after a few quiet days gets a welcome back, and nothing about the gap.

import { daysBetween, localDate } from "./dates.ts";

/** Full days with nothing done before a chore counts as a welcome back. */
export const WELCOME_BACK_GAP_DAYS = 3;

/**
 * Whether a chore done at `now` is a welcome back.
 *
 * `previousDoneAt` is the person's newest completion before this one, of any
 * chore. Days are calendar days in the family's timezone. A chore done on
 * Friday after one on Monday is a welcome back: Tuesday, Wednesday and
 * Thursday had none. A person's first chore ever is not, because there was
 * nothing to come back to.
 */
export function isWelcomeBack(previousDoneAt: string | null, now: Date, timezone: string): boolean {
  if (previousDoneAt === null) return false;
  const days = daysBetween(localDate(new Date(previousDoneAt), timezone), localDate(now, timezone));
  return days - 1 >= WELCOME_BACK_GAP_DAYS;
}
