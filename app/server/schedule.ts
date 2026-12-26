// When a scheduled job is due, worked out in the family's timezone.

import { addDays, dayOfWeek, localDate } from "./dates.ts";

/** Offset of `timezone` from UTC at `instant`, in milliseconds. */
function offsetMs(instant: number, timezone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** The instant when the wall clock in `timezone` reads `ymd` at `hhmm`. */
export function zonedInstant(ymd: string, hhmm: string, timezone: string): Date {
  const [y, mo, d] = ymd.split("-").map(Number) as [number, number, number];
  const [h, mi] = hhmm.split(":").map(Number) as [number, number];
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  // Two passes settle the offset across a daylight saving change.
  let guess = wall - offsetMs(wall, timezone);
  guess = wall - offsetMs(guess, timezone);
  return new Date(guess);
}

function previousDay(ymd: string): string {
  const t = Date.parse(`${ymd}T12:00:00Z`) - 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** The latest moment at or before `now` when the clock read `hhmm`. */
export function lastSlot(hhmm: string, now: Date, timezone: string): Date {
  const today = localDate(now, timezone);
  const slot = zonedInstant(today, hhmm, timezone);
  return slot.getTime() <= now.getTime() ? slot : zonedInstant(previousDay(today), hhmm, timezone);
}

/**
 * Whether a daily job at `hhmm` should run now.
 *
 * It runs once if a slot passed since the last run, however many slots were
 * missed. A PC asleep for three days sends one nudge on waking, not three.
 */
export function dailyDue(hhmm: string, lastRunAt: string, now: Date, timezone: string): boolean {
  return Date.parse(lastRunAt) < lastSlot(hhmm, now, timezone).getTime();
}

/** The latest moment at or before `now` when it was `weekday` at `hhmm`. */
export function lastWeeklySlot(weekday: number, hhmm: string, now: Date, timezone: string): Date {
  let day = localDate(now, timezone);
  // Eight days covers the case where this week's slot is still ahead.
  for (let i = 0; i < 8; i++) {
    if (dayOfWeek(day) === weekday) {
      const slot = zonedInstant(day, hhmm, timezone);
      if (slot.getTime() <= now.getTime()) return slot;
    }
    day = previousDay(day);
  }
  throw new RangeError(`No weekday ${weekday}`);
}

/** The time a weekday has, as HH:MM, or null for a day that has none. */
export type TimeOn = (weekday: number) => string | null;

/** The latest moment at or before `now` that a day's own time came. Null when no day has one. */
export function lastSlotOn(timeOn: TimeOn, now: Date, timezone: string): Date | null {
  let day = localDate(now, timezone);
  // Eight days cover the case where the only day is today, and its time is still ahead.
  for (let i = 0; i < 8; i++) {
    const hhmm = timeOn(dayOfWeek(day));
    if (hhmm !== null) {
      const slot = zonedInstant(day, hhmm, timezone);
      if (slot.getTime() <= now.getTime()) return slot;
    }
    day = previousDay(day);
  }
  return null;
}

/** The first weekday after `now` whose time is still to come, with that time. */
export function nextSlotOn(
  timeOn: TimeOn,
  now: Date,
  timezone: string,
): { weekday: number; time: string } | null {
  const today = localDate(now, timezone);
  for (let i = 0; i < 8; i++) {
    const day = addDays(today, i);
    const weekday = dayOfWeek(day);
    const time = timeOn(weekday);
    if (time !== null && zonedInstant(day, time, timezone).getTime() > now.getTime()) {
      return { weekday, time };
    }
  }
  return null;
}

/** Whether a weekly job should run now. Like `dailyDue`, missed weeks run once. */
export function weeklyDue(
  weekday: number,
  hhmm: string,
  lastRunAt: string,
  now: Date,
  timezone: string,
): boolean {
  return Date.parse(lastRunAt) < lastWeeklySlot(weekday, hhmm, now, timezone).getTime();
}
