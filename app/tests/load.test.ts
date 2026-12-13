// How the chore work splits across the family (issue 176). Invented chores.

import { describe, expect, it } from "vitest";
import {
  GUESS_MINUTES,
  split,
  standingCarrier,
  timesPerWeek,
  tonight,
  weeklyLabel,
  weeklyMinutes,
  wholePercents,
} from "../shared/load.ts";
import type { Chore } from "../shared/types.ts";
import { MINIMUM } from "./tagFixture.ts";

let nextId = 1;
function chore(fields: Partial<Chore>): Chore {
  return {
    id: nextId++,
    title: "Water the ferns",
    areaId: null,
    assigneeId: null,
    effectiveAssigneeId: null,
    cadence: "weekly",
    everyDays: null,
    estimateMinutes: 10,
    due: false,
    tags: [],
    lastDoneAt: null,
    lastDoneBy: null,
    ...fields,
  } as Chore;
}

const areas = [
  { id: 1, ownerId: 1 },
  { id: 2, ownerId: 2 },
  { id: 3, ownerId: null },
];

describe("timesPerWeek", () => {
  it("counts each cadence", () => {
    expect(timesPerWeek({ cadence: "daily", everyDays: null })).toBe(7);
    expect(timesPerWeek({ cadence: "weekly", everyDays: null })).toBe(1);
    expect(timesPerWeek({ cadence: "every", everyDays: 14 })).toBe(0.5);
    expect(timesPerWeek({ cadence: "once", everyDays: null })).toBe(0);
  });
});

describe("weeklyMinutes", () => {
  it("multiplies the estimate by how often it comes up", () => {
    expect(weeklyMinutes({ cadence: "daily", everyDays: null, estimateMinutes: 5 })).toEqual({
      minutes: 35,
      guessed: false,
    });
  });

  it("guesses for a chore with no estimate", () => {
    expect(weeklyMinutes({ cadence: "weekly", everyDays: null, estimateMinutes: null })).toEqual({
      minutes: GUESS_MINUTES,
      guessed: true,
    });
  });

  it("counts an under-a-minute chore as half a minute", () => {
    expect(weeklyMinutes({ cadence: "daily", everyDays: null, estimateMinutes: 0 }).minutes).toBe(
      3.5,
    );
  });

  it("never guesses for a one-time chore", () => {
    expect(weeklyMinutes({ cadence: "once", everyDays: null, estimateMinutes: null })).toEqual({
      minutes: 0,
      guessed: false,
    });
  });
});

describe("standingCarrier", () => {
  it("prefers the pinned assignee over the area owner", () => {
    expect(standingCarrier({ assigneeId: 2, areaId: 1 }, areas)).toBe(2);
    expect(standingCarrier({ assigneeId: null, areaId: 1 }, areas)).toBe(1);
    expect(standingCarrier({ assigneeId: null, areaId: 3 }, areas)).toBeNull();
    expect(standingCarrier({ assigneeId: null, areaId: null }, areas)).toBeNull();
  });

  it("ignores a one-round handoff", () => {
    const covered = chore({ areaId: 1, effectiveAssigneeId: 2 });
    expect(standingCarrier(covered, areas)).toBe(1);
  });
});

describe("split", () => {
  it("shares the weekly minutes between people", () => {
    const result = split(
      [
        chore({ areaId: 1, cadence: "daily", estimateMinutes: 10 }),
        chore({ areaId: 2, cadence: "weekly", estimateMinutes: 30 }),
        chore({ areaId: 2, cadence: "once", estimateMinutes: 60 }),
      ],
      areas,
      [1, 2],
    );
    expect(result.totalMinutes).toBe(100);
    expect(result.shares).toEqual([
      { userId: 1, minutes: 70, share: 0.7, chores: 1 },
      { userId: 2, minutes: 30, share: 0.3, chores: 1 },
    ]);
    expect(result.guessed).toBe(0);
  });

  it("puts chores nobody carries under Nobody, after the people", () => {
    const result = split(
      [chore({ areaId: 3, estimateMinutes: 20 }), chore({ assigneeId: 9, estimateMinutes: 20 })],
      areas,
      [1, 2],
    );
    expect(result.shares.map((s) => s.userId)).toEqual([1, 2, null]);
    expect(result.shares[2]).toMatchObject({ minutes: 40, share: 1, chores: 2 });
  });

  it("leaves Nobody out when everything has a carrier", () => {
    const result = split([chore({ areaId: 1 })], areas, [1, 2]);
    expect(result.shares.map((s) => s.userId)).toEqual([1, 2]);
  });

  it("counts guessed chores and totals each area", () => {
    const result = split(
      [
        chore({ areaId: 2, estimateMinutes: null }),
        chore({ areaId: 2, cadence: "every", everyDays: 2, estimateMinutes: 4 }),
      ],
      areas,
      [1, 2],
    );
    expect(result.guessed).toBe(1);
    expect(result.areas.find((a) => a.areaId === 2)).toEqual({
      areaId: 2,
      minutes: GUESS_MINUTES + 14,
      chores: 2,
    });
    expect(result.areas.find((a) => a.areaId === 1)).toEqual({ areaId: 1, minutes: 0, chores: 0 });
  });

  it("gives every share 0 when there is no repeating work", () => {
    const result = split([chore({ cadence: "once" })], areas, [1, 2]);
    expect(result.totalMinutes).toBe(0);
    expect(result.shares.every((s) => s.share === 0)).toBe(true);
  });
});

describe("weeklyLabel", () => {
  it("reads in hours and minutes", () => {
    expect(weeklyLabel(0.2)).toBe("under a minute a week");
    expect(weeklyLabel(40)).toBe("40 min a week");
    expect(weeklyLabel(60)).toBe("1 h a week");
    expect(weeklyLabel(133)).toBe("2 h 15 min a week");
  });
});

describe("wholePercents", () => {
  it("adds up to 100", () => {
    expect(wholePercents([0.625, 0.375])).toEqual([63, 37]);
    expect(wholePercents([1 / 3, 1 / 3, 1 / 3])).toEqual([34, 33, 33]);
    expect(wholePercents([0, 0])).toEqual([0, 0]);
  });
});

describe("tonight", () => {
  const today = (iso: string) => iso.startsWith("2026-12-08");

  it("puts each due chore on its person's plate with the time", () => {
    const plates = tonight(
      [
        chore({ title: "Dishes", due: true, effectiveAssigneeId: 1, estimateMinutes: 15 }),
        chore({ title: "Bins", due: true, effectiveAssigneeId: 1, estimateMinutes: null }),
        chore({ title: "Laundry", due: false, effectiveAssigneeId: 2, estimateMinutes: 30 }),
      ],
      [1, 2],
      today,
    );
    expect(plates.map((p) => p.userId)).toEqual([1, 2]);
    expect(plates[0]).toMatchObject({ minutes: 15 + GUESS_MINUTES, guessed: 1 });
    expect(plates[0]?.due.map((c) => c.title)).toEqual(["Bins", "Dishes"]);
    expect(plates[1]).toMatchObject({ due: [], minutes: 0 });
  });

  it("puts minimum-evening chores first", () => {
    const [plate] = tonight(
      [
        chore({ title: "Alpha", due: true, effectiveAssigneeId: 1 }),
        chore({ title: "Zulu", due: true, effectiveAssigneeId: 1, tags: [MINIMUM] }),
      ],
      [1],
      today,
    );
    expect(plate?.due.map((c) => c.title)).toEqual(["Zulu", "Alpha"]);
  });

  it("puts a handed-off chore with whoever took it", () => {
    const plates = tonight(
      [chore({ due: true, assigneeId: 1, effectiveAssigneeId: 2 })],
      [1, 2],
      today,
    );
    expect(plates[0]?.due).toHaveLength(0);
    expect(plates[1]?.due).toHaveLength(1);
  });

  it("adds an Anyone plate only for due chores nobody carries", () => {
    expect(tonight([chore({ due: false })], [1], today)).toHaveLength(1);
    const plates = tonight([chore({ due: true, effectiveAssigneeId: null })], [1], today);
    expect(plates.map((p) => p.userId)).toEqual([1, null]);
  });

  it("counts what each person finished today", () => {
    const plates = tonight(
      [
        chore({ due: false, lastDoneBy: 2, lastDoneAt: "2026-12-08T18:00:00Z" }),
        chore({ due: false, lastDoneBy: 2, lastDoneAt: "2026-12-07T18:00:00Z" }),
      ],
      [1, 2],
      today,
    );
    expect(plates.map((p) => p.doneToday)).toEqual([0, 1]);
  });
});
