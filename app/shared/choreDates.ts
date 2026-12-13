// When a chore runs: always, between exact dates, or for part of every year
// (issue 196). The labels live here so the app, the history log and Cody all
// word a window the same way. The due-date rule itself is in server/dates.ts.

import { isYmd } from "./calendarDates.ts";

/**
 * The days a chore runs. Both ends count as inside, and null means no limit.
 * A chore has exact dates or a season, never both.
 */
export interface ChoreDates {
  /** The first day, as YYYY-MM-DD. */
  startsOn: string | null;
  /** The last day, as YYYY-MM-DD. */
  endsOn: string | null;
  /** The first day of a season that comes every year, as MM-DD. Set with `seasonTo`. */
  seasonFrom: string | null;
  /** The season's last day, as MM-DD. Before `seasonFrom` when it crosses the new year. */
  seasonTo: string | null;
}

export const ALWAYS: ChoreDates = {
  startsOn: null,
  endsOn: null,
  seasonFrom: null,
  seasonTo: null,
};

/** Set while a chore is outside its window. `opensOn` is null once it has ended for good. */
export interface Closed {
  /** The next day it runs again, as YYYY-MM-DD. */
  opensOn: string | null;
}

/** Whether `value` is a real MM-DD day. "02-29" is, and "02-30" is not. */
export function isMonthDay(value: string): boolean {
  // 2028 is a leap year.
  return isYmd(`2028-${value}`);
}

/** How many days a season can pick from in a month, 1 for January. February has 29. */
export function seasonMonthDays(month: number): number {
  return new Date(Date.UTC(2028, month, 0, 12)).getUTCDate();
}

function longDay(ymd: string, withYear: boolean): string {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

/** "April 1", from "04-01". */
const seasonDay = (monthDay: string) => longDay(`2028-${monthDay}`, false);

/** "Always", "April 1 to October 31", "From June 1, 2027", "Until June 1, 2027". */
export function whenLabel(dates: ChoreDates): string {
  if (dates.seasonFrom !== null && dates.seasonTo !== null) {
    return `${seasonDay(dates.seasonFrom)} to ${seasonDay(dates.seasonTo)}`;
  }
  const { startsOn, endsOn } = dates;
  if (startsOn !== null && endsOn !== null) {
    return `${longDay(startsOn, true)} to ${longDay(endsOn, true)}`;
  }
  if (startsOn !== null) return `From ${longDay(startsOn, true)}`;
  if (endsOn !== null) return `Until ${longDay(endsOn, true)}`;
  return "Always";
}

/**
 * "Starts April 1" or "Ended" for a chore outside its window, else null. An
 * exact start date in another year names the year. `today` is YYYY-MM-DD.
 */
export function closedLabel(
  chore: ChoreDates & { closed: Closed | null },
  today: string,
): string | null {
  if (chore.closed === null) return null;
  const { opensOn } = chore.closed;
  if (opensOn === null) return "Ended";
  const otherYear = chore.startsOn !== null && opensOn.slice(0, 4) !== today.slice(0, 4);
  return `Starts ${longDay(opensOn, otherYear)}`;
}
