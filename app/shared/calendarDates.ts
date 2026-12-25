// Calendar date arithmetic on YYYY-MM-DD strings, used by the server and the
// Calendar page. A YYYY-MM-DD date is already a family day, so this code never
// touches timezones. Noon UTC keeps each step clear of any midnight.

export type CalendarView = "today" | "week" | "month";

export const CALENDAR_VIEWS: CalendarView[] = ["today", "week", "month"];

/** The most days one calendar request can ask for: a month grid of 6 weeks. */
export const MAX_CALENDAR_DAYS = 42;

function noon(ymd: string): Date {
  return new Date(`${ymd}T12:00:00Z`);
}

function ymdOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Whether `value` is a real YYYY-MM-DD date. "2026-02-30" is not. */
export function isYmd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = noon(value);
  return !Number.isNaN(date.getTime()) && ymdOf(date) === value;
}

/** The calendar date `days` after `ymd`. */
export function addDays(ymd: string, days: number): string {
  return ymdOf(new Date(noon(ymd).getTime() + days * 86_400_000));
}

/** Whole days from one date to another. Negative when the second is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((noon(to).getTime() - noon(from).getTime()) / 86_400_000);
}

/** The same date next year. February 29 becomes February 28. */
export function yearAfter(ymd: string): string {
  const next = `${Number(ymd.slice(0, 4)) + 1}${ymd.slice(4)}`;
  return isYmd(next) ? next : `${next.slice(0, 4)}-02-28`;
}

/** 0 for Sunday through 6 for Saturday. */
export function weekday(ymd: string): number {
  return noon(ymd).getUTCDay();
}

/** The Sunday on or before `ymd`. The family's week starts on Sunday. */
export function weekStart(ymd: string): string {
  return addDays(ymd, -weekday(ymd));
}

/** The first day of the month `months` after the one holding `ymd`. */
export function monthStart(ymd: string, months = 0): string {
  const date = noon(ymd);
  return ymdOf(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1, 12)));
}

/** The whole weeks that cover the month holding `ymd`. Four to six of them. */
export function monthGrid(ymd: string): { from: string; weeks: number } {
  const first = monthStart(ymd);
  const from = weekStart(first);
  const last = addDays(monthStart(ymd, 1), -1);
  const days = Math.round((noon(last).getTime() - noon(from).getTime()) / 86_400_000) + 1;
  return { from, weeks: Math.ceil(days / 7) };
}

/** The family days a view shows for `date`. */
export function viewRange(view: CalendarView, date: string): { from: string; days: number } {
  if (view === "today") return { from: date, days: 1 };
  if (view === "week") return { from: weekStart(date), days: 7 };
  const grid = monthGrid(date);
  return { from: grid.from, days: grid.weeks * 7 };
}

/** The date one step back (-1) or forward (1) in a view. */
export function stepDate(view: CalendarView, date: string, direction: -1 | 1): string {
  if (view === "today") return addDays(date, direction);
  if (view === "week") return addDays(date, 7 * direction);
  return monthStart(date, direction);
}
