// Words for calendar dates. Every date is a YYYY-MM-DD family day, so these
// format at noon UTC and never shift a day.

import { addDays } from "../../../shared/calendarDates.ts";

function format(ymd: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(
    new Date(`${ymd}T12:00:00Z`),
  );
}

/** Today on this device, as YYYY-MM-DD. The family's phones share one timezone. */
export function localToday(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** "Today", "Tomorrow", "Yesterday", or "Wednesday, Dec 9". */
export function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  if (date === addDays(today, -1)) return "Yesterday";
  return format(date, { weekday: "long", month: "short", day: "numeric" });
}

/** "Wednesday, December 9, 2026". */
export function longDate(date: string): string {
  return format(date, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

/** "December 2026". */
export function monthLabel(date: string): string {
  return format(date, { month: "long", year: "numeric" });
}

/** "Dec 6 to 12, 2026", "Nov 29 to Dec 5, 2026" or "Dec 27, 2026 to Jan 2, 2027". */
export function rangeLabel(first: string, last: string): string {
  const year = (d: string) => d.slice(0, 4);
  const month = (d: string) => d.slice(0, 7);
  if (year(first) !== year(last)) {
    const full = { month: "short", day: "numeric", year: "numeric" } as const;
    return `${format(first, full)} to ${format(last, full)}`;
  }
  const start = format(first, { month: "short", day: "numeric" });
  const end =
    month(first) === month(last)
      ? format(last, { day: "numeric" })
      : format(last, { month: "short", day: "numeric" });
  return `${start} to ${end}, ${year(last)}`;
}

/** "Sun" through "Sat", in the order the family's week runs. */
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
