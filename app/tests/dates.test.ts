import { describe, expect, it } from "vitest";
import {
  addDays,
  freshness,
  isDue,
  type Projectable,
  projectDue,
  type Repeatable,
} from "../server/dates.ts";

const tz = "America/Los_Angeles";

describe("isDue", () => {
  it("is due when never done", () => {
    expect(isDue("daily", null, new Date(), tz)).toBe(true);
    expect(isDue("once", null, new Date(), tz)).toBe(true);
  });

  it("counts days in the family's timezone, not 24-hour blocks", () => {
    // 11 p.m. Monday in Los Angeles, then 7 a.m. Tuesday: a new day.
    const doneLate = "2026-03-03T07:00:00Z";
    const nextMorning = new Date("2026-03-03T15:00:00Z");
    expect(isDue("daily", doneLate, nextMorning, tz)).toBe(true);
  });

  it("is not due again the same evening", () => {
    const done = "2026-03-03T02:00:00Z"; // 6 p.m. Monday
    const later = new Date("2026-03-03T06:00:00Z"); // 10 p.m. Monday
    expect(isDue("daily", done, later, tz)).toBe(false);
  });

  it("makes weekly chores due after seven days", () => {
    const done = "2026-03-02T18:00:00Z";
    expect(isDue("weekly", done, new Date("2026-03-08T18:00:00Z"), tz)).toBe(false);
    expect(isDue("weekly", done, new Date("2026-03-09T18:00:00Z"), tz)).toBe(true);
  });

  it("never brings back a one-off chore", () => {
    expect(isDue("once", "2026-03-02T18:00:00Z", new Date("2027-01-01T00:00:00Z"), tz)).toBe(false);
  });
});

describe("projectDue", () => {
  // Noon on Thursday, March 5, 2026, in Los Angeles.
  const now = new Date("2026-03-05T20:00:00Z");
  const today = "2026-03-05";
  const added = "2026-02-01T18:00:00Z";

  type Item = Projectable & { name: string };
  const chore = (name: string, cadence: Item["cadence"], lastDoneAt: string | null): Item => ({
    name,
    cadence,
    lastDoneAt,
    createdAt: added,
  });

  /** Each day that has chores, as "date: name, name!" with ! for overdue. */
  function plan(items: Item[], from = today, days = 21, at = now): string[] {
    return projectDue(items, from, days, at, tz)
      .filter((d) => d.due.length > 0)
      .map(
        (d) => `${d.date}: ${d.due.map((x) => x.item.name + (x.overdue ? "!" : "")).join(", ")}`,
      );
  }

  it("returns every day in the range, even empty ones", () => {
    const days = projectDue([], today, 3, now, tz);
    expect(days.map((d) => d.date)).toEqual(["2026-03-05", "2026-03-06", "2026-03-07"]);
  });

  it("shows a weekly chore done today a week from now, then every week", () => {
    const doneThisMorning = "2026-03-05T16:00:00Z";
    expect(plan([chore("Mop", "weekly", doneThisMorning)])).toEqual([
      "2026-03-12: Mop",
      "2026-03-19: Mop",
    ]);
  });

  it("shows a weekly chore never done on today as overdue, then every week", () => {
    expect(plan([chore("Mop", "weekly", null)])).toEqual([
      "2026-03-05: Mop!",
      "2026-03-12: Mop",
      "2026-03-19: Mop",
    ]);
  });

  it("does not call a chore added today overdue", () => {
    const fresh = { ...chore("Mop", "weekly", null), createdAt: "2026-03-05T17:00:00Z" };
    expect(plan([fresh], today, 1)).toEqual(["2026-03-05: Mop"]);
  });

  it("shows a weekly chore that is due later this week on that day", () => {
    const lastFriday = "2026-02-27T18:00:00Z";
    expect(plan([chore("Mop", "weekly", lastFriday)], today, 7)).toEqual(["2026-03-06: Mop"]);
  });

  it("brings a late weekly chore to today, then counts the next week from today", () => {
    const twoWeeksAgo = "2026-02-19T18:00:00Z";
    expect(plan([chore("Mop", "weekly", twoWeeksAgo)], today, 8)).toEqual([
      "2026-03-05: Mop!",
      "2026-03-12: Mop",
    ]);
  });

  it("shows an overdue one-time chore on today only", () => {
    expect(plan([chore("Fix the gate", "once", null)])).toEqual(["2026-03-05: Fix the gate!"]);
  });

  it("drops a one-time chore once it is done", () => {
    expect(plan([chore("Fix the gate", "once", "2026-03-01T18:00:00Z")])).toEqual([]);
  });

  it("leaves daily chores out", () => {
    expect(plan([chore("Dishes", "daily", null)])).toEqual([]);
  });

  it("shows nothing on past days", () => {
    const lastWeek = addDays(today, -7);
    expect(plan([chore("Fix the gate", "once", null)], lastWeek, 14)).toEqual([
      "2026-03-05: Fix the gate!",
    ]);
    expect(plan([chore("Mop", "weekly", null)], lastWeek, 7)).toEqual([]);
  });

  it("starts a range in the future without today's overdue chores", () => {
    expect(plan([chore("Mop", "weekly", null)], "2026-03-10", 7)).toEqual(["2026-03-12: Mop"]);
  });

  it("keeps a weekly chore on the same weekday across the daylight saving change", () => {
    // Clocks in Los Angeles spring forward at 2 a.m. on Sunday, March 8, 2026.
    // Done at 11:30 p.m. Saturday the 7th, which is already the 8th in UTC.
    const lateSaturday = "2026-03-08T07:30:00Z";
    const sameEvening = new Date("2026-03-08T07:45:00Z");
    expect(plan([chore("Mop", "weekly", lateSaturday)], "2026-03-07", 21, sameEvening)).toEqual([
      "2026-03-14: Mop",
      "2026-03-21: Mop",
    ]);
  });

  it("keeps a weekly chore on the same weekday when the clocks fall back", () => {
    // Clocks fall back at 2 a.m. on Sunday, November 1, 2026.
    const lateSaturday = "2026-10-25T06:30:00Z"; // 11:30 p.m. Saturday, October 24
    const sunday = new Date("2026-10-25T19:00:00Z");
    expect(plan([chore("Mop", "weekly", lateSaturday)], "2026-10-25", 14, sunday)).toEqual([
      "2026-10-31: Mop",
      "2026-11-07: Mop",
    ]);
  });
});

describe("freshness", () => {
  // Noon on Thursday, March 5, 2026, in Los Angeles.
  const now = new Date("2026-03-05T20:00:00Z");
  const chore = (cadence: Repeatable["cadence"], lastDoneAt: string | null): Repeatable => ({
    cadence,
    lastDoneAt,
    createdAt: "2026-02-01T18:00:00Z",
  });

  it("is full for a chore done today", () => {
    expect(freshness(chore("daily", "2026-03-05T16:00:00Z"), now, tz)).toBe(1);
    expect(freshness(chore("weekly", "2026-03-05T16:00:00Z"), now, tz)).toBe(1);
  });

  it("is half on the day a chore falls due", () => {
    expect(freshness(chore("daily", "2026-03-04T18:00:00Z"), now, tz)).toBe(0.5);
    expect(freshness(chore("weekly", "2026-02-26T18:00:00Z"), now, tz)).toBe(0.5);
  });

  it("falls a little each day between", () => {
    // Done Sunday, four days ago.
    expect(freshness(chore("weekly", "2026-03-01T18:00:00Z"), now, tz)).toBeCloseTo(1 - 4 / 14);
  });

  it("is empty for a chore one interval late, and stays there", () => {
    expect(freshness(chore("daily", "2026-03-03T18:00:00Z"), now, tz)).toBe(0);
    expect(freshness(chore("weekly", "2026-02-19T18:00:00Z"), now, tz)).toBe(0);
    expect(freshness(chore("weekly", "2026-01-01T18:00:00Z"), now, tz)).toBe(0);
  });

  it("counts a chore never done as due since it was added", () => {
    const addedToday = { ...chore("weekly", null), createdAt: "2026-03-05T17:00:00Z" };
    expect(freshness(addedToday, now, tz)).toBe(0.5);
    const addedLastFriday = { ...chore("weekly", null), createdAt: "2026-02-27T18:00:00Z" };
    expect(freshness(addedLastFriday, now, tz)).toBeCloseTo(0.5 - 6 / 14);
  });

  it("has no freshness for a one-time chore", () => {
    expect(freshness(chore("once", null), now, tz)).toBeNull();
    expect(freshness(chore("once", "2026-03-05T16:00:00Z"), now, tz)).toBeNull();
  });

  it("counts days in the family's timezone, not 24-hour blocks", () => {
    // 11 p.m. Monday in Los Angeles, then 7 a.m. Tuesday: one day later.
    const doneLate = "2026-03-03T07:00:00Z";
    expect(freshness(chore("daily", doneLate), new Date("2026-03-03T15:00:00Z"), tz)).toBe(0.5);
  });

  it("counts whole days across the daylight saving change", () => {
    // Clocks in Los Angeles spring forward at 2 a.m. on Sunday, March 8, 2026,
    // so Saturday night to the next Saturday night is 167 hours, not 168.
    const lateSaturday = "2026-03-08T07:30:00Z"; // 11:30 p.m. Saturday, March 7
    const sixDaysLater = new Date("2026-03-14T06:30:00Z"); // 11:30 p.m. Friday, March 13
    const sevenDaysLater = new Date("2026-03-15T06:30:00Z"); // 11:30 p.m. Saturday, March 14
    expect(freshness(chore("weekly", lateSaturday), sixDaysLater, tz)).toBeCloseTo(1 - 6 / 14);
    expect(freshness(chore("weekly", lateSaturday), sevenDaysLater, tz)).toBe(0.5);
    // Clocks fall back at 2 a.m. on Sunday, November 1, 2026: a 25-hour day.
    // Done just after midnight, it is still that day 24 hours and 15 minutes later.
    const justAfterMidnight = "2026-11-01T07:30:00Z"; // 12:30 a.m. Sunday, November 1
    const lateSunday = new Date("2026-11-02T07:45:00Z"); // 11:45 p.m. Sunday, November 1
    expect(freshness(chore("daily", justAfterMidnight), lateSunday, tz)).toBe(1);
  });
});
