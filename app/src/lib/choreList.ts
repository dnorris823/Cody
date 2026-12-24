// The Chores page list: which chores show, and in what order.
//
// The chosen view is a convenience for one device, not family data, so it
// lives in localStorage. It survives a reload, so the page opens the way the
// person left it.

import { useState } from "react";
import { needsCheck } from "../../shared/made.ts";
import { dueSince } from "../../shared/pickChore.ts";
import { showsIn } from "../../shared/plans.ts";
import { byGoesFirst } from "../../shared/tags.ts";
import { isDoneForNow, isFinished, isTask } from "../../shared/tasks.ts";
import type { Chore } from "../../shared/types.ts";

/** Whose chores: everyone's, mine, one person's by id, or nobody's. */
export type WhoFilter = "everyone" | "mine" | "nobody" | number;
/** Which area: all of them, one by id, or chores with no area. */
export type AreaFilter = "all" | "none" | number;
/** Which tag: any, one by id, or chores with no tag. */
export type TagFilter = "all" | "none" | number;
/**
 * Which plan: one by id, every task there is, or the usual list, which leaves a
 * plan's tasks to the plan. `PLAN_TASKS_SHOW` says whether it does.
 */
export type PlanFilter = "usual" | "all" | number;
/** Chores, which repeat, tasks, which are done once, or both. */
export type KindFilter = "all" | "chores" | "tasks";
/** Anyone, what Cody made, or only what nobody has checked yet. */
export type MadeFilter = "all" | "cody" | "unchecked";
export type ShowFilter = "all" | "due" | "done";
export type SortOrder = "due" | "name" | "area" | "quickest" | "points";

export interface ChoreView {
  kind: KindFilter;
  who: WhoFilter;
  area: AreaFilter;
  tag: TagFilter;
  plan: PlanFilter;
  made: MadeFilter;
  show: ShowFilter;
  sort: SortOrder;
}

export const DEFAULT_VIEW: ChoreView = {
  kind: "all",
  who: "everyone",
  area: "all",
  tag: "all",
  plan: "usual",
  made: "all",
  show: "all",
  sort: "due",
};

export const KIND_LABEL: Record<KindFilter, string> = {
  all: "All",
  chores: "Chores",
  tasks: "Tasks",
};

export const MADE_LABEL: Record<MadeFilter, string> = {
  all: "Anyone",
  cody: "Cody",
  unchecked: "Cody, not checked yet",
};

export const SHOW_LABEL: Record<ShowFilter, string> = {
  all: "All",
  due: "Due now",
  done: "Done for now",
};

/** The order this person can pick. "Most points" is only for someone who sees points. */
export function sortsFor(showPoints: boolean): SortOrder[] {
  return (Object.keys(SORT_LABEL) as SortOrder[]).filter((s) => showPoints || s !== "points");
}

export const SORT_LABEL: Record<SortOrder, string> = {
  due: "Due first",
  quickest: "Quickest first",
  points: "Most points",
  area: "By area",
  name: "A to Z",
};

/**
 * Due chores first. Among those, the ones with a "goes first" tag, then the one
 * that fell due longest ago, then by name.
 */
function byDue(a: Chore, b: Chore): number {
  return (
    Number(b.due) - Number(a.due) ||
    (a.due ? byGoesFirst(a, b) || dueSince(a) - dueSince(b) : 0) ||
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

function matchesTag(chore: Chore, tag: TagFilter): boolean {
  if (tag === "all") return true;
  if (tag === "none") return chore.tags.length === 0;
  return chore.tags.some((t) => t.id === tag);
}

function matchesPlan(chore: Chore, plan: PlanFilter): boolean {
  if (plan === "all") return true;
  if (plan === "usual") return showsIn("choresList", chore);
  return chore.plan?.id === plan;
}

function matchesKind(chore: Chore, kind: KindFilter): boolean {
  return kind === "all" || isTask(chore) === (kind === "tasks");
}

function matchesMade(chore: Chore, made: MadeFilter): boolean {
  if (made === "all") return true;
  return made === "cody" ? chore.made !== null : needsCheck(chore);
}

function matchesShow(chore: Chore, show: ShowFilter): boolean {
  // A finished task never comes back, so only "Done for now" lists it.
  if (show === "all") return !isFinished(chore);
  return show === "due" ? chore.due : isDoneForNow(chore);
}

/** The chores to show for `view`, in its order. */
export function viewChores(
  chores: readonly Chore[],
  view: ChoreView,
  meId: number,
  areaName: (id: number | null) => string | undefined,
): Chore[] {
  const shown = chores.filter(
    (c) =>
      matchesKind(c, view.kind) &&
      matchesWho(c, view.who, meId) &&
      matchesArea(c, view.area) &&
      matchesTag(c, view.tag) &&
      matchesPlan(c, view.plan) &&
      matchesMade(c, view.made) &&
      matchesShow(c, view.show),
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
  const tag = v.tag === "all" || v.tag === "none" || typeof v.tag === "number";
  const plan = v.plan === "usual" || v.plan === "all" || typeof v.plan === "number";
  return (
    typeof v.kind === "string" &&
    v.kind in KIND_LABEL &&
    who &&
    area &&
    tag &&
    plan &&
    typeof v.made === "string" &&
    v.made in MADE_LABEL &&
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
    const saved: unknown = raw === null ? null : JSON.parse(raw);
    // A view saved before a filter was added lacks it. It keeps its other choices.
    const view = typeof saved === "object" ? { ...DEFAULT_VIEW, ...saved } : null;
    return isView(view) ? view : DEFAULT_VIEW;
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

/**
 * The view for this device, saved on every change. A saved "Most points" sort
 * counts as "Due first" for a person who has points off now.
 */
export function useChoreView(
  showPoints: boolean,
): [ChoreView, (patch: Partial<ChoreView>) => void] {
  const [view, setView] = useState<ChoreView>(readView);
  function change(patch: Partial<ChoreView>) {
    setView((current) => {
      const next = { ...current, ...patch };
      writeView(next);
      return next;
    });
  }
  const usable = sortsFor(showPoints).includes(view.sort);
  return [usable ? view : { ...view, sort: DEFAULT_VIEW.sort }, change];
}
