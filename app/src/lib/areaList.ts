// The Areas tab list: which areas show, and in what order.
//
// Like the chores list, the chosen view lives in localStorage on this device,
// so the tab opens the way the person left it.

import { useState } from "react";
import type { AreaWithHealth } from "../../shared/types.ts";

/** Whose areas: everyone's, mine, one person's by id, or nobody's. */
export type OwnerFilter = "everyone" | "mine" | "nobody" | number;
export type AreaSort = "name" | "attention" | "chores";

export interface AreaView {
  owner: OwnerFilter;
  sort: AreaSort;
}

export const DEFAULT_AREA_VIEW: AreaView = { owner: "everyone", sort: "name" };

export const AREA_SORT_LABEL: Record<AreaSort, string> = {
  name: "A to Z",
  attention: "Needs attention first",
  chores: "Most chores",
};

function matchesOwner(area: AreaWithHealth, owner: OwnerFilter, meId: number): boolean {
  if (owner === "everyone") return true;
  if (owner === "mine") return area.ownerId === meId;
  if (owner === "nobody") return area.ownerId === null;
  return area.ownerId === owner;
}

/** The areas to show for `view`, in its order. `choreCount` counts each area's chores. */
export function viewAreas(
  areas: readonly AreaWithHealth[],
  view: AreaView,
  meId: number,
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
  return areas.filter((a) => matchesOwner(a, view.owner, meId)).sort(order[view.sort]);
}

export const AREA_VIEW_KEY = "cody-area-view";

function isAreaView(value: unknown): value is AreaView {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  const owner =
    v.owner === "everyone" ||
    v.owner === "mine" ||
    v.owner === "nobody" ||
    typeof v.owner === "number";
  return owner && typeof v.sort === "string" && v.sort in AREA_SORT_LABEL;
}

/** The saved view, or the default if there is none or storage is blocked. */
export function readAreaView(): AreaView {
  try {
    const raw = localStorage.getItem(AREA_VIEW_KEY);
    const parsed: unknown = raw === null ? null : JSON.parse(raw);
    return isAreaView(parsed) ? parsed : DEFAULT_AREA_VIEW;
  } catch {
    return DEFAULT_AREA_VIEW;
  }
}

export function writeAreaView(view: AreaView): void {
  try {
    localStorage.setItem(AREA_VIEW_KEY, JSON.stringify(view));
  } catch {
    // Private browsing. The view lasts until the page reloads.
  }
}

/** The view for this device, saved on every change. */
export function useAreaView(): [AreaView, (patch: Partial<AreaView>) => void] {
  const [view, setView] = useState<AreaView>(readAreaView);
  function change(patch: Partial<AreaView>) {
    setView((current) => {
      const next = { ...current, ...patch };
      writeAreaView(next);
      return next;
    });
  }
  return [view, change];
}
