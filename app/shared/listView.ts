// The full list and its views: which chores show, in what order, and under which headings.
// The frontend draws them, and the server keeps the ones people save.

import { addDays } from "./calendarDates.ts";
import { needsCheck } from "./made.ts";
import { isLeftover } from "./plans.ts";
import { byGoesFirst } from "./tags.ts";
import { isDoneForNow, isFinished, isLate, isTask } from "./tasks.ts";
import type { Chore, Energy } from "./types.ts";

/** The longest name a saved view takes. */
export const VIEW_NAME_MAX = 40;

export const LIST_KINDS = ["all", "chores", "tasks"] as const;
export const LIST_SHOWS = ["all", "tonight", "week", "waiting", "sunday", "done"] as const;
export const LIST_MADE = ["all", "cody", "unchecked"] as const;
export const LIST_SORTS = ["due", "area", "who", "quickest", "name", "last", "points"] as const;
export const LIST_ENERGIES = ["all", "low", "medium", "high"] as const;

/** One way to look at the list. "mine" is whoever looks, so a shared view fits both people. */
export interface ListFilters {
  who: "everyone" | "mine" | "nobody" | number;
  area: "all" | "none" | number;
  tag: "all" | "none" | number;
  plan: "all" | "none" | number;
  kind: (typeof LIST_KINDS)[number];
  made: (typeof LIST_MADE)[number];
  show: (typeof LIST_SHOWS)[number];
  energy: "all" | Energy;
  sort: (typeof LIST_SORTS)[number];
}

export const EVERYTHING: ListFilters = {
  who: "everyone",
  area: "all",
  tag: "all",
  plan: "all",
  kind: "all",
  made: "all",
  show: "all",
  energy: "all",
  sort: "due",
};

/** A view somebody saved, for themselves or for everyone. */
export interface ListView {
  id: number;
  /** Who it is for. Null for everyone. */
  userId: number | null;
  name: string;
  /** Only what differs from everything, so a filter added later starts at its default. */
  filters: Partial<ListFilters>;
}

/** The filters that differ from `base`, and only those. */
export function changedFrom(base: ListFilters, now: ListFilters): Partial<ListFilters> {
  return Object.fromEntries(
    Object.entries(now).filter(([key, value]) => base[key as keyof ListFilters] !== value),
  );
}

/** What the list needs to know besides the chores. */
export interface ListWorld {
  /** YYYY-MM-DD in the family's timezone. */
  today: string;
  meId: number;
  areaName: (id: number | null) => string | undefined;
  /** Null for nobody. */
  personName: (id: number | null) => string | undefined;
  /** What Cody asks about on Sunday. */
  asking: ReadonlySet<number>;
  /** Whether somebody did it today and it isn't due again. */
  doneToday: (chore: Chore) => boolean;
}

const either = <T>(filter: T | "all" | "none", value: T | null): boolean =>
  filter === "all" || (filter === "none" ? value === null : value === filter);

/** A task with no day. Its `points.dueOn` is only the day it first showed. */
const isAnyDay = (chore: Chore): boolean =>
  isTask(chore) && chore.dueOn === null && chore.movedTo === null && chore.due;

/** Whether its day has passed. A flexible chore and a task with no day never count. */
export const isWaiting = (chore: Chore, today: string): boolean =>
  isLate(chore, today) && !isAnyDay(chore);

function shows(chore: Chore, show: ListFilters["show"], world: ListWorld): boolean {
  const { today, asking } = world;
  if (show === "done") return isDoneForNow(chore);
  // It stays for the rest of the day, so a tick by mistake is easy to take back.
  if (world.doneToday(chore)) return show === "all" || show === "tonight" || show === "week";
  // A finished task never comes back.
  if (isFinished(chore)) return false;
  if (show === "all") return true;
  if (show === "sunday") return asking.has(chore.id);
  if (show === "waiting") return isWaiting(chore, today);
  const { dueOn } = chore.points;
  const by = show === "tonight" ? today : addDays(today, 6);
  return dueOn !== null && dueOn <= by && !chore.waiting && !isLeftover(chore, today);
}

/** Every word has to be in the chore, its place, its person, its plan or its day. */
function finds(chore: Chore, words: readonly string[], world: ListWorld): boolean {
  if (words.length === 0) return true;
  const { dueOn } = chore.points;
  const text = [
    chore.title,
    world.areaName(chore.areaId),
    world.personName(chore.effectiveAssigneeId) ?? "nobody",
    chore.plan?.title,
    chore.firstStep,
    ...chore.tags.map((t) => t.name),
    dueOn === null || chore.closed || isLeftover(chore, world.today)
      ? ""
      : dueOn <= world.today
        ? "today tonight"
        : "",
    dueOn && dueOn <= addDays(world.today, 6) ? longDay(dueOn) : "",
  ]
    .join(" ")
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

const longDay = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

const LAST = "\uffff";

/**
 * By the day each one counts for, in the order of the headings. After today's come tasks
 * with no day, what a plan that is over left behind, and what is done. A flexible chore from
 * yesterday isn't late, so it counts for today.
 */
function byDay(a: Chore, b: Chore, { today, doneToday }: ListWorld): number {
  const day = (c: Chore) => {
    if (doneToday(c)) return `${today}~~~`;
    if (isLeftover(c, today)) return `${today}~~`;
    if (isAnyDay(c)) return `${today}~`;
    const { dueOn } = c.points;
    if (dueOn === null) return LAST;
    return dueOn < today && !isWaiting(c, today) ? today : dueOn;
  };
  return (
    (day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : 0) ||
    byGoesFirst(a, b) ||
    a.title.localeCompare(b.title) ||
    a.id - b.id
  );
}

const placeOf = (chore: Chore, { areaName }: ListWorld) =>
  chore.plan?.title ?? areaName(chore.areaId) ?? null;

/** The chores and tasks that fit, in order. `search` can be a few words. */
export function listed(
  chores: readonly Chore[],
  filters: ListFilters,
  search: string,
  world: ListWorld,
): Chore[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const { who } = filters;
  const shown = chores.filter((c) => {
    const has = c.effectiveAssigneeId;
    return (
      (who === "everyone" ||
        (who === "nobody" ? has === null : has === (who === "mine" ? world.meId : who))) &&
      either(filters.area, c.areaId) &&
      either(filters.plan, c.plan?.id ?? null) &&
      (filters.tag === "all" ||
        (filters.tag === "none"
          ? c.tags.length === 0
          : c.tags.some((t) => t.id === filters.tag))) &&
      (filters.kind === "all" || isTask(c) === (filters.kind === "tasks")) &&
      (filters.made === "all" || (filters.made === "cody" ? c.made !== null : needsCheck(c))) &&
      (filters.energy === "all" || c.energy === filters.energy) &&
      shows(c, filters.show, world) &&
      finds(c, words, world)
    );
  });
  const text = (value: string | null | undefined) => value ?? LAST;
  const byDate = (a: Chore, b: Chore) => byDay(a, b, world);
  // One that was never done counts as the longest ago.
  const byLastDone = (a: Chore, b: Chore) =>
    (a.lastDoneAt ?? "").localeCompare(b.lastDoneAt ?? "") || byDate(a, b);
  const order: Record<ListFilters["sort"], (a: Chore, b: Chore) => number> = {
    // What was just done comes first. Its next day says nothing about it.
    due: filters.show === "done" ? (a, b) => byLastDone(b, a) : byDate,
    name: (a, b) => a.title.localeCompare(b.title) || a.id - b.id,
    area: (a, b) => text(placeOf(a, world)).localeCompare(text(placeOf(b, world))) || byDate(a, b),
    who: (a, b) =>
      text(world.personName(a.effectiveAssigneeId)).localeCompare(
        text(world.personName(b.effectiveAssigneeId)),
      ) || byDate(a, b),
    quickest: (a, b) => (a.estimateMinutes ?? 999) - (b.estimateMinutes ?? 999) || byDate(a, b),
    last: byLastDone,
    points: (a, b) => b.points.now - a.points.now || byDate(a, b),
  };
  return shown.sort(order[filters.sort]);
}

/** The heading a row goes under, for the orders that have headings. Null for the others. */
export function headingOf(chore: Chore, filters: ListFilters, world: ListWorld): string | null {
  if (filters.show === "done") return null;
  if (filters.sort === "area") return placeOf(chore, world) ?? "No area";
  if (filters.sort === "who") return world.personName(chore.effectiveAssigneeId) ?? "Nobody yet";
  if (filters.sort !== "due") return null;
  const { today } = world;
  const { dueOn } = chore.points;
  if (world.doneToday(chore)) return "Done today";
  if (isLeftover(chore, today)) return "Left over from a plan";
  if (dueOn === null || isAnyDay(chore)) return "Any day";
  if (isWaiting(chore, today)) return "Waiting";
  if (dueOn <= today) return "Today";
  if (dueOn === addDays(today, 1)) return "Tomorrow";
  if (dueOn <= addDays(today, 6)) return longDay(dueOn);
  return dueOn <= addDays(today, 13) ? "Next week" : "Later";
}
