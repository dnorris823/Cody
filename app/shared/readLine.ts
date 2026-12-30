// Reads one typed line, such as "Buy wipes by Friday for Sam". Plain rules on the device:
// it doesn't ask Cody, so it is free and works at once.

import { addDays, isYmd, weekday } from "./calendarDates.ts";
import { type Cadence, EVERY_DAYS_MAX, EVERY_DAYS_MIN } from "./types.ts";

/** The words it understood, and where they are in the line. */
export interface Mark {
  at: number;
  length: number;
  what: "often" | "day" | "minutes" | "who";
}

export interface ReadLine {
  /** What is left once the marked words are out. */
  title: string;
  marks: Mark[];
  cadence?: Cadence;
  everyDays?: number;
  weekday?: number;
  /** The day a task is due by, as YYYY-MM-DD. */
  dueOn?: string;
  minutes?: number;
  /** Everybody it is for. */
  whoIds?: number[];
  /** An area the line names. Its word stays in the title. */
  areaId?: number;
}

export interface ReadFor {
  /** YYYY-MM-DD in the family's timezone. */
  today: string;
  users: ReadonlyArray<{ id: number; name: string }>;
  areas: ReadonlyArray<{ id: number; name: string }>;
}

const DAY = "sunday|monday|tuesday|wednesday|thursday|friday|saturday";
/** "Sun" and "sat" are words too, so these only count after "every", "by" or "on". */
const SHORT = "sun|mon|tues?|wed|thurs?|thu|fri|sat";
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
/** What a due day can start with. */
const BY = "(?:by |on |due |before )";

const dayNumber = (word: string) => DAYS.indexOf(word.toLowerCase().slice(0, 3));
const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `skip` holds the kinds of mark somebody said no to. Their words stay in the title. */
export function readLine(
  text: string,
  { today, users, areas }: ReadFor,
  skip: ReadonlyArray<Mark["what"]> = [],
): ReadLine {
  let rest = text;
  const out: Omit<ReadLine, "title"> = { marks: [] };

  /** Takes the first match out of the line, unless `use` turns it down. */
  function take(what: Mark["what"], find: RegExp, use: (m: RegExpMatchArray) => unknown): boolean {
    const m = skip.includes(what) ? null : rest.match(find);
    if (m?.index === undefined || use(m) === false) return false;
    const at = m.index + m[0].length - m[0].trimStart().length;
    out.marks.push({ at, length: m[0].trim().length, what });
    rest = `${rest.slice(0, m.index)}${" ".repeat(m[0].length)}${rest.slice(m.index + m[0].length)}`;
    return true;
  }
  const every = (days: number) => {
    if (days < EVERY_DAYS_MIN || days > EVERY_DAYS_MAX) return false;
    Object.assign(out, days === 7 ? { cadence: "weekly" } : { cadence: "every", everyDays: days });
  };
  const weekly = (word?: string) => {
    out.cadence = "weekly";
    if (word) out.weekday = dayNumber(word);
  };

  const repeats =
    take("often", /\bevery (\d+) days?\b/i, (m) => every(Number(m[1]))) ||
    take("often", /\bevery (\d+) weeks?\b/i, (m) => every(Number(m[1]) * 7)) ||
    take("often", /\bevery other day\b/i, () => every(2)) ||
    take("often", /\b(?:every other week|every two weeks)\b/i, () => every(14)) ||
    take("often", new RegExp(`\\bevery (${DAY}|${SHORT})\\b`, "i"), (m) => weekly(m[1])) ||
    take("often", new RegExp(`\\b(?:on )?(${DAY})s\\b`, "i"), (m) => weekly(m[1])) ||
    take("often", /\b(?:every (?:day|night|evening|morning)|daily|nightly)\b/i, () => {
      out.cadence = "daily";
    }) ||
    take("often", /\b(?:every week|weekly|once a week)\b/i, () => weekly()) ||
    take("often", /\b(?:every month|monthly|once a month)\b/i, () => every(30));

  if (!repeats) {
    const onDay = (date: string) => {
      out.dueOn = date;
    };
    const within = (word: string) => {
      const w = word.toLowerCase();
      if (w === "today" || w === "tonight") return today;
      if (w === "tomorrow") return addDays(today, 1);
      // "Friday" on a Friday is the next one. "Today" is there for today.
      return addDays(today, (dayNumber(w) - weekday(today) + 7) % 7 || 7);
    };
    const word = `(today|tonight|tomorrow|${DAY})\\b(?!['’])`;
    const short = `\\b${BY}(${SHORT})\\b`;
    const dated = new RegExp(`\\b${BY}?(${MONTH})\\.? (\\d{1,2})(?:st|nd|rd|th)?\\b`, "i");
    const numbered = new RegExp(`\\b${BY}(\\d{1,2})/(\\d{1,2})\\b`, "i");
    const inDays = /\bin (\d{1,2}) (day|week)s?\b/i;
    const onDate = (month: number, day: number) => {
      const year = Number(today.slice(0, 4));
      const at = (y: number) =>
        `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const date = at(year) < today ? at(year + 1) : at(year);
      return isYmd(date) ? onDay(date) : false;
    };
    take("day", dated, (m) =>
      onDate(MONTHS.indexOf((m[1] ?? "").toLowerCase().slice(0, 3)) + 1, Number(m[2])),
    ) ||
      take("day", numbered, (m) => onDate(Number(m[1]), Number(m[2]))) ||
      take("day", inDays, (m) =>
        onDay(addDays(today, Number(m[1]) * (m[2]?.toLowerCase() === "week" ? 7 : 1))),
      ) ||
      // "By Friday" before "Friday", so "Pack for Friday by Thursday" is due on Thursday.
      [`\\b${BY}${word}`, short, `\\b${word}`].some((find) =>
        take("day", new RegExp(find, "i"), (m) => onDay(within(m[1] ?? ""))),
      );
  }

  take("minutes", /\b(?:takes |for )?(\d{1,3}) ?(?:min|mins|minutes)\b/i, (m) => {
    const minutes = Number(m[1]);
    if (minutes < 1) return false;
    out.minutes = minutes;
  }) ||
    take("minutes", /\b(?:takes |for )?(\d)(?: |-)?(?:h|hour|hours)\b/i, (m) => {
      if (Number(m[1]) < 1) return false;
      out.minutes = Number(m[1]) * 60;
    });

  if (users.length > 0) {
    const names = users.map((u) => escaped(u.name)).join("|");
    // "For both of us", but not "for everyone": snacks for everyone are one person's job.
    const all = /\bfor (?:(both)|all|each) of us\b/i;
    // "Call Sam" is about Sam and not for them, so a bare name needs a comma.
    const some = new RegExp(
      `\\bfor ((?:${names})(?:(?:,? and |, | & )(?:${names}))*)\\b(?!['’])|, ?(${names})\\s*$`,
      "i",
    );
    take("who", all, (m) => {
      if (users.length < 2 || (m[1] && users.length > 2)) return false;
      out.whoIds = users.map((u) => u.id);
    }) ||
      take("who", some, (m) => {
        const said = (m[1] ?? m[2] ?? "").toLowerCase().split(/,? and |, | & /);
        out.whoIds = users.filter((u) => said.includes(u.name.toLowerCase())).map((u) => u.id);
      });
  }

  // The longest name first, so "Laundry room" wins over "Laundry".
  const area = [...areas]
    .sort((a, b) => b.name.length - a.name.length)
    .find((a) => new RegExp(`\\b${escaped(a.name.replace(/s$/i, ""))}s?\\b`, "i").test(rest));
  if (area) out.areaId = area.id;

  const title = rest
    .replace(/\s+/g, " ")
    .replace(/\s+([,.])/g, "$1")
    .replace(/[\s,]+$/, "")
    .trim();
  return { ...out, title: title.charAt(0).toUpperCase() + title.slice(1) };
}
