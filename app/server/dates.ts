import type { Cadence, Freshness } from "../shared/types.ts";

/** The calendar date of `when` in `timezone`, as YYYY-MM-DD. */
export function localDate(when: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(when);
}

export function daysBetween(fromYmd: string, toYmd: string): number {
  const ms = Date.parse(`${toYmd}T00:00:00Z`) - Date.parse(`${fromYmd}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/**
 * Whether a chore needs doing now. `everyDays` is the interval of an `every`
 * chore, and is ignored for the others.
 *
 * Days are counted in the family's timezone, so a daily chore done at 11 p.m.
 * is due again the next morning, not 24 hours later.
 */
export function isDue(
  cadence: Cadence,
  lastDoneAt: string | null,
  now: Date,
  timezone: string,
  everyDays: number | null = null,
): boolean {
  if (lastDoneAt === null) return true;
  const interval = intervalDays({ cadence, everyDays });
  if (interval === null) return false;
  const days = daysBetween(localDate(new Date(lastDoneAt), timezone), localDate(now, timezone));
  return days >= interval;
}

/** What `freshness` needs to know about a chore. */
export interface Repeatable {
  cadence: Cadence;
  /** Required for an `every` chore. Ignored for the others. */
  everyDays?: number | null;
  lastDoneAt: string | null;
  createdAt: string;
}

/** Days between doing a chore and it falling due again. Null for a chore that does not repeat. */
export function intervalDays(chore: Pick<Repeatable, "cadence" | "everyDays">): number | null {
  switch (chore.cadence) {
    case "daily":
      return 1;
    case "weekly":
      return 7;
    case "every":
      // The database CHECK makes this impossible. Fail loudly rather than guess.
      if (!chore.everyDays) throw new TypeError("An every-N-days chore has no N");
      return chore.everyDays;
    case "once":
      return null;
  }
}

/**
 * How many intervals have passed since a chore was last done. 1 means it is
 * due today. Null for a chore that does not repeat.
 *
 * A chore never done has been due since it was added, so it counts from one
 * interval before that.
 */
export function intervalsSinceDone(chore: Repeatable, now: Date, timezone: string): number | null {
  const interval = intervalDays(chore);
  if (interval === null) return null;
  const today = localDate(now, timezone);
  if (chore.lastDoneAt === null) {
    return 1 + daysBetween(localDate(new Date(chore.createdAt), timezone), today) / interval;
  }
  return daysBetween(localDate(new Date(chore.lastDoneAt), timezone), today) / interval;
}

/**
 * How fresh a repeating chore is, from 1 on the day it is done to 0 when it
 * is one full interval overdue. A chore on its due day is at 0.5. Null for a
 * chore that does not repeat.
 *
 * Days are counted in the family's timezone, like `isDue`.
 */
export function freshness(chore: Repeatable, now: Date, timezone: string): number | null {
  const elapsed = intervalsSinceDone(chore, now, timezone);
  if (elapsed === null) return null;
  return Math.min(1, Math.max(0, 1 - elapsed / 2));
}

/** Soon starts at this share of the interval. */
export const SOON_AT = 0.75;

/**
 * Fresh, soon or due, for a repeating chore. Null for a chore that does not
 * repeat. Soon starts at 75% of the interval and due at 100%, counted in whole
 * days like `isDue`, so this says due exactly when `isDue` does.
 *
 * A daily chore is never soon: it goes from fresh to due overnight. An
 * every-3-days chore is not soon either, since 2 of 3 days is under 75%.
 */
export function freshnessOf(chore: Repeatable, now: Date, timezone: string): Freshness | null {
  const elapsed = intervalsSinceDone(chore, now, timezone);
  if (elapsed === null) return null;
  if (elapsed >= 1) return "due";
  return elapsed >= SOON_AT ? "soon" : "fresh";
}

/** The calendar date `days` after `ymd`. Noon UTC keeps daylight saving out of it. */
export function addDays(ymd: string, days: number): string {
  return new Date(Date.parse(`${ymd}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** The Monday that starts the week of `ymd`. Weeks run Monday to Sunday. */
export function weekStart(ymd: string): string {
  const weekday = new Date(`${ymd}T12:00:00Z`).getUTCDay(); // 0 is Sunday
  return addDays(ymd, -((weekday + 6) % 7));
}

/** How far `timezone`'s clock is ahead of UTC at `when`, in milliseconds. */
function offsetMs(when: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(when);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second"),
  );
  return wall - Math.floor(when.getTime() / 1000) * 1000;
}

/** The instant midnight starts on `ymd` in `timezone`. */
export function localMidnight(ymd: string, timezone: string): Date {
  const utcMidnight = Date.parse(`${ymd}T00:00:00Z`);
  // Guess with the offset at UTC midnight, then correct it once. The second
  // pass matters when a daylight saving change falls between the two.
  const guess = utcMidnight - offsetMs(new Date(utcMidnight), timezone);
  return new Date(utcMidnight - offsetMs(new Date(guess), timezone));
}

/** What `projectDue` needs to know about a chore. */
export interface Projectable extends Repeatable {
  /** A flexible chore is never marked overdue. */
  flexible?: boolean;
}

export interface ProjectedDay<T> {
  /** YYYY-MM-DD in the family's timezone. */
  date: string;
  due: Array<{ item: T; overdue: boolean }>;
}

/**
 * The days in a range on which each weekly, every-N-days and one-time chore
 * falls due.
 *
 * A chore has no due date, so this projects one. It assumes each chore gets
 * done on the day it falls due. A chore that is already due shows on today,
 * marked overdue if it fell due before today, unless it is flexible. Days
 * before today show nothing, because the history log already records what was
 * done.
 *
 * Daily chores are left out. They would fill every day.
 */
export function projectDue<T extends Projectable>(
  items: T[],
  from: string,
  days: number,
  now: Date,
  timezone: string,
): Array<ProjectedDay<T>> {
  const today = localDate(now, timezone);
  const result: Array<ProjectedDay<T>> = [];
  for (let i = 0; i < days; i++) result.push({ date: addDays(from, i), due: [] });
  const last = result.at(-1)?.date ?? from;

  const put = (date: string, item: T, overdue: boolean) => {
    if (date < from || date > last) return;
    result[daysBetween(from, date)]?.due.push({ item, overdue });
  };

  for (const item of items) {
    if (item.cadence === "daily") continue;
    if (item.cadence === "once" && item.lastDoneAt !== null) continue;
    const interval = intervalDays(item);
    // Never done: due since it was added. Otherwise one interval after it was last done.
    const dueOn =
      item.lastDoneAt === null || interval === null
        ? localDate(new Date(item.createdAt), timezone)
        : addDays(localDate(new Date(item.lastDoneAt), timezone), interval);
    // Late or not, a chore that is already due shows on today.
    const late = dueOn < today;
    const first = late ? today : dueOn;
    put(first, item, late && !item.flexible);
    if (interval !== null) {
      for (let date = addDays(first, interval); date <= last; date = addDays(date, interval)) {
        put(date, item, false);
      }
    }
  }
  return result;
}
