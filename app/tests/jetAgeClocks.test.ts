import { describe, expect, it } from "vitest";
import { clockAngles } from "../src/themes/jet-age.tsx";

// The lounge's world clocks show the real time in each city.
describe("clockAngles", () => {
  const now = new Date("2026-12-09T15:10:30Z");

  it("sets London to the time there", () => {
    // 15:10:30 is 3:10:30 on a twelve-hour face.
    expect(clockAngles(now, "Europe/London")).toEqual({
      hour: (3 + 10.5 / 60) * 30,
      minute: 10.5 * 6,
      second: 30 * 6,
    });
  });

  it("moves each city by its offset", () => {
    expect(clockAngles(now, "Europe/Paris").hour).toBeCloseTo((4 + 10.5 / 60) * 30);
    expect(clockAngles(now, "Asia/Tokyo").hour).toBeCloseTo((0 + 10.5 / 60) * 30);
    expect(clockAngles(now, "America/New_York").hour).toBeCloseTo((10 + 10.5 / 60) * 30);
  });

  it("keeps the minute and second hands the same in every city", () => {
    const tokyo = clockAngles(now, "Asia/Tokyo");
    expect(tokyo.minute).toBe(63);
    expect(tokyo.second).toBe(180);
  });
});
