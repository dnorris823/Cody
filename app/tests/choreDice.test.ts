// The chore dice (issue 89). Invented chores, and a seeded random source so
// every run rolls the same numbers.

import { describe, expect, it } from "vitest";
import { ALWAYS } from "../shared/choreDates.ts";
import {
  daysOverdue,
  diceButton,
  diceWeight,
  type Random,
  rollDice,
  rollsAfter,
} from "../shared/choreDice.ts";
import type { Chore } from "../shared/types.ts";
import { pointsWorth } from "./pointsFixture.ts";
import { MINIMUM } from "./tagFixture.ts";

const DAY_MS = 86_400_000;
const NOW = Date.parse("2026-12-06T12:00:00.000Z");

/** A chore that fell due `days` days before NOW. */
function chore(id: number, days: number, fields: Partial<Chore> = {}): Chore {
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
    createdAt: new Date(NOW - days * DAY_MS).toISOString(),
    ...fields,
  };
}

/** Mulberry32. Small, seeded, and good enough to count rolls with. */
function seeded(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Rolls `times` times and counts how often each chore came up. */
function tally(due: Chore[], random: Random, times: number): Map<number, number> {
  const roll = rollDice(random, NOW);
  const counts = new Map<number, number>();
  for (let i = 0; i < times; i++) {
    const id = roll(due, new Set())?.id ?? 0;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

describe("daysOverdue", () => {
  it("counts whole days since the chore fell due", () => {
    expect(daysOverdue(chore(1, 0), NOW)).toBe(0);
    expect(daysOverdue(chore(1, 2.5), NOW)).toBe(2);
    // Done yesterday, daily: due today, so not overdue yet.
    const doneYesterday = chore(1, 0, { lastDoneAt: new Date(NOW - DAY_MS).toISOString() });
    expect(daysOverdue(doneYesterday, NOW)).toBe(0);
  });

  it("never goes below 0", () => {
    expect(daysOverdue(chore(1, -3), NOW)).toBe(0);
  });
});

describe("diceWeight", () => {
  it("is 1 plus the days overdue", () => {
    expect(diceWeight(chore(1, 0), NOW)).toBe(1);
    expect(diceWeight(chore(1, 1), NOW)).toBe(2);
    expect(diceWeight(chore(1, 4), NOW)).toBe(5);
  });

  it("caps at 7", () => {
    expect(diceWeight(chore(1, 6), NOW)).toBe(7);
    expect(diceWeight(chore(1, 40), NOW)).toBe(7);
  });

  it("doubles for a minimum chore, cap included", () => {
    expect(diceWeight(chore(1, 0, { tags: [MINIMUM] }), NOW)).toBe(2);
    expect(diceWeight(chore(1, 40, { tags: [MINIMUM] }), NOW)).toBe(14);
  });
});

describe("rollDice", () => {
  // Weights 1, 3 and 4 (a minimum chore 1 day overdue), out of 8.
  const due = [chore(1, 0), chore(2, 2), chore(3, 1, { tags: [MINIMUM] })];

  it("lands where the random number falls among the weights", () => {
    const at = (n: number) => rollDice(() => n, NOW)(due, new Set())?.id;
    expect(at(0)).toBe(1);
    expect(at(0.124)).toBe(1);
    expect(at(0.125)).toBe(2);
    expect(at(0.49)).toBe(2);
    expect(at(0.5)).toBe(3);
    expect(at(0.999_999)).toBe(3);
  });

  it("lands on each chore in proportion to its weight", () => {
    const times = 8000;
    const counts = tally(due, seeded(89), times);
    expect([...counts.keys()].sort()).toEqual([1, 2, 3]);
    expect((counts.get(1) ?? 0) / times).toBeCloseTo(1 / 8, 1);
    expect((counts.get(2) ?? 0) / times).toBeCloseTo(3 / 8, 1);
    expect((counts.get(3) ?? 0) / times).toBeCloseTo(4 / 8, 1);
  });

  it("rolls the same chores for the same seed", () => {
    const roll = (seed: number) => {
      const random = seeded(seed);
      return Array.from({ length: 10 }, () => rollDice(random, NOW)(due, new Set())?.id);
    };
    expect(roll(7)).toEqual(roll(7));
  });

  it("never lands on a skipped chore", () => {
    const roll = rollDice(seeded(2), NOW);
    for (let i = 0; i < 500; i++) expect(roll(due, new Set([3]))?.id).not.toBe(3);
  });

  it("returns null with nothing left to roll for", () => {
    expect(rollDice(seeded(3), NOW)(due, new Set([1, 2, 3]))).toBeNull();
    expect(rollDice(seeded(3), NOW)([], new Set())).toBeNull();
  });
});

describe("the reroll limit", () => {
  it("allows one roll and one reroll, then the dice have spoken", () => {
    let rolls = 0;
    expect(diceButton(rolls)).toEqual({ label: "Roll the dice", canRoll: true });
    rolls = rollsAfter(rolls, "roll");
    expect(diceButton(rolls)).toEqual({ label: "Roll again", canRoll: true });
    rolls = rollsAfter(rolls, "roll");
    expect(diceButton(rolls)).toEqual({ label: "The dice have spoken", canRoll: false });
    expect(rollsAfter(rolls, "roll")).toBe(rolls);
  });

  it("resets for the next chore once one is done", () => {
    const spoken = rollsAfter(rollsAfter(0, "roll"), "roll");
    const fresh = rollsAfter(spoken, "done");
    expect(diceButton(fresh)).toEqual({ label: "Roll the dice", canRoll: true });
    expect(diceButton(rollsAfter(fresh, "roll")).canRoll).toBe(true);
  });
});
