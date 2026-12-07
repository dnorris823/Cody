// A chore's points for tests that build a Chore by hand.

import type { PointsInfo } from "../shared/types.ts";

/** A chore's points for a fixture: worth `now` to whoever is looking, and not paid. */
export function pointsWorth(now = 2): PointsInfo {
  return {
    lines: [{ kind: "effort", label: "Medium effort", amount: now }],
    now,
    tomorrow: now,
    cap: 15,
    paid: null,
    paysAgainOn: null,
    dueOn: null,
  };
}
