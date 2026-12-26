import { describe, expect, it } from "vitest";
import { localMidnight, weekStart } from "../server/dates.ts";

const tz = "America/Los_Angeles";

describe("weekStart", () => {
  it("puts a Sunday and the following Monday in different weeks", () => {
    expect(weekStart("2026-03-08")).toBe("2026-03-02"); // Sunday
    expect(weekStart("2026-03-09")).toBe("2026-03-09"); // Monday
  });

  it("finds the Monday from any day of the week", () => {
    expect(weekStart("2026-03-04")).toBe("2026-03-02");
    expect(weekStart("2026-01-01")).toBe("2025-12-29"); // across a year
  });
});

describe("localMidnight", () => {
  it("is 8 a.m. UTC in Pacific standard time", () => {
    expect(localMidnight("2026-03-02", tz).toISOString()).toBe("2026-03-02T08:00:00.000Z");
  });

  it("is 7 a.m. UTC in Pacific daylight time", () => {
    expect(localMidnight("2026-03-09", tz).toISOString()).toBe("2026-03-09T07:00:00.000Z");
  });

  it("uses the offset at midnight on the days the clocks change", () => {
    // Clocks go forward at 2 a.m. on March 8 and back at 2 a.m. on November 1.
    expect(localMidnight("2026-03-08", tz).toISOString()).toBe("2026-03-08T08:00:00.000Z");
    expect(localMidnight("2026-11-01", tz).toISOString()).toBe("2026-11-01T07:00:00.000Z");
    expect(localMidnight("2026-11-02", tz).toISOString()).toBe("2026-11-02T08:00:00.000Z");
  });
});
