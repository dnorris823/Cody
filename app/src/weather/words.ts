import { addDays } from "../../shared/calendarDates.ts";
import { clockOf, dayOf } from "../../shared/forecast.ts";

/** "Today", "Tomorrow" or "Saturday". */
export function dayName(date: string, zone: string | undefined): string {
  const today = dayOf(Date.now(), zone);
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  return weekdayOf(date);
}
export const weekdayOf = (date: string, weekday: "long" | "short" = "long"): string =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday, timeZone: "UTC" });

/** "4 PM today", "4 AM Sunday". A warning says when it starts and ends this way. */
export function momentWords(when: string, zone: string | undefined): string {
  const day = dayName(dayOf(when, zone), zone);
  return `${clockOf(when, zone)} ${day === "Today" || day === "Tomorrow" ? day.toLowerCase() : day}`;
}
/** "Thu, Jan 7". */
export const dateWords = (when: number, zone: string | undefined): string =>
  new Date(when).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: zone,
  });
