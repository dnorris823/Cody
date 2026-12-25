// The order of the areas on the Areas page. It lives in localStorage on this device,
// so the page opens the way the person left it.

import { useState } from "react";
import type { AreaWithHealth } from "../../shared/types.ts";

export type AreaSort = "name" | "attention" | "chores";

export const AREA_SORT_LABEL: Record<AreaSort, string> = {
  name: "A to Z",
  attention: "Needs attention first",
  chores: "Most chores",
};

/** The areas in this order. `choreCount` counts each area's chores. */
export function sortAreas(
  areas: readonly AreaWithHealth[],
  sort: AreaSort,
  choreCount: (areaId: number) => number,
): AreaWithHealth[] {
  const byName = (a: AreaWithHealth, b: AreaWithHealth) =>
    a.name.localeCompare(b.name) || a.id - b.id;
  const order: Record<AreaSort, (a: AreaWithHealth, b: AreaWithHealth) => number> = {
    name: byName,
    // The least fresh first. An area with no repeating chores has no meter, so it goes last.
    attention: (a, b) => (a.health ?? 2) - (b.health ?? 2) || byName(a, b),
    chores: (a, b) => choreCount(b.id) - choreCount(a.id) || byName(a, b),
  };
  return [...areas].sort(order[sort]);
}

export const AREA_VIEW_KEY = "cody-area-view";

/** The saved order, or A to Z if there is none or storage is blocked. */
export function readAreaSort(): AreaSort {
  try {
    const raw = localStorage.getItem(AREA_VIEW_KEY);
    const { sort } = JSON.parse(raw ?? "{}") as { sort?: unknown };
    return typeof sort === "string" && sort in AREA_SORT_LABEL ? (sort as AreaSort) : "name";
  } catch {
    return "name";
  }
}

export function writeAreaSort(sort: AreaSort): void {
  try {
    localStorage.setItem(AREA_VIEW_KEY, JSON.stringify({ sort }));
  } catch {
    // Private browsing. The order lasts until the page reloads.
  }
}

/** The order on this device, saved on every change. */
export function useAreaSort(): [AreaSort, (sort: AreaSort) => void] {
  const [sort, setSort] = useState<AreaSort>(readAreaSort);
  return [
    sort,
    (next) => {
      setSort(next);
      writeAreaSort(next);
    },
  ];
}
