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
//   minimum       +1 for a minimum-evening chore            everyone
//   welcome back  +2 on the first chore after quiet days    the person doing it
//
// The total is capped at 15. Together and welcome back depend on the
// completion itself, so only `completeChore` passes them in.
//
// A chore pays once per recurrence window: the local day for a daily chore,
// the Monday-to-Sunday week for a weekly one, N days from the last payment
// for an every-N-days one, and once ever for a one-time chore. Later
// completions in the same window pay nothing. Days are counted in the
// family's timezone, the same way `isDue` counts them, so a chore is on time
// on the day it falls due.

import {
  EFFORT_POINTS,
  MINIMUM_POINTS,
  ON_TIME_POINTS,
  POINTS_CAP,
  RESCUE_MAX,
  SIZE_MAX,
  SIZE_MAX_TYPED,
  SIZE_STEP_MINUTES,
  TOGETHER_POINTS,
  WELCOME_BACK_POINTS,
} from "../shared/points.ts";
import type { Cadence, Energy, EstimateSource, PointsInfo, PointsLine } from "../shared/types.ts";
import { addDays, daysBetween, intervalDays, localDate, weekStart } from "./dates.ts";

const EFFORT_LABEL: Record<Energy, string> = {
  low: "Low effort",
  medium: "Medium effort",
  high: "High effort",
};

/** What the points math needs to know about a chore. */
export interface Bountiable {
  cadence: Cadence;
  /** Required for an `every` chore. Ignored for the others. */
  everyDays?: number | null;
  lastDoneAt: string | null;
  createdAt: string;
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
  minimum: boolean;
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
 * timezone. Null for a one-time chore that is done.
 *
 * A chore never done has been due since the day it was added. A daily chore
 * falls due the day after it was done, a weekly one seven days after, and an
 * every-N-days one N days after. This agrees with `isDue`: a chore is due
 * exactly when this day is today or earlier.
 */
export function fellDueOn(chore: Bountiable, timezone: string): string | null {
  if (chore.lastDoneAt === null) return localDate(new Date(chore.createdAt), timezone);
  const interval = intervalDays(chore);
  if (interval === null) return null;
  return addDays(localDate(new Date(chore.lastDoneAt), timezone), interval);
}

/** Whole days a chore has been overdue at `now`. 0 on the day it falls due. */
export function daysOverdue(chore: Bountiable, now: Date, timezone: string): number {
  const dueOn = fellDueOn(chore, timezone);
  if (dueOn === null) return 0;
  return Math.max(0, daysBetween(dueOn, localDate(now, timezone)));
}

/**
 * The first day of the window after the one the chore paid in. Null for a
 * one-time chore, which pays once ever.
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
  const dueOn = fellDueOn(chore, timezone);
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
  if (chore.minimum) {
    lines.push({ kind: "minimum", label: "Minimum evening", amount: MINIMUM_POINTS });
  }
  if (extras.welcomeBack) {
    lines.push({ kind: "welcome_back", label: "Welcome back", amount: WELCOME_BACK_POINTS });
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
    dueOn: fellDueOn(chore, timezone),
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
