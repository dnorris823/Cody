import type { ChoreDates, Closed } from "../shared/choreDates.ts";
import type { Cadence, DaySpan, Freshness } from "../shared/types.ts";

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
 * chore, and is ignored for the others. It knows nothing of weekdays, so the
 * app uses `dueNow`, which does.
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

/**
 * What the due-date rule needs to know about a chore. The dates it runs
 * between are optional, and leaving one out means no limit, like null.
 */
export interface Repeatable extends Partial<ChoreDates> {
  cadence: Cadence;
  /** Required for an `every` chore. Ignored for the others. */
  everyDays?: number | null;
  /** The day a weekly chore falls on, 0 for Sunday. Ignored for the others. */
  weekday?: number | null;
  lastDoneAt: string | null;
  createdAt: string;
  /** The spells it waited for another chore (issue 200). Those days never count as late. */
  waited?: readonly DaySpan[] | undefined;
  /** The spells it stands still because the house is paused. */
  paused?: readonly DaySpan[] | undefined;
  /** The day someone moved this round to. Only for a round nobody has done yet. */
  movedTo?: string | null;
}

/** The day of the week of a YYYY-MM-DD date, 0 for Sunday. */
export function dayOfWeek(ymd: string): number {
  return new Date(`${ymd}T12:00:00Z`).getUTCDay();
}

/** When a chore runs: its own dates or season, less the days the house is paused. */
interface Runs extends Partial<ChoreDates> {
  paused?: readonly DaySpan[] | undefined;
}

const pauseOn = (dates: Runs, ymd: string): DaySpan | undefined =>
  dates.paused?.find(([from, until]) => from <= ymd && ymd < until);

/** Whether a chore runs on `ymd`. A pause stops it, and so do its dates and its season. */
export function isOpen(dates: Runs, ymd: string): boolean {
  return inWindow(dates, ymd) && !pauseOn(dates, ymd);
}

/** Whether `ymd` is in a chore's own dates or season. Both ends are inside. */
function inWindow(dates: Partial<ChoreDates>, ymd: string): boolean {
  const { startsOn, endsOn, seasonFrom, seasonTo } = dates;
  if (startsOn && ymd < startsOn) return false;
  if (endsOn && ymd > endsOn) return false;
  if (seasonFrom && seasonTo) {
    const day = ymd.slice(5);
    // A season that crosses the new year runs from its first day or until its last.
    return seasonFrom <= seasonTo
      ? day >= seasonFrom && day <= seasonTo
      : day >= seasonFrom || day <= seasonTo;
  }
  return true;
}

/** An MM-DD day in `year`. February 29 becomes March 1 outside a leap year. */
function inYear(year: number, monthDay: string): string {
  const [month, day] = monthDay.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1, day, 12)).toISOString().slice(0, 10);
}

/** The first day on or after `ymd` that a chore runs. Null when it has ended. */
function nextOpenDay(dates: Runs, ymd: string): string | null {
  let day = nextInWindow(dates, ymd);
  for (let pause = day && pauseOn(dates, day); pause; pause = day && pauseOn(dates, day)) {
    day = nextInWindow(dates, pause[1]);
  }
  return day;
}

/** The same, for a chore's own dates alone. */
function nextInWindow(dates: Partial<ChoreDates>, ymd: string): string | null {
  if (inWindow(dates, ymd)) return ymd;
  if (dates.startsOn && ymd < dates.startsOn) return dates.startsOn;
  if (!dates.seasonFrom) return null;
  const year = Number(ymd.slice(0, 4));
  // A season of February 29 alone can wait 8 years, across 2100.
  for (let y = year; y <= year + 8; y++) {
    const opens = inYear(y, dates.seasonFrom);
    if (opens >= ymd && inWindow(dates, opens)) return opens;
  }
  return null;
}

/**
 * The day the window that holds `ymd` opened. Null with no first day, and for
 * a season that covers the whole year, because it never closes.
 */
function openedOn(dates: Partial<ChoreDates>, ymd: string): string | null {
  if (!dates.seasonFrom) return dates.startsOn ?? null;
  const year = Number(ymd.slice(0, 4));
  const thisYear = inYear(year, dates.seasonFrom);
  const opened = thisYear <= ymd ? thisYear : inYear(year - 1, dates.seasonFrom);
  return inWindow(dates, addDays(opened, -1)) ? null : opened;
}

/** Null while a chore runs. Outside its window, the next day it runs again. */
export function closedNow(dates: Runs, now: Date, timezone: string): Closed | null {
  const today = localDate(now, timezone);
  return isOpen(dates, today) ? null : { opensOn: nextOpenDay(dates, today) };
}

/**
 * The first day of the stretch without a run that holds `ymd`. Null on a day it runs,
 * and for a chore that never ran before `ymd`.
 */
export function closedSince(dates: Runs, ymd: string): string | null {
  if (isOpen(dates, ymd)) return null;
  const pause = pauseOn(dates, ymd);
  if (pause && inWindow(dates, ymd)) return pause[0];
  const { startsOn, endsOn } = dates;
  if (endsOn && ymd > endsOn) return addDays(endsOn, 1);
  if (startsOn && ymd < startsOn) return null;
  let day = ymd;
  // A season of February 29 alone can be closed for 8 years, across 2100.
  for (let i = 0; i < 8 * 366; i++) {
    const before = addDays(day, -1);
    if (inWindow(dates, before)) return day;
    day = before;
  }
  return null;
}

/** `day`, moved later by each day from then on that the chore spent waiting. */
function pastWaits(day: string, waited: readonly DaySpan[]): string {
  let days = 0;
  let from = day;
  for (const [start, until] of [...waited].sort((a, b) => a[0].localeCompare(b[0]))) {
    const first = start > from ? start : from;
    if (until <= first) continue;
    days += daysBetween(first, until);
    from = until;
  }
  return addDays(day, days);
}

/**
 * Where a round goes when the house was paused around it. One that fell due while you were
 * away comes back as many days after you as it fell after you left, within a week. So the
 * chores return over a week, and not all on one day. One that was already due comes back on
 * the first day. Neither was late meanwhile. A pause that hasn't begun moves only the rounds
 * inside it.
 */
function pastPauses(chore: Repeatable, round: string, today: string): string {
  let day = round;
  for (const [from, until] of [...(chore.paused ?? [])].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (day >= until || (day < from && today < from)) continue;
    day = day < from ? until : addDays(until, daysBetween(from, day) % 7);
  }
  return day;
}

/** The set weekday of a weekly chore, or null for a chore that counts days. */
function setWeekday(chore: Repeatable): number | null {
  return chore.cadence === "weekly" ? (chore.weekday ?? null) : null;
}

/** The first day on or after `ymd` that is a chore's set weekday. Any day without one. */
function onSetWeekday(chore: Repeatable, ymd: string): string {
  const weekday = setWeekday(chore);
  return weekday === null ? ymd : addDays(ymd, (weekday - dayOfWeek(ymd) + 7) % 7);
}

/** The first day on or after `ymd` a chore can fall due: it runs, on its set weekday. */
function dueDayFrom(chore: Repeatable, ymd: string): string | null {
  let day = onSetWeekday(chore, ymd);
  // A season shorter than a week can miss its weekday for some years. Stop
  // looking after 40, the longest a date waits to land on a given weekday.
  for (let i = 0; i < 80; i++) {
    const open = nextOpenDay(chore, day);
    if (open === null || open === day) return open;
    day = onSetWeekday(chore, open);
  }
  return null;
}

/**
 * The next day after `today` that a chore put off tonight comes back: tomorrow, or its next
 * set weekday. One that ends or closes before then still says tomorrow, and never shows.
 */
export function backAfter(chore: Repeatable, today: string): string {
  const tomorrow = addDays(today, 1);
  return dueDayFrom(chore, tomorrow) ?? tomorrow;
}

/** The day a chore done on `ymd` comes round again, before its window counts. */
function roundAfter(chore: Repeatable, ymd: string): string | null {
  if (setWeekday(chore) !== null) return onSetWeekday(chore, addDays(ymd, 1));
  const interval = intervalDays(chore);
  return interval === null ? null : addDays(ymd, interval);
}

/**
 * The day a chore falls due next, or fell due if it is waiting, as YYYY-MM-DD
 * in the family's timezone. Null for a task that is done, and for a chore that
 * has ended.
 *
 * Most chores count from the day they were last done: a daily chore falls due
 * the day after, a weekly one seven days after, and an every-N-days one N days
 * after. A chore never done has been due since the day it was added.
 *
 * A weekly chore with a weekday falls due on that day instead. It is due on
 * the first such day after it was last done, or on or after the day it was
 * added. Done early, on Monday for a Tuesday chore, it still falls due on
 * Tuesday: a weekday chore belongs to its day.
 *
 * A chore with dates or a season falls due only inside them (issue 196). A
 * round that came due while it was closed, or before it last closed, moves to
 * the day it opens, or to its first set weekday after that. So the days it
 * was closed never count as late.
 *
 * Days a chore spent waiting for another one don't count as late either. A round that
 * came due meanwhile moves later by that many days, so it is due on the day it was
 * free again.
 *
 * A task falls due on its "Due by" day, whether it shows yet or not (issue
 * 197). Without one it falls due the day it first shows: its "Show from" day,
 * or the day it was added.
 *
 * While the house is paused a chore doesn't run either. `pastPauses` says when it comes back.
 *
 * A round that someone moved falls due on the day they picked, whatever the rules
 * above say, unless the chore doesn't run then.
 */
export function nextDueOn(chore: Repeatable, timezone: string, now: Date): string | null {
  if (chore.cadence === "once" && chore.lastDoneAt === null && chore.dueOn) {
    return chore.movedTo ?? chore.dueOn;
  }
  const first =
    chore.lastDoneAt === null
      ? onSetWeekday(chore, localDate(new Date(chore.createdAt), timezone))
      : roundAfter(chore, localDate(new Date(chore.lastDoneAt), timezone));
  if (first === null) return null;
  const today = localDate(now, timezone);
  const round = pastPauses(chore, first, today);
  const closed = closedNow(chore, now, timezone);
  if (closed !== null && closed.opensOn === null) return null;
  const opens = closed === null ? openedOn(chore, today) : closed.opensOn;
  const moved = chore.movedTo ?? null;
  const runs = moved !== null && isOpen(chore, moved) && (opens === null || moved >= opens);
  const day = runs ? moved : dueDayFrom(chore, opens !== null && round < opens ? opens : round);
  return day === null ? null : pastWaits(day, chore.waited ?? []);
}

/**
 * Whether a chore needs doing now: it falls due today or fell due earlier. A
 * task is ready from its "Show from" day until someone does it, so this can be
 * true weeks before `nextDueOn`.
 */
export function dueNow(chore: Repeatable, now: Date, timezone: string): boolean {
  const today = localDate(now, timezone);
  if (!isOpen(chore, today)) return false;
  // Like `isDue`, a chore never done is due, unless it waits for its weekday or for the
  // day someone moved it to, or comes back from a pause.
  if (
    chore.lastDoneAt === null &&
    setWeekday(chore) === null &&
    !chore.movedTo &&
    !chore.paused?.length
  ) {
    return true;
  }
  const dueOn = nextDueOn(chore, timezone, now);
  return dueOn !== null && dueOn <= today;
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
 * due today. Null for a chore that does not repeat, and for one outside its
 * dates or season. 0 for a chore that ends before it comes round again.
 *
 * A chore never done has been due since it was added, so it counts from one
 * interval before that. Moving a round to another day cleans nothing, so it never counts.
 */
export function intervalsSinceDone(chore: Repeatable, now: Date, timezone: string): number | null {
  const interval = intervalDays(chore);
  if (interval === null || closedNow(chore, now, timezone) !== null) return null;
  const dueOn = nextDueOn({ ...chore, movedTo: null }, timezone, now);
  if (dueOn === null) return 0;
  return 1 + daysBetween(dueOn, localDate(now, timezone)) / interval;
}

/**
 * How fresh a repeating chore is, from 1 on the day it is done to 0 when it
 * is one full interval overdue. A chore on its due day is at 0.5. Null for a
 * chore that does not repeat, or that is outside its dates or season.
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
 * repeat, or that is outside its dates or season. Soon starts at 75% of the interval and due at 100%, counted in whole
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
 * The days in a range on which each task, and each weekly and every-N-days
 * chore, falls due.
 *
 * A repeating chore has no due date, so this projects one. It assumes each chore gets
 * done on the day it falls due. A chore that is already due shows on today,
 * marked overdue if it fell due before today, unless it is flexible. Days
 * before today show nothing, because the history log already records what was
 * done. A chore shows only on days inside its dates or season.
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
    const dueOn = nextDueOn(item, timezone, now);
    if (dueOn === null) continue;
    // Late or not, a chore that is already due shows on today.
    const late = dueOn < today;
    let date: string | null = late ? today : dueOn;
    put(date, item, late && !item.flexible);
    while (date !== null && date <= last) {
      const round = roundAfter(item, date);
      date = round === null ? null : dueDayFrom(item, pastPauses(item, round, today));
      if (date !== null) put(date, item, false);
    }
  }
  return result;
}
