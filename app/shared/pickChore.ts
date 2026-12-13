// Which chore the "Just one" view shows next.
//
// The view takes any `ChorePicker`, so other ways of choosing can swap in
// without touching the view. The chore dice pick at random, weighted by how
// overdue a chore is. The house route steps through the areas in order. Both
// can reuse `dueSince` and `byJustOneOrder` from here.

import { byGoesFirst } from "./tags.ts";
import type { Chore } from "./types.ts";

/**
 * Chooses the next chore to show from `due`, leaving out the ids in `skip`.
 * Returns null when every chore is in `skip`.
 */
export type ChorePicker = (due: readonly Chore[], skip: ReadonlySet<number>) => Chore | null;

type Dated = Pick<Chore, "cadence" | "lastDoneAt" | "createdAt"> &
  Partial<Pick<Chore, "everyDays">>;

const DAY_MS = 86_400_000;

function repeatDays(chore: Dated): number {
  switch (chore.cadence) {
    case "daily":
      return 1;
    case "weekly":
      return 7;
    case "every":
      return chore.everyDays ?? 0;
    case "once":
      return 0;
  }
}

/**
 * When the chore fell due, in milliseconds since the epoch.
 *
 * A chore never done has been due since it was added. A daily chore falls due
 * a day after it was last done, a weekly one 7 days after, and an
 * every-N-days one N days after. This counts in
 * whole 24-hour days, not the family's calendar days, so it can be a few hours
 * off. That is close enough to order chores.
 */
export function dueSince(chore: Dated): number {
  if (chore.lastDoneAt === null) return Date.parse(chore.createdAt);
  return Date.parse(chore.lastDoneAt) + repeatDays(chore) * DAY_MS;
}

/** Chores with a "goes first" tag, then the one that fell due longest ago, then by id. */
export function byJustOneOrder(a: Chore, b: Chore): number {
  return byGoesFirst(a, b) || dueSince(a) - dueSince(b) || a.id - b.id;
}

/** The first chore in "Just one" order that is not in `skip`. */
export const pickNext: ChorePicker = (due, skip) => {
  let best: Chore | null = null;
  for (const chore of due) {
    if (skip.has(chore.id)) continue;
    if (best === null || byJustOneOrder(chore, best) < 0) best = chore;
  }
  return best;
};
