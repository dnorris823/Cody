// How much rain and melted snow has fallen, next to what is normal there. server/pastRain.ts
// asks for it. Every number is an estimate from a weather model, and the page says so.

import { addDays, weekday } from "./calendarDates.ts";

export interface RainDay {
  /** YYYY-MM-DD, in the timezone of the place. */
  date: string;
  /** Inches of rain and melted snow. */
  rain: number;
}
export interface RainTotal {
  span: "today" | "week" | "month" | "season";
  /** The first day it counts. */
  from: string;
  /** Null when a day in it is missing. */
  fell: number | null;
  /** What falls there by this day in a middling year. Null when nobody knows. */
  normal: number | null;
}
export interface RainSoFar {
  /** When Cody asked for the newest part. */
  at: string;
  /** The day it calls today. After midnight it is over. */
  today: string;
  totals: RainTotal[];
  /** The last two weeks, today last. A day that nobody knows is left out. */
  days: RainDay[];
}

/** The years behind "normal", the same ones the National Weather Service uses. */
export const NORMAL_YEARS = { from: 1991, to: 2020 };
/** The days in the chart. */
export const PAST_DAYS = 14;
/** A normal day is the middle of this many days on each side, so one old storm isn't a date. */
const AROUND = 7;

/** October 1, when the rainy season starts: this year's, or last year's before that day. */
export const seasonStart = (today: string): string => {
  const year = Number(today.slice(0, 4));
  return today.slice(5) >= "10-01" ? `${year}-10-01` : `${year - 1}-10-01`;
};
const weekStart = (today: string) => addDays(today, -weekday(today));
/** The first day any total needs. */
export const firstDay = (today: string): string =>
  [seasonStart(today), weekStart(today)].sort()[0] as string;

const KEYS = Array.from({ length: 366 }, (_, n) => addDays("2020-01-01", n).slice(5));
const PLACE = new Map(KEYS.map((key, n) => [key, n]));

/** What falls on each day of the year in a middling year, by "MM-DD". */
export function normalDays(days: readonly RainDay[]): Map<string, number> {
  const [sums, counts] = [new Array<number>(366).fill(0), new Array<number>(366).fill(0)];
  for (const { date, rain } of days) {
    const at = PLACE.get(date.slice(5)) ?? 0;
    for (let by = -AROUND; by <= AROUND; by++) {
      const n = (at + by + 366) % 366;
      sums[n] = (sums[n] ?? 0) + rain;
      counts[n] = (counts[n] ?? 0) + 1;
    }
  }
  return new Map(KEYS.map((key, n) => [key, (sums[n] ?? 0) / Math.max(1, counts[n] ?? 0)]));
}

/** The totals up to now. `gone` is how much of today is over, 0 to 1. */
export function rainSoFar(
  at: string,
  today: string,
  gone: number,
  fell: ReadonlyMap<string, number>,
  normal: ReadonlyMap<string, number> | null,
): RainSoFar {
  const total = (span: RainTotal["span"], from: string): RainTotal => {
    let [sum, usual, whole] = [0, 0, true];
    for (let day = from; day <= today; day = addDays(day, 1)) {
      const rain = fell.get(day);
      if (rain === undefined) whole = false;
      else sum += rain;
      usual += (normal?.get(day.slice(5)) ?? 0) * (day === today ? gone : 1);
    }
    // One day has no normal: it rains or it doesn't.
    const known = normal !== null && span !== "today";
    return { span, from, fell: whole ? sum : null, normal: known ? usual : null };
  };
  return {
    at,
    today,
    totals: [
      total("today", today),
      total("week", weekStart(today)),
      total("month", `${today.slice(0, 7)}-01`),
      total("season", seasonStart(today)),
    ],
    days: Array.from({ length: PAST_DAYS }, (_, n) => addDays(today, n - PAST_DAYS + 1)).flatMap(
      (date) => {
        const rain = fell.get(date);
        return rain === undefined ? [] : { date, rain };
      },
    ),
  };
}

/** "More than normal", "about normal". Null when there is too little to compare. */
export function besideNormal({ fell, normal }: RainTotal): string | null {
  if (fell === null || normal === null || normal < 0.1) return null;
  const share = fell / normal;
  if (share >= 0.85 && share <= 1.15) return "about normal";
  if (share < 0.1) return "far less than normal";
  if (share < 1) return `${Math.round((1 - share) * 100)}% less than normal`;
  return share < 2
    ? `${Math.round((share - 1) * 100)}% more than normal`
    : `${Number(share.toFixed(1))} times the normal`;
}
