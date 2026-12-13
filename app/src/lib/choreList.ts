// The Chores page list: which chores show, and in what order.
//
// The chosen view is a convenience for one device, not family data, so it
// lives in localStorage. It survives a reload, so the page opens the way the
// person left it.

import { useState } from "react";
import { dueSince } from "../../shared/pickChore.ts";
import type { Chore } from "../../shared/types.ts";

/** Whose chores: everyone's, mine, one person's by id, or nobody's. */
export type WhoFilter = "everyone" | "mine" | "nobody" | number;
/** Which area: all of them, one by id, or chores with no area. */
export type AreaFilter = "all" | "none" | number;
export type ShowFilter = "all" | "due" | "done";
export type SortOrder = "due" | "name" | "area" | "quickest" | "points";

export interface ChoreView {
  who: WhoFilter;
  area: AreaFilter;
  show: ShowFilter;
  sort: SortOrder;
}

export const DEFAULT_VIEW: ChoreView = { who: "everyone", area: "all", show: "all", sort: "due" };

export const SHOW_LABEL: Record<ShowFilter, string> = {
  all: "All chores",
  due: "Due now",
  done: "Done for now",
};

export const SORT_LABEL: Record<SortOrder, string> = {
  due: "Due first",
  quickest: "Quickest first",
  points: "Most points",
  area: "By area",
  name: "A to Z",
};

/** Due chores first, then the one that fell due longest ago, then by name. */
function byDue(a: Chore, b: Chore): number {
  return (
    Number(b.due) - Number(a.due) ||
    (a.due ? dueSince(a) - dueSince(b) : 0) ||
    a.title.localeCompare(b.title) ||
    a.id - b.id
  );
}

function matchesWho(chore: Chore, who: WhoFilter, meId: number): boolean {
  if (who === "everyone") return true;
  if (who === "mine") return chore.effectiveAssigneeId === meId;
  if (who === "nobody") return chore.effectiveAssigneeId === null;
  return chore.effectiveAssigneeId === who;
}

function matchesArea(chore: Chore, area: AreaFilter): boolean {
  if (area === "all") return true;
  if (area === "none") return chore.areaId === null;
  return chore.areaId === area;
}

function matchesShow(chore: Chore, show: ShowFilter): boolean {
  if (show === "all") return true;
  // A chore outside its dates or season is neither due nor done for now.
  return show === "due" ? chore.due : !chore.due && !chore.closed;
}

/** The chores to show for `view`, in its order. */
export function viewChores(
  chores: readonly Chore[],
  view: ChoreView,
  meId: number,
  areaName: (id: number | null) => string | undefined,
): Chore[] {
  const shown = chores.filter(
    (c) => matchesWho(c, view.who, meId) && matchesArea(c, view.area) && matchesShow(c, view.show),
  );
  const order: Record<SortOrder, (a: Chore, b: Chore) => number> = {
    due: byDue,
    name: (a, b) => a.title.localeCompare(b.title) || a.id - b.id,
    // Chores with no area go last.
    area: (a, b) =>
      (areaName(a.areaId) ?? "￿").localeCompare(areaName(b.areaId) ?? "￿") || byDue(a, b),
    // Chores with no estimate go last.
    quickest: (a, b) =>
      (a.estimateMinutes ?? Number.POSITIVE_INFINITY) -
        (b.estimateMinutes ?? Number.POSITIVE_INFINITY) || byDue(a, b),
    points: (a, b) => b.points.now - a.points.now || byDue(a, b),
  };
  return shown.sort(order[view.sort]);
}

export const VIEW_KEY = "cody-chore-view";

function isView(value: unknown): value is ChoreView {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  const who =
    v.who === "everyone" || v.who === "mine" || v.who === "nobody" || typeof v.who === "number";
  const area = v.area === "all" || v.area === "none" || typeof v.area === "number";
  return (
    who &&
    area &&
    typeof v.show === "string" &&
    v.show in SHOW_LABEL &&
    typeof v.sort === "string" &&
    v.sort in SORT_LABEL
  );
}

/** The saved view, or the default if there is none or storage is blocked. */
export function readView(): ChoreView {
  try {
    const raw = localStorage.getItem(VIEW_KEY);
    const parsed: unknown = raw === null ? null : JSON.parse(raw);
    return isView(parsed) ? parsed : DEFAULT_VIEW;
  } catch {
    return DEFAULT_VIEW;
  }
}

export function writeView(view: ChoreView): void {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(view));
  } catch {
    // Private browsing. The view lasts until the page reloads.
  }
}

/** The view for this device, saved on every change. */
export function useChoreView(): [ChoreView, (patch: Partial<ChoreView>) => void] {
  const [view, setView] = useState<ChoreView>(readView);
  function change(patch: Partial<ChoreView>) {
    setView((current) => {
      const next = { ...current, ...patch };
      writeView(next);
      return next;
    });
  }
  return [view, change];
}
