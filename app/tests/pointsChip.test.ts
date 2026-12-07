// The points chip's five states (issue 135). Invented values only.

import { describe, expect, it } from "vitest";
import type { PointsInfo } from "../shared/types.ts";
import { dayLabel, pointsChip, todayHere, windowLine } from "../src/lib/points.ts";

// Thursday, March 5, 2026.
const today = "2026-03-05";

const info = (more: Partial<PointsInfo> = {}): PointsInfo => ({
  lines: [{ kind: "effort", label: "Medium effort", amount: 2 }],
  now: 4,
  tomorrow: 4,
  cap: 15,
  paid: null,
  paysAgainOn: null,
  dueOn: today,
  ...more,
});

describe("the points chip", () => {
  it("shows what a due chore is worth", () => {
    expect(pointsChip(info(), true, today)).toMatchObject({ text: "4 pts", muted: false });
    expect(pointsChip(info({ now: 1 }), true, today).text).toBe("1 pt");
  });

  it("marks a rescue that grows, and names who it pays", () => {
    const rescue = info({
      lines: [
        { kind: "effort", label: "Medium effort", amount: 2 },
        { kind: "rescue", label: "Waited 4 days", amount: 4 },
      ],
      now: 6,
      tomorrow: 7,
    });
    expect(pointsChip(rescue, true, today)).toMatchObject({ text: "6 pts to you ↑", muted: false });
    // At the rescue's limit it pays the helper, but no longer grows.
    expect(pointsChip({ ...rescue, tomorrow: 6 }, true, today).text).toBe("6 pts to you");
  });

  it("shows the cap", () => {
    expect(pointsChip(info({ now: 15 }), true, today).text).toBe("15 pts max");
  });

  it("shows a paid chore muted, with the day it pays again", () => {
    const paid = info({
      now: 0,
      paid: { userId: 1, amount: 4, at: "2026-03-04T20:00:00Z" },
      paysAgainOn: "2026-03-09",
    });
    expect(pointsChip(paid, false, today)).toMatchObject({ text: "Paid · again Mon", muted: true });
    expect(pointsChip({ ...paid, paysAgainOn: null }, false, today).text).toBe("Paid");
  });

  it("shows a chore not due yet muted, with the day it falls due", () => {
    expect(pointsChip(info({ dueOn: "2026-03-12" }), false, today)).toMatchObject({
      text: "4 pts from Mar 12",
      muted: true,
    });
    expect(pointsChip(info({ dueOn: "2026-03-06" }), false, today).text).toBe(
      "4 pts from tomorrow",
    );
    expect(pointsChip(info({ dueOn: "2026-03-09" }), false, today).text).toBe("4 pts from Mon");
  });

  it("names the receipt in its label, for a screen reader", () => {
    expect(pointsChip(info(), true, today).label).toBe("4 points. Open the points receipt");
  });
});

describe("day labels", () => {
  it("reads near days by name and far ones by date", () => {
    expect(dayLabel(today, today)).toBe("today");
    expect(dayLabel("2026-03-04", today)).toBe("yesterday");
    expect(dayLabel("2026-03-02", today)).toBe("Mon");
    expect(dayLabel("2026-03-20", today)).toBe("Mar 20");
  });

  it("reads today on this device", () => {
    expect(todayHere(new Date(2026, 2, 5, 23, 30))).toBe("2026-03-05");
  });
});

describe("the receipt foot", () => {
  it("says how often the chore pays", () => {
    expect(windowLine("daily", null)).toBe("Pays once a day.");
    expect(windowLine("weekly", null)).toBe("Pays once a week, Monday to Sunday.");
    expect(windowLine("every", 3)).toBe("Pays once every 3 days.");
    expect(windowLine("once", null)).toBe("Pays once.");
  });
});
