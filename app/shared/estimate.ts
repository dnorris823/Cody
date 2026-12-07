// How long a chore takes (issue 86). A real number such as "usually 4 min"
// makes a chore feel smaller than it looks.
//
// A person can type a guess. Once the chore has enough sessions that ended
// with done, the learned number replaces the guess. `listChores` in
// server/repo.ts works the learned number out on each read and never stores it.

import type { Chore } from "./types.ts";

/** Sessions that ended with done before a learned estimate replaces a typed one. */
export const LEARN_AFTER = 3;
/** The learned estimate is the median of this many of the newest done sessions. */
export const LEARN_FROM = 5;
/** The longest guess a person can type, in minutes. */
export const TYPED_MAX = 480;

/**
 * The learned estimate in whole minutes, from session lengths in milliseconds,
 * newest first. Only sessions that ended with done belong here. Returns null
 * with fewer than `LEARN_AFTER` of them. 0 means under a minute.
 */
export function learnedMinutes(newestFirstMs: readonly number[]): number | null {
  const recent = newestFirstMs.slice(0, LEARN_FROM);
  if (recent.length < LEARN_AFTER) return null;
  const sorted = [...recent].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1
      ? (sorted[middle] as number)
      : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
  return Math.round(median / 60_000);
}

/** "4 min", or "under a minute" for 0. */
export function minutesLabel(minutes: number): string {
  return minutes < 1 ? "under a minute" : `${minutes} min`;
}

/**
 * "usually 4 min" for a learned estimate, "about 10 min" for a typed guess, or
 * null with neither.
 */
export function estimateLabel(
  chore: Pick<Chore, "estimateMinutes" | "estimateSource">,
): string | null {
  if (chore.estimateMinutes === null || chore.estimateSource === null) return null;
  const word = chore.estimateSource === "learned" ? "usually" : "about";
  return `${word} ${minutesLabel(chore.estimateMinutes)}`;
}
