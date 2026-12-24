import type { Me, Points, Summary } from "../../shared/types.ts";
import { api } from "../lib/api.ts";
import type { DayBrief } from "./touches.ts";

// The day at a glance, for an Ambient touch that wants it, such as Black
// Mesa's boot. Nothing loads until a theme asks, so themes that never call it
// cost no request. See "Shared hooks" in app/DESIGN.md.

export async function loadDayBrief(): Promise<DayBrief> {
  const [summary, me] = await Promise.all([api<Summary>("/summary"), api<Me>("/me")]);
  const points = me.showsPoints ? await api<Points>("/points") : null;
  return {
    name: summary.me.name,
    dueTonight: summary.dueForMe.length,
    minimum: summary.minimum,
    points: points && (points.balances.find((p) => p.userId === me.id)?.points ?? 0),
  };
}
