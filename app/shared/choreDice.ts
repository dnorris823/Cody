// The chore dice in the "Just one" view (issue 89).
//
// Choosing is a task of its own, so the dice choose. Every due chore can come
// up, and the longer a chore has been overdue, the likelier it is.

import { type ChorePicker, dueSince } from "./pickChore.ts";
import { goesFirst } from "./tags.ts";
import type { Chore } from "./types.ts";

type Weighed = Pick<Chore, "cadence" | "lastDoneAt" | "createdAt" | "tags"> &
  Partial<Pick<Chore, "dueOn">> & {
    points?: Pick<Chore["points"], "dueOn">;
  };

const DAY_MS = 86_400_000;
/** The most a chore weighs from being overdue, before a "goes first" tag doubles it. */
export const MAX_WEIGHT = 7;
/** Rolls for one chore: the first roll and one reroll. */
export const ROLLS_PER_CHORE = 2;

/** A source of numbers in [0, 1), like `Math.random`. Tests pass a seeded one. */
export type Random = () => number;

/** Whole days since the chore fell due. Never below 0. */
export function daysOverdue(chore: Weighed, now: number): number {
  return Math.max(0, Math.floor((now - dueSince(chore)) / DAY_MS));
}

/**
 * How likely the dice are to land on a chore, against the other due chores.
 * It is 1 plus the days overdue, capped at 7. A chore with a "goes first" tag counts
 * double, however many such tags it has.
 */
export function diceWeight(chore: Weighed, now: number): number {
  const weight = Math.min(1 + daysOverdue(chore, now), MAX_WEIGHT);
  return goesFirst(chore) ? weight * 2 : weight;
}

/** A picker that rolls the dice over the due chores not in `skip`. */
export function rollDice(random: Random, now: number): ChorePicker {
  return (due, skip) => {
    const options = due.filter((c) => !skip.has(c.id));
    const weights = options.map((c) => diceWeight(c, now));
    let left = random() * weights.reduce((sum, w) => sum + w, 0);
    for (const [i, chore] of options.entries()) {
      left -= weights[i] ?? 0;
      if (left < 0) return chore;
    }
    // Only reached on rounding at the top end, or with nothing to pick.
    return options.at(-1) ?? null;
  };
}

/**
 * The roll count after `event`. A roll counts until the reroll is used up.
 * A finished chore starts the next one with a fresh roll and reroll.
 */
export function rollsAfter(rolls: number, event: "roll" | "done"): number {
  if (event === "done") return 0;
  return Math.min(rolls + 1, ROLLS_PER_CHORE);
}

/** What the dice button says after `rolls` rolls, and whether it still rolls. */
export function diceButton(rolls: number): { label: string; canRoll: boolean } {
  if (rolls === 0) return { label: "Roll the dice", canRoll: true };
  if (rolls < ROLLS_PER_CHORE) return { label: "Roll again", canRoll: true };
  return { label: "The dice have spoken", canRoll: false };
}
