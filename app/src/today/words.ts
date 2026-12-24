// What the new first page says about a chore, and why it is there. The rules are in
// shared/tonight.ts. This file only words them.

import type { TonightWhy } from "../../shared/tonight.ts";
import { dayWord, whyWords } from "../../shared/tonightWords.ts";
import type { Chore } from "../../shared/types.ts";

export { dayWord, whyWords };

/** "30 min", "1 h", "1 h 30 min". */
export function lasts(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

const format = (ymd: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });

/** "Tuesday" and "April 13", for the top of the page. */
export const dayParts = (ymd: string) => ({
  weekday: format(ymd, { weekday: "long" }),
  date: format(ymd, { month: "long", day: "numeric" }),
});

/** "Tue" and "13", for the buttons that pick a day. */
export const shortParts = (ymd: string) => ({
  weekday: format(ymd, { weekday: "short" }),
  date: format(ymd, { day: "numeric" }),
});

type NameOf = (id: number | null) => string;

/** The reasons that a row on tonight's list says. The rest are only in "Your time tonight". */
const SAID: ReadonlySet<TonightWhy["kind"]> = new Set(["date", "holds", "added", "took"]);

/**
 * The quiet line under a chore's name on tonight's list. Empty when there is nothing to
 * say. A chore under "The rest can wait" says how long it has waited, unless it may be late.
 */
export function noteFor(
  chore: Pick<Chore, "whoDoes" | "flexible" | "plan" | "handoff">,
  why: TonightWhy,
  { today, nameOf, rest = false }: { today: string; nameOf: NameOf; rest?: boolean },
): string {
  const said: string[] = [];
  if (chore.whoDoes === "turns" && !chore.handoff) said.push("Your turn");
  if (chore.whoDoes === "either") said.push("Whoever gets to it");
  if (SAID.has(why.kind)) said.push(whyWords(why, today, nameOf));
  else if (rest && why.kind === "since" && !chore.flexible) {
    said.push(`Since ${dayWord(why.dueOn, today)}`);
  }
  if (chore.plan) said.push(chore.plan.title);
  return said.join(", ");
}

/** The next step on a stepper: tens, and 5 at the bottom. */
export function stepMinutes(minutes: number, up: boolean, min = 5, max = 180): number {
  const next = up ? Math.floor(minutes / 10) * 10 + 10 : Math.ceil(minutes / 10) * 10 - 10;
  return Math.min(max, Math.max(min, next));
}
