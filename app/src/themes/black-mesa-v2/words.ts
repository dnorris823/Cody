import { closedLabel } from "../../../shared/choreDates.ts";
import { estimateLabel } from "../../../shared/estimate.ts";
import { needsCheck } from "../../../shared/made.ts";
import { dueByLabel, isDoneForNow, isFinished, isTask } from "../../../shared/tasks.ts";
import type { Chore } from "../../../shared/types.ts";
import { waitingLabel } from "../../../shared/waits.ts";
import { howOftenLabel } from "../../components/HowOften.tsx";
import { MADE_TAG } from "../../components/Made.tsx";

// The theme says a chore's details as a sentence, where the app shows tags.

const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
export const inWords = (n: number) => COUNT[n] ?? String(n);

/** A small first letter, unless the word is all capitals, such as "TV". */
const lower = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (names: readonly string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** Under the greeting: how much is left tonight, and how much of it is the minimum. */
export function statusLine(left: number, minimum: { total: number; done: number }): string {
  const min = Math.min(left, minimum.total - minimum.done);
  if (left === 0) return "All yours are done. Enjoy the couch.";
  if (min <= 0) {
    const rest = minimum.total > 0 ? "Minimum done. The rest can wait." : `${inWords(left)} to do.`;
    return rest;
  }
  if (min === left)
    return `${inWords(left)} to do. ${left === 1 ? "It's" : "They're"} the minimum.`;
  return `${inWords(left)} to do. ${inWords(min)} ${min === 1 ? "is" : "are"} the minimum.`;
}

/** "7:10 AM" today, "yesterday", or "Dec 14". */
export function whenDone(iso: string, now: Date): string {
  const at = new Date(iso);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const ago = Math.round((day(now) - day(at)) / 86_400_000);
  if (ago <= 0) {
    return at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
  if (ago === 1) return "yesterday";
  return at.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export interface RowWords {
  /** Said first and brighter: a tag that goes first, a handoff, someone at work. */
  lead: string | null;
  rest: string;
}

export interface RowFacts {
  today: string;
  now: Date;
  /** The area, when the list mixes them. */
  areaName?: string | undefined;
  /** Who has it, when the list mixes people. */
  who?: string | undefined;
  doneBy?: string | undefined;
  /** The handoff in a few words, such as "Sam asks for a hand". */
  handoff: string | null;
  /** Everyone else on it right now. */
  others: readonly string[];
  /** My fastest time, in words. */
  best?: string | undefined;
}

/** A chore's one line: "Minimum. Kitchen, daily, about 10 min." */
export function rowWords(chore: Chore, facts: RowFacts): RowWords {
  const { today, now, areaName, who, doneBy, handoff, others, best } = facts;
  if ((isDoneForNow(chore) || isFinished(chore)) && chore.lastDoneAt) {
    const when = whenDone(chore.lastDoneAt, now);
    return {
      lead: null,
      rest: `Done${doneBy ? ` by ${doneBy}` : ""}${/^\d/.test(when) ? "," : ""} ${when}`,
    };
  }
  const leads: string[] = [];
  if (others.length > 0) {
    leads.push(`${list(others)} ${others.length === 1 ? "is" : "are"} on it now`);
  }
  if (handoff) leads.push(handoff);
  const first = chore.tags.filter((t) => t.goesFirst).map((t) => t.name);
  if (first.length > 0) leads.push(list(first));

  const often = isTask(chore)
    ? null
    : `${lower(howOftenLabel(chore))}${chore.flexible ? " or so" : ""}`;
  const steps = chore.steps.length;
  const bits = [
    areaName,
    who,
    chore.plan?.title,
    often,
    closedLabel(chore, today),
    dueByLabel(chore, today),
    waitingLabel(chore),
    estimateLabel(chore),
    steps > 0 ? `${chore.steps.filter((s) => s.done).length} of ${steps} steps` : null,
    chore.energy === "low" ? "low energy" : null,
    ...chore.tags.filter((t) => !t.goesFirst).map((t) => t.name),
    best ? `your best is ${best}` : null,
    needsCheck(chore) ? MADE_TAG : null,
  ].filter((b): b is string => !!b);
  // Names keep their capital. The first word of the sentence gets one.
  const names = new Set([areaName, who, chore.plan?.title, ...chore.tags.map((t) => t.name)]);
  const said = bits.map((b, i) => (i === 0 ? upper(b) : names.has(b) ? b : lower(b)));
  return { lead: leads.length > 0 ? `${leads.join(". ")}.` : null, rest: said.join(", ") };
}
