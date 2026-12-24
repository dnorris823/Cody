// Which chores Cody picks for one person's evening, and why. Plain rules, no model, so the
// same house gives the same list every time. docs/redesign/PLAN.md has the reasons.

import { minutesFor } from "./load.ts";
import { isMinimum } from "./tags.ts";
import { isTask } from "./tasks.ts";
import type { Chore } from "./types.ts";

/** What one evening can hold, in minutes. */
export const EVENING_MIN = 5;
export const EVENING_MAX = 180;
/** A person's usual evenings until they set their own, Sunday first. */
export const USUAL_EVENINGS: readonly number[] = [60, 30, 30, 30, 30, 30, 60];

/** After this many slips in a row a chore leaves the nightly list, and Cody asks about it. */
export const SLIPS_MAX = 3;
/** Cody also asks about a chore that was due for this many days and never picked. */
export const NEVER_PICKED_DAYS = 14;

/** Why a chore is on tonight's list, or where it stands in the line for it. */
export type TonightWhy =
  /** It has the built-in Minimum tag. */
  | { kind: "minimum" }
  /** It has another tag that goes first. */
  | { kind: "first"; tag: string }
  /** A task whose "Due by" day is today or has passed. */
  | { kind: "date"; dueOn: string }
  /** Something that is due waits for it. */
  | { kind: "holds"; title: string }
  /** It fell due on an earlier day. */
  | { kind: "since"; dueOn: string }
  | { kind: "today" }
  /** The person put it on the list. */
  | { kind: "added" }
  /** The person took it over for this round. */
  | { kind: "took"; fromId: number | null };

type Candidate = Pick<
  Chore,
  | "title"
  | "cadence"
  | "due"
  | "waiting"
  | "dueOn"
  | "flexible"
  | "tags"
  | "holdsUp"
  | "points"
  | "estimateMinutes"
  | "movedFrom"
>;

/** The day it began to wait. Putting a chore off doesn't cost it its place in the line. */
function waitsSince(chore: Pick<Chore, "points" | "movedFrom">): string | null {
  const { dueOn } = chore.points;
  return chore.movedFrom !== null && dueOn !== null && chore.movedFrom < dueOn
    ? chore.movedFrom
    : dueOn;
}

/**
 * Whether it should be done by the end of `today`. A task can be ready weeks before its
 * day, and then it isn't for tonight. `today` is YYYY-MM-DD in the family's timezone.
 */
export function isForTonight(
  chore: Pick<Chore, "due" | "waiting" | "points">,
  today: string,
): boolean {
  const { dueOn } = chore.points;
  return chore.due && !chore.waiting && dueOn !== null && dueOn <= today;
}

/** The best reason to do it tonight. */
export function whyTonight(chore: Candidate, today: string): TonightWhy {
  if (isMinimum(chore)) return { kind: "minimum" };
  const first = chore.tags.find((t) => t.goesFirst);
  if (first) return { kind: "first", tag: first.name };
  if (isTask(chore) && chore.dueOn !== null) return { kind: "date", dueOn: chore.dueOn };
  const held = chore.holdsUp.find((h) => h.holding && h.dueOn !== null && h.dueOn <= today);
  if (held) return { kind: "holds", title: held.title };
  const since = waitsSince(chore);
  return since !== null && since < today ? { kind: "since", dueOn: since } : { kind: "today" };
}

const PLACE: Record<TonightWhy["kind"], number> = {
  added: 0,
  took: 0,
  minimum: 1,
  first: 2,
  date: 3,
  holds: 4,
  since: 5,
  today: 5,
};

/** Minimum first, then what has a date, what holds something up, and what waited longest. */
export function byTonight(today: string): (a: Candidate, b: Candidate) => number {
  const due = (c: Candidate) => waitsSince(c) ?? today;
  return (a, b) =>
    PLACE[whyTonight(a, today).kind] - PLACE[whyTonight(b, today).kind] ||
    due(a).localeCompare(due(b)) ||
    Number(a.flexible) - Number(b.flexible) ||
    a.title.localeCompare(b.title);
}

/**
 * Fills an evening of `minutes` from `chores`. `used` minutes are taken already. Every
 * minimum chore is in, whatever the time, and there is always at least one chore. A short
 * chore can still fit after a long one didn't.
 */
export function fitEvening<C extends Candidate>(
  chores: readonly C[],
  minutes: number,
  today: string,
  used = 0,
): C[] {
  const picked: C[] = [];
  let taken = used;
  for (const chore of [...chores].sort(byTonight(today))) {
    const takes = minutesFor(chore);
    const only = picked.length === 0 && used === 0;
    if (isMinimum(chore) || only || taken + takes <= minutes) {
      picked.push(chore);
      taken += takes;
    }
  }
  return picked;
}
