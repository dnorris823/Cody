// The `late` row class: a chore that has waited since before today.
// Invented values only.

import { describe, expect, it } from "vitest";
import { ALWAYS } from "../shared/choreDates.ts";
import type { Chore, PointsInfo } from "../shared/types.ts";
import { isLate, stateClass } from "../src/lib/late.ts";

const today = "2026-03-05";

const points = (dueOn: string | null): PointsInfo => ({
  lines: [],
  now: 0,
  tomorrow: 0,
  cap: 15,
  paid: null,
  paysAgainOn: null,
  dueOn,
});

describe("a late chore", () => {
  it("is due and fell due before today", () => {
    expect(isLate({ due: true, flexible: false, points: points("2026-03-04") }, today)).toBe(true);
  });

  it("is not late on the day it falls due", () => {
    expect(isLate({ due: true, flexible: false, points: points(today) }, today)).toBe(false);
  });

  it("is never late once done", () => {
    expect(isLate({ due: false, flexible: false, points: points("2026-03-01") }, today)).toBe(
      false,
    );
  });

  it("is never late when it is flexible", () => {
    expect(isLate({ due: true, flexible: true, points: points("2026-03-01") }, today)).toBe(false);
  });

  it("is not late without a due day", () => {
    expect(isLate({ due: true, flexible: false, points: points(null) }, today)).toBe(false);
  });
});

describe("the state a row shows", () => {
  const state = (fields: Partial<Chore>) =>
    stateClass(
      {
        ...ALWAYS,
        cadence: "weekly",
        due: false,
        closed: null,
        waiting: false,
        flexible: false,
        lastDoneAt: "2026-03-03T20:00:00.000Z",
        points: points("2026-03-10"),
        ...fields,
      } as Chore,
      today,
    );

  it("is done once someone did it, until it comes round again", () => {
    expect(state({})).toBe("done");
    expect(state({ cadence: "once" })).toBe("done");
    expect(state({ due: true, points: points("2026-03-04") })).toBe("due late");
  });

  it("never looks ticked off out of season, after its last day or while it waits", () => {
    expect(state({ closed: { opensOn: "2026-04-01" } })).toBe("later");
    expect(state({ closed: { opensOn: null } })).toBe("later");
    expect(state({ waiting: true })).toBe("later");
  });

  it("never looks ticked off when nobody ever did it", () => {
    expect(state({ lastDoneAt: null })).toBe("later");
    expect(state({ lastDoneAt: null, cadence: "once" })).toBe("later");
  });
});
