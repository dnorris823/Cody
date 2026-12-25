// The holidays the pictures dress up for, and when. A day here is YYYY-MM-DD in the family's
// timezone. A new holiday is one entry here and its art in src/themes/pnw/holidays/.

import { addDays } from "./calendarDates.ts";

interface Season {
  /** The first and the last day its art shows. */
  from: string;
  to: string;
  /** The holiday itself. Two seasons can overlap, and then this decides. */
  days: readonly string[];
}
interface Holiday {
  label: string;
  /** The season that starts in this year. */
  in: (year: number) => Season;
}

const MS_A_DAY = 86_400_000;
const ymd = (time: number) => new Date(time).toISOString().slice(0, 10);
/** The nth of a weekday in a month, such as the third Monday of January. 0 is Sunday. */
export function nth(n: number, weekday: number, month: number, year: number): string {
  const first = Date.UTC(year, month - 1, 1, 12);
  const wait = (weekday - new Date(first).getUTCDay() + 7) % 7;
  return ymd(first + (wait + (n - 1) * 7) * MS_A_DAY);
}
/** The last of a weekday in a month. */
export function last(weekday: number, month: number, year: number): string {
  const fifth = nth(5, weekday, month, year);
  return Number(fifth.slice(5, 7)) === month ? fifth : nth(4, weekday, month, year);
}
/** Easter Sunday in the Gregorian calendar, by the rule of Meeus, Jones and Butcher. */
export function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const m = Math.floor((a + 11 * h) / 319);
  const l = (2 * (b % 4) + 2 * Math.floor(c / 4) - (c % 4) - h + m + 32) % 7;
  const month = Math.floor((h - m + l + 90) / 25);
  const day = (h - m + l + month + 19) % 32;
  return ymd(Date.UTC(year, month - 1, day, 12));
}
const only = (day: string): Season => ({ from: day, to: day, days: [day] });

/** A Sunday and the day before it. */
const weekend = (sunday: string): Season => ({
  from: addDays(sunday, -1),
  to: sunday,
  days: [sunday],
});

/** The ones with art, in the order of the year. */
export const HOLIDAYS = {
  "new-year": {
    label: "New Year's",
    in: (y) => {
      const days = [`${y}-12-31`, `${y + 1}-01-01`] as const;
      return { from: days[0], to: days[1], days };
    },
  },
  "mlk-day": {
    label: "Martin Luther King Jr. Day",
    in: (y) => only(nth(3, 1, 1, y)),
  },
  valentines: {
    label: "Valentine's Day",
    in: (y) => ({ from: `${y}-02-12`, to: `${y}-02-14`, days: [`${y}-02-14`] }),
  },
  "st-patricks": {
    label: "St. Patrick's Day",
    in: (y) => ({ from: `${y}-03-15`, to: `${y}-03-17`, days: [`${y}-03-17`] }),
  },
  easter: {
    label: "Easter",
    in: (y) => ({ from: addDays(easter(y), -7), to: easter(y), days: [easter(y)] }),
  },
  "mothers-day": {
    label: "Mother's Day",
    in: (y) => weekend(nth(2, 0, 5, y)),
  },
  "memorial-day": {
    label: "Memorial Day",
    in: (y) => only(last(1, 5, y)),
  },
  juneteenth: {
    label: "Juneteenth",
    in: (y) => ({ from: `${y}-06-17`, to: `${y}-06-19`, days: [`${y}-06-19`] }),
  },
  "fathers-day": {
    label: "Father's Day",
    in: (y) => weekend(nth(3, 0, 6, y)),
  },
  "independence-day": {
    label: "Independence Day",
    in: (y) => ({ from: `${y}-07-01`, to: `${y}-07-04`, days: [`${y}-07-04`] }),
  },
  "labor-day": {
    label: "Labor Day",
    // The first Monday of September, with the weekend before it.
    in: (y) => {
      const monday = nth(1, 1, 9, y);
      return { from: addDays(monday, -2), to: monday, days: [monday] };
    },
  },
  halloween: {
    label: "Halloween",
    in: (y) => ({ from: `${y}-10-18`, to: `${y}-10-31`, days: [`${y}-10-31`] }),
  },
  "veterans-day": {
    label: "Veterans Day",
    in: (y) => only(`${y}-11-11`),
  },
  thanksgiving: {
    label: "Thanksgiving",
    // The fourth Thursday of November, with its week from Monday to Sunday.
    in: (y) => {
      const thursday = nth(4, 4, 11, y);
      return { from: addDays(thursday, -3), to: addDays(thursday, 3), days: [thursday] };
    },
  },
  christmas: {
    label: "Christmas",
    in: (y) => ({ from: `${y}-12-01`, to: `${y}-12-26`, days: [`${y}-12-25`] }),
  },
} as const satisfies Record<string, Holiday>;
export type HolidayId = keyof typeof HOLIDAYS;

const ALL = Object.entries(HOLIDAYS) as Array<[HolidayId, Holiday]>;
export const isHoliday = (value: unknown): value is HolidayId =>
  typeof value === "string" && Object.hasOwn(HOLIDAYS, value);

/** The setting's values that aren't a holiday. */
export const BY_CALENDAR = "calendar";
export const NO_HOLIDAY = "none";

const daysBetween = (a: string, b: string) =>
  Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / MS_A_DAY;

/** Every season around a day. New Year's Eve starts in the year before. */
const seasons = (day: string) => {
  const year = Number(day.slice(0, 4));
  return ALL.flatMap(([id, holiday]) =>
    [year - 1, year, year + 1].map((y) => ({ id, ...holiday.in(y) })),
  );
};

/**
 * The holiday to show on a day, or null. Of two at once, the one whose own day is nearest. Some
 * years Father's Day is on June 19. Then the shorter one has that day, and Juneteenth has the
 * two days before it, so both of them show.
 */
export function holidayOn(day: string): HolidayId | null {
  const far = (days: readonly string[]) => Math.min(...days.map((d) => daysBetween(d, day)));
  const [first] = seasons(day)
    .filter(({ from, to }) => from <= day && day <= to)
    .sort(
      (a, b) =>
        far(a.days) - far(b.days) ||
        (far(a.days) === 0 ? daysBetween(a.from, a.to) - daysBetween(b.from, b.to) : 0),
    );
  return first?.id ?? null;
}

/** The next season that starts after a day. */
export function holidayAfter(day: string): { id: HolidayId; from: string } {
  const [next] = seasons(day)
    .filter(({ from }) => from > day)
    .sort((a, b) => a.from.localeCompare(b.from));
  // There is always one: every holiday comes again next year.
  return next as { id: HolidayId; from: string };
}

/** The last day of the season that shows on a day, or null. */
export function holidayUntil(day: string): string | null {
  const id = holidayOn(day);
  const season = seasons(day).find((s) => s.id === id && s.from <= day && day <= s.to);
  return season?.to ?? null;
}

/** Today in a timezone. */
export const dayIn = (timezone: string | undefined, now = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", {
    ...(timezone && { timeZone: timezone }),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
