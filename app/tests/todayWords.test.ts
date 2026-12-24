// What the new first page says. Invented people and chores only. May 5, 2027 is a
// Wednesday.

import { describe, expect, it } from "vitest";
import type { CalendarEvent, Chore, Week } from "../shared/types.ts";
import { inkOn } from "../src/themes/pnw/light.ts";
import { byPerson, roundsByDay } from "../src/today/DaysAhead.tsx";
import { clashes, startOf, stillToCome } from "../src/today/Events.tsx";
import { dayWord, lasts, noteFor, stepMinutes, whyWords } from "../src/today/words.ts";

const today = "2027-05-05";
const nameOf = (id: number | null) => (id === 2 ? "Sam" : "Someone");
type Noted = Pick<Chore, "whoDoes" | "flexible" | "plan" | "handoff">;
const chore: Noted = { whoDoes: "owner", flexible: false, plan: null, handoff: null };

describe("the words on a chore", () => {
  it("says how long it takes", () => {
    expect([5, 59, 60, 95, 180].map(lasts)).toEqual([
      "5 min",
      "59 min",
      "1 h",
      "1 h 35 min",
      "3 h",
    ]);
  });

  it("names a day within six days, and dates the rest", () => {
    const days = ["2027-05-05", "2027-05-06", "2027-05-04", "2027-04-29", "2027-05-11"];
    expect(days.map((d) => dayWord(d, today))).toEqual([
      "today",
      "tomorrow",
      "Tuesday",
      "Thursday",
      "Tuesday",
    ]);
    expect(dayWord("2027-05-12", today)).toBe("May 12");
    expect(dayWord("2027-04-28", today)).toBe("Apr 28");
  });

  it("says why, for every reason", () => {
    const say = (why: Parameters<typeof whyWords>[0]) => whyWords(why, today, nameOf);
    expect(say({ kind: "minimum" })).toBe("On your minimum list");
    expect(say({ kind: "date", dueOn: "2027-05-03" })).toBe("Was due Monday");
    expect(say({ kind: "date", dueOn: today })).toBe("Due today");
    expect(say({ kind: "holds", title: "Fold" })).toBe('"Fold" waits on it');
    expect(say({ kind: "since", dueOn: "2027-04-20" })).toBe("Waiting since Apr 20");
    expect(say({ kind: "took", fromId: 2 })).toBe("For Sam");
  });

  it("keeps the line under a name for what somebody has to know", () => {
    const note = (c: Partial<Noted>, why: Parameters<typeof whyWords>[0], rest = false) =>
      noteFor({ ...chore, ...c }, why, { today, nameOf, rest });
    expect(note({}, { kind: "minimum" })).toBe("");
    expect(note({}, { kind: "today" })).toBe("");
    expect(note({ whoDoes: "turns" }, { kind: "minimum" })).toBe("Your turn");
    const plan = { title: "Beach trip" } as Chore["plan"];
    expect(note({ plan }, { kind: "date", dueOn: "2027-05-03" })).toBe(
      "Was due Monday, Beach trip",
    );
    const since = { kind: "since", dueOn: "2027-05-02" } as const;
    expect(note({}, since)).toBe("");
    expect(note({}, since, true)).toBe("Since Sunday");
    // One that may be a little late never says how long it has waited.
    expect(note({ flexible: true }, since, true)).toBe("");
  });
});

describe("the stepper", () => {
  it("goes by tens, with 5 at the bottom", () => {
    const up = (m: number) => stepMinutes(m, true);
    const down = (m: number) => stepMinutes(m, false);
    expect([5, 30, 35, 175, 180].map(up)).toEqual([10, 40, 40, 180, 180]);
    expect([5, 10, 30, 35, 180].map(down)).toEqual([5, 5, 20, 30, 170]);
  });
});

describe("tonight's events", () => {
  const event = (title: string, start: string, end: string, allDay = false) =>
    ({ title, start, end, allDay, time: "6:30 PM to 7:15 PM" }) as CalendarEvent;
  const now = Date.parse("2027-05-05T18:00:00-07:00");

  it("leaves out what is over, and keeps what is on now and what lasts all day", () => {
    const list = [
      event("Lunch", "2027-05-05T12:00:00-07:00", "2027-05-05T13:00:00-07:00"),
      event("Swim class", "2027-05-05T17:30:00-07:00", "2027-05-05T18:15:00-07:00"),
      event("Book club", "2027-05-05T20:00:00-07:00", "2027-05-05T21:30:00-07:00"),
      event("Daycare closed", "2027-05-05", "2027-05-06", true),
    ];
    expect(stillToCome(list, now).map((e) => e.title)).toEqual([
      "Swim class",
      "Book club",
      "Daycare closed",
    ]);
  });

  it("shows the start on its own, and nothing for a whole day", () => {
    expect(startOf({ allDay: false, time: "6:30 PM to 7:15 PM" })).toBe("6:30");
    expect(startOf({ allDay: true, time: "All day" })).toBe("");
  });
});

describe("the days ahead", () => {
  const round = (choreId: number, whoId: number | null) => ({ choreId, whoId, overdue: false });
  const week = {
    today,
    chores: [{ id: 1, title: "Mop" } as Chore, { id: 2, title: "Dust" } as Chore],
    days: [
      { date: today, minutes: 0, rounds: [round(1, 1)] },
      { date: "2027-05-06", minutes: 0, rounds: [round(2, null), round(1, 2), round(9, 1)] },
    ],
  } satisfies Week;

  it("lets only the next round of a chore be ticked, and skips one that is gone", () => {
    const [, tomorrow] = [...roundsByDay(week).values()];
    expect(tomorrow?.map((r) => [r.chore.title, r.next])).toEqual([
      ["Dust", true],
      ["Mop", false],
    ]);
  });

  it("puts yours first, then the others, then nobody's", () => {
    const rounds = [...(roundsByDay(week).get("2027-05-06") ?? [])];
    expect(byPerson(rounds, 2, [1, 2]).map((g) => g.whoId)).toEqual([2, null]);
    expect(byPerson(rounds, 1, [1, 2]).map((g) => g.whoId)).toEqual([2, null]);
  });

  it("marks the later of two events at the same time", () => {
    const at = (key: string, start: string, overlapsWith: string[]) =>
      ({ key, start, overlapsWith }) as CalendarEvent;
    const day = [at("dentist", "15:40", ["chat"]), at("chat", "16:00", ["dentist"])];
    expect(day.map((e) => clashes(e, day))).toEqual([false, true]);
  });
});

it("writes on the sky in the ink that reads best", () => {
  expect(inkOn("#e8cc80")).toBe("#141e1a");
  expect(inkOn("#0b2731")).toBe("#fbf0da");
});
