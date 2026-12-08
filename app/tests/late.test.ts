// The `late` row class: a chore that has waited since before today.
// Invented values only.

import { describe, expect, it } from "vitest";
import type { PointsInfo } from "../shared/types.ts";
import { isLate } from "../src/lib/late.ts";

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
