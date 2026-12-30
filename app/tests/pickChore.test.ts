// The order the "Just one" view shows chores in. Invented chores.

import { describe, expect, it } from "vitest";
import { ALWAYS } from "../shared/choreDates.ts";
import { byLongestDue, dueSince } from "../shared/pickChore.ts";
import type { Chore } from "../shared/types.ts";
import { pointsWorth } from "./pointsFixture.ts";
import { MINIMUM } from "./tagFixture.ts";

function chore(id: number, fields: Partial<Chore> = {}): Chore {
  return {
    id,
    title: `Chore ${id}`,
    areaId: null,
    assigneeId: null,
    effectiveAssigneeId: 1,
    cadence: "daily",
    everyDays: null,
    weekday: null,
    ...ALWAYS,
    closed: null,
    flexible: false,
    tags: [],
    energy: "medium",
    firstStep: null,
    description: null,
    together: null,
    steps: [],
    points: pointsWorth(),
    estimateMinutes: null,
    estimateSource: null,
    typedEstimateMinutes: null,
    plan: null,
    handoff: null,
    made: null,
    waiting: false,
    whoDoes: "owner",
    turnOrder: [],
    movedTo: null,
    movedFrom: null,
    waitsFor: [],
    holdsUp: [],
    lastDoneAt: null,
    lastDoneBy: null,
    due: true,
    freshness: "due",
    createdAt: "2026-11-01T12:00:00.000Z",
    ...fields,
  };
}

describe("dueSince", () => {
  it("counts a chore never done as due since it was added", () => {
    expect(dueSince(chore(1, { createdAt: "2026-12-01T08:00:00.000Z" }))).toBe(
      Date.parse("2026-12-01T08:00:00.000Z"),
    );
  });

  it("adds a day to a daily chore and a week to a weekly one", () => {
    const lastDoneAt = "2026-12-01T08:00:00.000Z";
    expect(dueSince(chore(1, { cadence: "daily", lastDoneAt }))).toBe(
      Date.parse("2026-12-02T08:00:00.000Z"),
    );
    expect(dueSince(chore(1, { cadence: "weekly", lastDoneAt }))).toBe(
      Date.parse("2026-12-08T08:00:00.000Z"),
    );
  });
});

describe("byLongestDue", () => {
  it("puts minimum chores before the longest overdue", () => {
    const oldest = chore(1, { createdAt: "2026-01-01T00:00:00.000Z" });
    const minimum = chore(2, { tags: [MINIMUM], createdAt: "2026-12-05T00:00:00.000Z" });
    expect([oldest, minimum].sort(byLongestDue).map((c) => c.id)).toEqual([2, 1]);
  });

  it("orders by how long ago a chore fell due, not when it was last done", () => {
    // Done 9 days ago weekly: due 2 days ago. Done 3 days ago daily: due 2 days ago, a bit earlier.
    const weekly = chore(1, { cadence: "weekly", lastDoneAt: "2026-11-27T20:00:00.000Z" });
    const daily = chore(2, { cadence: "daily", lastDoneAt: "2026-12-03T08:00:00.000Z" });
    expect([weekly, daily].sort(byLongestDue).map((c) => c.id)).toEqual([2, 1]);
  });

  it("breaks ties by id", () => {
    expect([chore(3), chore(1), chore(2)].sort(byLongestDue).map((c) => c.id)).toEqual([1, 2, 3]);
  });
});
