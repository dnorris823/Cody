import { useEffect } from "react";
import type { Dinner, DinnerWeek } from "../../shared/meals.ts";
import { api } from "../lib/api.ts";
import { syncGroceries, useKnownGroceries } from "../lib/groceries.ts";
import { useLoad } from "../lib/useLoad.ts";

/** The other person plans dinners too. */
const REFRESH_MS = 60_000;

export interface Dinners {
  week: DinnerWeek | undefined;
  on: (day: string) => Dinner | null;
}

/** What is planned for the next evenings. */
export function useDinners(): Dinners {
  const { data } = useLoad(() => api<DinnerWeek>("/dinners"), { refreshMs: REFRESH_MS });
  return { week: data, on: (day) => data?.days.find((d) => d.day === day)?.dinner ?? null };
}

/** How many things are still to buy. */
export function useToBuy(): number {
  const { items } = useKnownGroceries();
  useEffect(() => void syncGroceries(), []);
  return items.filter((i) => i.state === "open").length;
}
