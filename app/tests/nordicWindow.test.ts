import { describe, expect, it } from "vitest";
import { clockAt, daylightAt, moonPhase, moonShift } from "../src/themes/nordic.tsx";

// Nordic's window: which sky shows at which hour, and where the moon is.

describe("the part of the day", () => {
  it.each([
    [6, 0, "morning"],
    [10, 59, "morning"],
    [11, 0, "afternoon"],
    [15, 59, "afternoon"],
    [16, 0, "evening"],
    [21, 59, "evening"],
    [22, 0, "night"],
    [0, 0, "night"],
    [5, 59, "night"],
  ] as const)("%i:%i is %s", (hour, minute, part) => {
    expect(daylightAt(hour, minute).part).toBe(part);
  });

  it("runs progress from 0 to 1 through each part, night across midnight", () => {
    expect(daylightAt(6, 0).progress).toBe(0);
    expect(daylightAt(13, 30).progress).toBeCloseTo(0.5);
    expect(daylightAt(2, 0).progress).toBeCloseTo(0.5);
    expect(daylightAt(5, 59).progress).toBeLessThan(1);
  });
});

describe("the clock", () => {
  it("reads the wall clock in a given time zone", () => {
    // 03:30 UTC is 19:30 the evening before in Los Angeles, in winter.
    const when = new Date("2026-12-08T03:30:00Z");
    expect(clockAt(when, "America/Los_Angeles")).toEqual({ hour: 19, minute: 30 });
    expect(clockAt(when, "Europe/Oslo")).toEqual({ hour: 4, minute: 30 });
  });
});

describe("the moon", () => {
  it("is new on a known new moon and full half a cycle later", () => {
    // New moon on 1 December 2024 at 06:21 UTC, full moon on 15 December at 09:02.
    const newMoon = moonPhase(new Date("2024-12-01T06:21:00Z"));
    expect(Math.min(newMoon, 1 - newMoon)).toBeLessThan(0.02);
    expect(moonPhase(new Date("2024-12-15T09:02:00Z"))).toBeCloseTo(0.5, 1);
  });

  it("slides the dark side left while waxing and right while waning", () => {
    expect(moonShift(0.25)).toBeCloseTo(-0.5);
    expect(moonShift(0.75)).toBeCloseTo(0.5);
    expect(Math.abs(moonShift(0.5))).toBeCloseTo(1);
  });

  it("keeps a thin crescent at new moon", () => {
    expect(Math.abs(moonShift(0))).toBeGreaterThan(0.1);
  });
});
