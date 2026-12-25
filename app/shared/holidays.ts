// The holidays the pictures dress up for, and when. A day here is YYYY-MM-DD in the family's
// timezone. A new holiday is one entry here and its art in src/themes/pnw/holidays/.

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
const only = (day: string): Season => ({ from: day, to: day, days: [day] });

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

/** The holiday to show on a day, or null. Of two at once, the one whose own day is nearest. */
export function holidayOn(day: string): HolidayId | null {
  const far = (days: readonly string[]) => Math.min(...days.map((d) => daysBetween(d, day)));
  const [first] = seasons(day)
    .filter(({ from, to }) => from <= day && day <= to)
    .sort((a, b) => far(a.days) - far(b.days));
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
