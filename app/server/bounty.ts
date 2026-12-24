// Points that reward effort, not waiting (issue 135). Replaces the rising
// bounty from issue 101.
//
// A chore's value is a short list of lines that add up, like a receipt:
//
//   effort        low 1, medium 2, high 3                   everyone
//   size          +1 per 15 minutes of estimate, up to +4   everyone
//                 (a typed estimate counts for at most +1)
//   on time       +1 on or before the day it falls due      the person it belongs to
//   rescue        +1 per day past due, up to +5             anyone but the person it belongs to
//   together      +1 when done in a joined session          the person doing it
//   tags          +0 to +3 per tag, up to +3 for them all   everyone
//   welcome back  +2 on the first chore after quiet days    the person doing it
//
// The total is capped at 15. Together and welcome back depend on the
// completion itself, so only `completeChore` passes them in.
//
// A chore pays once per recurrence window: the local day for a daily chore,
// the Monday-to-Sunday week for a weekly one, N days from the last payment
// for an every-N-days one, and once ever for a task. Later completions in the
// same window pay nothing. Days are counted in the
// family's timezone, the same way `isDue` counts them, so a chore is on time
// on the day it falls due. A task with a "Due by" day is on time until the end
// of that day, and waits for a rescue only after it.

import type { ChoreDates } from "../shared/choreDates.ts";
import { isOver } from "../shared/plans.ts";
import {
  EFFORT_POINTS,
  ON_TIME_POINTS,
  POINTS_CAP,
  RESCUE_MAX,
  SIZE_MAX,
  SIZE_MAX_TYPED,
  SIZE_STEP_MINUTES,
  TAG_POINTS_MAX,
  TOGETHER_POINTS,
  WELCOME_BACK_POINTS,
} from "../shared/points.ts";
import type {
  Cadence,
  ChorePlan,
  DaySpan,
  Energy,
  EstimateSource,
  PointsInfo,
  PointsLine,
  Tag,
} from "../shared/types.ts";
import { addDays, daysBetween, intervalDays, localDate, nextDueOn, weekStart } from "./dates.ts";

const EFFORT_LABEL: Record<Energy, string> = {
  low: "Low effort",
  medium: "Medium effort",
  high: "High effort",
};

/** What the points math needs to know about a chore. */
export interface Bountiable extends Partial<ChoreDates> {
  cadence: Cadence;
  /** Required for an `every` chore. Ignored for the others. */
  everyDays?: number | null;
  /** The day a weekly chore falls on, 0 for Sunday. Ignored for the others. */
  weekday?: number | null;
  lastDoneAt: string | null;
  createdAt: string;
  /** The spells it waited for another chore. Nobody earns rescue points for those. */
  waited?: readonly DaySpan[] | undefined;
  /** The spells the house was paused. The same goes for those. */
  paused?: readonly DaySpan[] | undefined;
  /** The day someone moved this round to. It changes the day, and never what it pays. */
  movedTo?: string | null;
  /** The plan a task is in. Once that is over, nothing in it is late. */
  plan?: Pick<ChorePlan, "endsOn"> | null;
  /**
   * The chore's newest payment, from the `points` table. Null if it never
   * paid, or if undo took the points back.
   */
  lastPaid: { userId: number | null; amount: number; at: string } | null;
}

/** What the receipt needs on top of the dates. */
export interface Pointable extends Bountiable {
  energy: Energy;
  estimateMinutes: number | null;
  estimateSource: EstimateSource | null;
  tags: ReadonlyArray<Pick<Tag, "name" | "points">>;
  /** Who it belongs to: the pinned assignee, else the area's owner. Null for nobody. */
  effectiveAssigneeId: number | null;
}

/** Lines that only a completion can earn. */
export interface CompletionExtras {
  /** Done in a session that someone joined, or that joined someone else's. */
  together?: boolean;
  /** The person's first chore after 3 or more quiet days. */
  welcomeBack?: boolean;
}

/**
 * The day a chore fell due or falls due next, as YYYY-MM-DD in the family's
 * timezone. Null for a task that is done, and for a chore that has ended. See
 * `nextDueOn`, which also handles a set weekday, dates, seasons and tasks. A round
 * someone moved still counts from its own day, so putting a chore off is never on time.
 */
export function fellDueOn(chore: Bountiable, timezone: string, now: Date): string | null {
  return nextDueOn({ ...chore, movedTo: null }, timezone, now);
}

/** Whole days a chore has been overdue at `now`. 0 on the day it falls due. */
export function daysOverdue(chore: Bountiable, now: Date, timezone: string): number {
  const dueOn = fellDueOn(chore, timezone, now);
  const today = localDate(now, timezone);
  if (dueOn === null || (chore.plan && isOver(chore.plan, today))) return 0;
  return Math.max(0, daysBetween(dueOn, today));
}

/**
 * The first day of the window after the one the chore paid in. Null for a
 * task, which pays once ever.
 *
 * An every-N-days chore has no calendar window to line up with, so its window
 * runs N days from the day it last paid.
 */
function nextWindowStart(chore: Bountiable, paidOn: string): string | null {
  switch (chore.cadence) {
    case "once":
      return null;
    case "daily":
      return addDays(paidOn, 1);
    case "weekly":
      return addDays(weekStart(paidOn), 7);
    case "every":
      return addDays(paidOn, intervalDays(chore) ?? 1);
  }
}

/** The day the chore last paid, if that payment's window still holds `now`. */
function paidOnThisWindow(chore: Bountiable, now: Date, timezone: string): string | null {
  if (chore.lastPaid === null) return null;
  const paidOn = localDate(new Date(chore.lastPaid.at), timezone);
  const next = nextWindowStart(chore, paidOn);
  return next === null || localDate(now, timezone) < next ? paidOn : null;
}

/** Whether the chore already paid in the window that holds `now`. */
export function paidThisWindow(chore: Bountiable, now: Date, timezone: string): boolean {
  return paidOnThisWindow(chore, now, timezone) !== null;
}

const plural = (n: number, word: string) => (n === 1 ? `1 ${word}` : `${n} ${word}s`);

/**
 * The receipt lines for `viewerId` doing the chore at `now`, before the
 * once-per-window check and the cap. A null viewer is nobody in particular:
 * it gets neither the on-time line nor the rescue line.
 */
export function pointsLines(
  chore: Pointable,
  viewerId: number | null,
  now: Date,
  timezone: string,
  extras: CompletionExtras = {},
): PointsLine[] {
  const lines: PointsLine[] = [
    { kind: "effort", label: EFFORT_LABEL[chore.energy], amount: EFFORT_POINTS[chore.energy] },
  ];

  const minutes = chore.estimateMinutes;
  if (minutes !== null && chore.estimateSource !== null) {
    const most = chore.estimateSource === "learned" ? SIZE_MAX : SIZE_MAX_TYPED;
    const size = Math.min(most, Math.floor(minutes / SIZE_STEP_MINUTES));
    if (size > 0) {
      const label =
        chore.estimateSource === "learned"
          ? `About ${plural(minutes, "minute")}`
          : `About ${plural(minutes, "minute")}, a guess`;
      lines.push({ kind: "size", label, amount: size });
    }
  }

  const owner = chore.effectiveAssigneeId;
  const dueOn = fellDueOn(chore, timezone, now);
  const today = localDate(now, timezone);
  if (viewerId !== null && owner === viewerId && (dueOn === null || today <= dueOn)) {
    lines.push({ kind: "on_time", label: "On time", amount: ON_TIME_POINTS });
  }
  // Only someone else can rescue a chore, so waiting never pays its owner.
  const late = daysOverdue(chore, now, timezone);
  if (viewerId !== null && owner !== viewerId && late > 0) {
    lines.push({
      kind: "rescue",
      label: `Waited ${plural(late, "day")}`,
      amount: Math.min(RESCUE_MAX, late),
    });
  }

  if (extras.together) {
    lines.push({ kind: "together", label: "Done together", amount: TOGETHER_POINTS });
  }
  lines.push(...tagLines(chore.tags));
  if (extras.welcomeBack) {
    lines.push({ kind: "welcome_back", label: "Welcome back", amount: WELCOME_BACK_POINTS });
  }
  return lines;
}

/**
 * One line for each tag that pays, in the chore's own tag order. Once they
 * reach TAG_POINTS_MAX, the tag that passes it pays the rest and later ones
 * pay nothing, so the lines still add up to what the chore pays.
 */
function tagLines(tags: Pointable["tags"]): PointsLine[] {
  let left = TAG_POINTS_MAX;
  const lines: PointsLine[] = [];
  for (const tag of tags) {
    const amount = Math.min(left, tag.points);
    if (amount > 0) lines.push({ kind: "tag", label: tag.name, amount });
    left -= amount;
  }
  return lines;
}

/** The capped total of some lines. */
export function totalOf(lines: readonly PointsLine[]): number {
  return Math.min(
    POINTS_CAP,
    lines.reduce((sum, line) => sum + line.amount, 0),
  );
}

/** What doing the chore at `at` pays `viewerId`: 0 if it already paid in this window. */
function payout(
  chore: Pointable,
  viewerId: number | null,
  at: Date,
  timezone: string,
  extras: CompletionExtras = {},
): { lines: PointsLine[]; total: number } {
  const lines = pointsLines(chore, viewerId, at, timezone, extras);
  return { lines, total: paidThisWindow(chore, at, timezone) ? 0 : totalOf(lines) };
}

/** The receipt a chore shows to `viewerId` at `now`. */
export function pointsInfo(
  chore: Pointable,
  viewerId: number | null,
  now: Date,
  timezone: string,
): PointsInfo {
  const { lines, total } = payout(chore, viewerId, now, timezone);
  const tomorrow = payout(chore, viewerId, new Date(now.getTime() + 86_400_000), timezone);
  const paidOn = paidOnThisWindow(chore, now, timezone);
  return {
    lines,
    now: total,
    tomorrow: tomorrow.total,
    cap: POINTS_CAP,
    paid: paidOn === null || chore.lastPaid === null ? null : { ...chore.lastPaid },
    paysAgainOn: paidOn === null ? null : nextWindowStart(chore, paidOn),
    dueOn: nextDueOn(chore, timezone, now),
  };
}

/**
 * What a completion by `userId` at `now` pays, with the lines only a
 * completion can earn. Empty lines and 0 when the chore already paid in this
 * window, or when nobody in particular did it.
 */
export function completionPoints(
  chore: Pointable,
  userId: number | null,
  now: Date,
  timezone: string,
  extras: CompletionExtras,
): { lines: PointsLine[]; total: number } {
  if (userId === null) return { lines: [], total: 0 };
  const paid = payout(chore, userId, now, timezone, extras);
  return paid.total === 0 ? { lines: [], total: 0 } : paid;
}
