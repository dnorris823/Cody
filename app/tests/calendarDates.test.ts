// Date arithmetic behind the Calendar page's today, week and month views.

import { describe, expect, it } from "vitest";
import {
  addDays,
  isYmd,
  monthGrid,
  monthStart,
  stepDate,
  viewRange,
  weekStart,
} from "../shared/calendarDates.ts";

describe("isYmd", () => {
  it("accepts real dates only", () => {
    expect(isYmd("2026-12-06")).toBe(true);
    expect(isYmd("2028-02-29")).toBe(true);
    expect(isYmd("2026-02-29")).toBe(false);
    expect(isYmd("2026-13-01")).toBe(false);
    expect(isYmd("2026-1-01")).toBe(false);
    expect(isYmd("today")).toBe(false);
  });
});

describe("weeks", () => {
  it("start on Sunday", () => {
    expect(weekStart("2026-12-06")).toBe("2026-12-06");
    expect(weekStart("2026-12-12")).toBe("2026-12-06");
    expect(weekStart("2027-01-02")).toBe("2026-12-27");
  });

  it("count days across a daylight saving change", () => {
    expect(addDays("2026-10-31", 1)).toBe("2026-11-01");
    expect(addDays("2026-11-01", 1)).toBe("2026-11-02");
    expect(addDays("2026-03-07", 2)).toBe("2026-03-09");
  });
});

describe("monthGrid", () => {
  it("uses 6 weeks for a month that needs them", () => {
    // May 2026 starts on a Friday and ends on a Sunday.
    expect(monthGrid("2026-05-20")).toEqual({ from: "2026-04-26", weeks: 6 });
  });

  it("uses 4 weeks for a February that fits exactly", () => {
    // February 2026 starts on a Sunday and has 28 days.
    expect(monthGrid("2026-02-10")).toEqual({ from: "2026-02-01", weeks: 4 });
  });

  it("uses 5 weeks for an ordinary month", () => {
    expect(monthGrid("2026-12-06")).toEqual({ from: "2026-11-29", weeks: 5 });
  });
});

describe("views", () => {
  it("ask for the days each view shows", () => {
    expect(viewRange("today", "2026-12-09")).toEqual({ from: "2026-12-09", days: 1 });
    expect(viewRange("week", "2026-12-09")).toEqual({ from: "2026-12-06", days: 7 });
    expect(viewRange("month", "2026-05-20")).toEqual({ from: "2026-04-26", days: 42 });
  });

  it("step one day, week or month at a time", () => {
    expect(stepDate("today", "2026-12-31", 1)).toBe("2027-01-01");
    expect(stepDate("week", "2026-12-09", -1)).toBe("2026-12-02");
    expect(stepDate("month", "2026-01-31", 1)).toBe("2026-02-01");
    expect(stepDate("month", "2026-01-15", -1)).toBe("2025-12-01");
    expect(monthStart("2026-12-06")).toBe("2026-12-01");
  });
});
