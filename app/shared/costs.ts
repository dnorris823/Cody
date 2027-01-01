// What Cody costs: the ranges, the names and the sums that the server and the page share.
//
// Nothing here says who asked. No total, filter or row on this page is about a person.

import { addDays } from "./calendarDates.ts";
import { choiceParts } from "./chatModels.ts";

/** What each kind of agent run is called on screen. Every `kind` that `recordRun` gets is here. */
export const RUN_KINDS: Record<string, string> = {
  chat: "Chat",
  title: "Chat titles",
  brief: "Briefs",
  sample: "Brief samples",
  topics: "Topics for briefs",
  extras: "Ideas and fun for briefs",
  tell: "Tell Cody",
  reset: "Sunday reset",
  dinners: "Dinner ideas",
  feedback: "Feedback",
  sort: "Sorting notes",
  read: "Reading photos in notes",
  ask: "Questions to your notes",
  meals: "Filling in dinners",
  plan: "Plan drafts",
  offers: "Looking for events",
  breakdown: "Break down",
  perks: "Perk ideas",
};
export const kindName = (kind: string): string => RUN_KINDS[kind] ?? kind;

export const modelName = (model: string): string => choiceParts(model, null).model;

/** How a run ended. A run that a person stopped did not fail. */
export const RUN_ENDS = ["worked", "failed", "stopped"] as const;
export type RunEnd = (typeof RUN_ENDS)[number];

export function endOf(outcome: string): RunEnd {
  if (outcome === "success" || outcome === "cut") return "worked";
  return outcome === "stopped" ? "stopped" : "failed";
}

const OUTCOMES: Record<string, string> = {
  success: "Worked",
  stopped: "Stopped by someone",
  timeout: "Took too long",
  bad_answer: "No usable answer",
  error_max_structured_output_retries: "No usable answer",
  error_max_turns: "Ran out of steps",
  error_max_budget_usd: "Reached its own cost limit",
  max_tokens: "The answer was too long",
  cut: "Ran out of room, and kept what there was",
  refusal: "The model said no",
  refused: "Held something Cody never stores",
};

/**
 * How a run ended, in words. They come from the run's code and never from its `error` text,
 * so nothing a person said can show up here.
 */
export const outcomeName = (outcome: string): string => OUTCOMES[outcome] ?? "Got no answer";

// ---------------------------------------------------------------- ranges

/** What the page shows: one month as YYYY-MM, or a longer stretch that ends today. */
export type CostRange = string;
export const LAST_30_DAYS = "30-days";
export const LAST_6_MONTHS = "6-months";

export const monthOf = (ymd: string): string => ymd.slice(0, 7);
export const isMonth = (range: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(range);

/** The month `by` months after this one, as YYYY-MM. */
export function stepMonth(month: string, by: number): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 1 + by, 1, 12)).toISOString().slice(0, 7);
}

export const firstOf = (month: string): string => `${month}-01`;
export const lastOf = (month: string): string => addDays(firstOf(stepMonth(month, 1)), -1);

/** The range an address asks for. One that makes no sense, or is still to come, is this month. */
export function readRange(asked: string | null, today: string): CostRange {
  if (asked === LAST_30_DAYS || asked === LAST_6_MONTHS) return asked;
  if (asked && isMonth(asked) && asked <= monthOf(today)) return asked;
  return monthOf(today);
}

/** The first and the last day of a range. Both are inside. A month goes to its own end. */
export function daysOf(range: CostRange, today: string): { from: string; to: string } {
  if (range === LAST_30_DAYS) return { from: addDays(today, -29), to: today };
  if (range === LAST_6_MONTHS) return { from: firstOf(stepMonth(monthOf(today), -5)), to: today };
  return { from: firstOf(range), to: lastOf(range) };
}

/** A little over six months. One request may not ask for years. */
export const MAX_COST_DAYS = 190;

// ---------------------------------------------------------------- the report

export interface CostDay {
  /** YYYY-MM-DD in the family's timezone. */
  date: string;
  costUsd: number;
  runs: number;
  inputTokens: number;
  outputTokens: number;
}

/** One kind or one model, and what it cost. */
export interface CostSlice {
  key: string;
  costUsd: number;
  runs: number;
}

export interface CostReport {
  from: string;
  to: string;
  today: string;
  /** Days and times on the page are the family's, wherever the phone is. */
  timezone: string;
  /** The month's limit as it is set now. */
  limitUsd: number;
  costUsd: number;
  runs: number;
  failedUsd: number;
  failedRuns: number;
  /** Every day from `from` to `to`, or to today. A day with no runs is a zero. */
  days: CostDay[];
  /** Highest cost first. */
  byKind: CostSlice[];
  byModel: CostSlice[];
  /** The day of the first run Cody ever recorded. */
  firstDay: string | null;
}

export interface CostMonth {
  /** YYYY-MM. */
  month: string;
  costUsd: number;
  runs: number;
}

/** One run. It has no person and no error text, because the page shows neither. */
export interface CostRun {
  id: number;
  kind: string;
  model: string;
  effort: string | null;
  startedAt: string;
  durationMs: number;
  turns: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  outcome: string;
}

export interface CostRuns {
  runs: CostRun[];
  /** How many there are with these filters, and what they cost together. */
  total: number;
  costUsd: number;
}

export const RUN_SORTS = [
  "when",
  "kind",
  "model",
  "turns",
  "tokens",
  "time",
  "cost",
  "outcome",
] as const;
export type RunSort = (typeof RUN_SORTS)[number];
export type SortDir = "asc" | "desc";

export const RUNS_PAGE = 50;
export const RUNS_MAX = 1000;

// ---------------------------------------------------------------- pace

/** A week of full days has one of everything Cody does by itself, Sunday included. */
export const PACE_DAYS = 7;
/** And Cody did something on this many of them. */
export const PACE_BUSY_DAYS = 3;

export type Pace =
  /** `usd` is the month's total at `average` dollars a day, from `days` full days. */
  | { kind: "ready"; usd: number; average: number; days: number }
  /** `days` is how many full days there are so far. */
  | { kind: "early"; days: number };

/**
 * What this month comes to at its daily average. Only full days make the average, and only
 * from the first day Cody ever ran, so a start in the middle of a month doesn't look cheap.
 * Too few of them make no pace at all.
 */
export function paceOf(
  days: ReadonlyArray<Pick<CostDay, "date" | "costUsd" | "runs">>,
  today: string,
  firstDay: string | null,
): Pace {
  if (firstDay === null) return { kind: "early", days: 0 };
  const month = monthOf(today);
  const from = firstDay > firstOf(month) ? firstDay : firstOf(month);
  const full = days.filter((d) => d.date >= from && d.date < today);
  const busy = full.filter((d) => d.runs > 0).length;
  if (full.length < PACE_DAYS || busy < PACE_BUSY_DAYS) return { kind: "early", days: full.length };
  const before = full.reduce((sum, d) => sum + d.costUsd, 0);
  const average = before / full.length;
  const now = days.find((d) => d.date === today)?.costUsd ?? 0;
  const left = Number(lastOf(month).slice(8)) - Number(today.slice(8));
  return {
    kind: "ready",
    usd: before + Math.max(now, average) + average * left,
    average,
    days: full.length,
  };
}

// ---------------------------------------------------------------- the limit

/** Cody tells whoever runs it at these shares of the month's limit, once a month each. */
export const LIMIT_MARKS = [80, 100] as const;

/** The highest mark this much money has reached, or null. */
export function markReached(costUsd: number, limitUsd: number): number | null {
  // In cents, because adding up fractions of a dollar can land a hair under a mark.
  const cents = Math.round(costUsd * 100);
  return LIMIT_MARKS.filter((mark) => cents >= limitUsd * mark).at(-1) ?? null;
}

// ---------------------------------------------------------------- words

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** Dollars to the cent. A cost that rounds to $0.00 but is not zero says so. */
export function formatUsd(amount: number): string {
  if (amount > 0 && amount < 0.005) return "under $0.01";
  return usd.format(amount);
}

/** A limit, which is a whole number of dollars: "$40". */
export const wholeUsd = (amount: number): string => `$${amount.toLocaleString("en-US")}`;

export const countRuns = (runs: number): string =>
  `${runs.toLocaleString("en-US")} ${runs === 1 ? "run" : "runs"}`;

const inWords = (ymd: string, options: Intl.DateTimeFormatOptions): string =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...options });

/** "Dec 4". */
export const shortDay = (ymd: string): string => inWords(ymd, { month: "short", day: "numeric" });
/** "Fri, Dec 4". */
export const longDay = (ymd: string): string =>
  inWords(ymd, { weekday: "short", month: "short", day: "numeric" });
/** "December", for a YYYY-MM month. */
export const monthName = (month: string): string => inWords(firstOf(month), { month: "long" });
export const shortMonth = (month: string): string => inWords(firstOf(month), { month: "short" });
/** "December 2026". */
export const monthYear = (month: string): string =>
  inWords(firstOf(month), { month: "long", year: "numeric" });
