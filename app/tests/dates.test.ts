import { describe, expect, it } from "vitest";
import { isDue } from "../server/dates.ts";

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
