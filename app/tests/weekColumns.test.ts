// The week in the calendar on a wide page: whole days, in order, in columns about as tall.

import { describe, expect, it } from "vitest";
import { splitDays } from "../src/components/calendar/WeekView.tsx";

describe("splitDays", () => {
  it("keeps the days in order and uses them all", () => {
    expect(splitDays([2, 2, 2, 2, 2, 2, 2], 2)).toEqual([3, 7]);
    expect(splitDays([1, 1, 1, 1, 1, 1], 3)).toEqual([2, 4, 6]);
  });

  it("gives a busy day a column with fewer others in it", () => {
    expect(splitDays([2, 2, 14, 7, 7, 8, 9], 3)).toEqual([3, 5, 7]);
  });

  it("never leaves a column empty", () => {
    expect(splitDays([30, 1, 1, 1, 1, 1, 1], 3)[0]).toBe(1);
  });
});
