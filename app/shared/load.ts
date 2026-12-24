// How the chore work splits across the family (issue 176). The Family page
// shows it, and Cody's agent can read the same numbers later.
//
// A chore's weekly time is its estimate times how often it comes up in a week.
// A chore with no estimate counts as GUESS_MINUTES, and the split says how many
// chores that covers. Tasks are done once, so they never count.

import { byGoesFirst } from "./tags.ts";
import { isUnowned } from "./tasks.ts";
import type { Area, Chore } from "./types.ts";

/** What a chore with no estimate counts as, in minutes. */
export const GUESS_MINUTES = 10;

/** What doing it once counts as, in whole minutes. */
export const minutesFor = (chore: Pick<Chore, "estimateMinutes">): number =>
  chore.estimateMinutes ?? GUESS_MINUTES;

/** How many times a chore comes up in a week. 0 for a task. */
export function timesPerWeek(chore: Pick<Chore, "cadence" | "everyDays">): number {
  switch (chore.cadence) {
    case "daily":
      return 7;
    case "weekly":
      return 1;
    case "every":
      return chore.everyDays ? 7 / chore.everyDays : 0;
    case "once":
      return 0;
  }
}

/**
 * Who carries a chore from week to week: its pinned assignee, else its area's
 * owner. A one-round handoff doesn't change this, so the split stays steady. A chore that
 * takes turns is with whoever is next, and one for whoever gets to it is with nobody.
 */
export function standingCarrier(
  chore: Pick<Chore, "assigneeId" | "areaId"> & Partial<Pick<Chore, "whoDoes" | "turnOrder">>,
  areas: readonly Pick<Area, "id" | "ownerId">[],
): number | null {
  if (chore.whoDoes === "either") return null;
  if (chore.whoDoes === "turns") return chore.turnOrder?.[0] ?? null;
  if (chore.assigneeId !== null) return chore.assigneeId;
  return areas.find((a) => a.id === chore.areaId)?.ownerId ?? null;
}

/** One chore's weekly minutes, and whether they rest on the guess. */
export function weeklyMinutes(chore: Pick<Chore, "cadence" | "everyDays" | "estimateMinutes">): {
  minutes: number;
  guessed: boolean;
} {
  const times = timesPerWeek(chore);
  // An estimate of 0 means under a minute. Count it as half of one.
  const each =
    chore.estimateMinutes === null ? GUESS_MINUTES : Math.max(chore.estimateMinutes, 0.5);
  return { minutes: times * each, guessed: times > 0 && chore.estimateMinutes === null };
}

export interface Share {
  /** A person's id, or null for chores nobody carries. */
  userId: number | null;
  minutes: number;
  /** From 0 to 1. The shares add up to 1 when there is any work at all. */
  share: number;
  chores: number;
}

export interface AreaLoad {
  areaId: number;
  minutes: number;
  /** Repeating chores in the area. */
  chores: number;
}

export interface Split {
  /** One per person in `userIds` order, then "Nobody" if any chore has no carrier. */
  shares: Share[];
  areas: AreaLoad[];
  totalMinutes: number;
  /** Repeating chores counted at GUESS_MINUTES because nobody knows how long they take. */
  guessed: number;
}

/** The weekly split of repeating chores across `userIds`. */
export function split(
  chores: readonly Chore[],
  areas: readonly Pick<Area, "id" | "ownerId">[],
  userIds: readonly number[],
): Split {
  const byUser = new Map<number | null, { minutes: number; chores: number }>(
    userIds.map((id) => [id, { minutes: 0, chores: 0 }]),
  );
  const byArea = new Map<number, AreaLoad>(
    areas.map((a) => [a.id, { areaId: a.id, minutes: 0, chores: 0 }]),
  );
  let total = 0;
  let guessed = 0;
  for (const chore of chores) {
    const week = weeklyMinutes(chore);
    // A chore outside its dates or season takes no time this week.
    if (chore.closed || timesPerWeek(chore) === 0) continue;
    total += week.minutes;
    if (week.guessed) guessed++;
    // Someone who left the family still shows under Nobody.
    const carrier = standingCarrier(chore, areas);
    const key = carrier !== null && byUser.has(carrier) ? carrier : null;
    const bucket = byUser.get(key) ?? { minutes: 0, chores: 0 };
    bucket.minutes += week.minutes;
    bucket.chores++;
    byUser.set(key, bucket);
    const area = chore.areaId === null ? undefined : byArea.get(chore.areaId);
    if (area) {
      area.minutes += week.minutes;
      area.chores++;
    }
  }
  const shares = [...byUser].map(([userId, b]) => ({
    userId,
    minutes: b.minutes,
    share: total > 0 ? b.minutes / total : 0,
    chores: b.chores,
  }));
  return { shares, areas: [...byArea.values()], totalMinutes: total, guessed };
}

/** "2 h 15 min a week", "40 min a week". Rounded to 5 minutes above an hour. */
export function weeklyLabel(minutes: number): string {
  const rounded = minutes >= 60 ? Math.round(minutes / 5) * 5 : Math.round(minutes);
  if (rounded < 1) return "under a minute a week";
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (hours === 0) return `${rest} min a week`;
  return rest === 0 ? `${hours} h a week` : `${hours} h ${rest} min a week`;
}

/**
 * Whole percentages that add up to 100, by largest remainder, so a split of
 * 62.5 and 37.5 reads 63 and 37 rather than 63 and 38. All zeros stay zeros.
 */
export function wholePercents(shares: readonly number[]): number[] {
  const raw = shares.map((s) => s * 100);
  const floors = raw.map(Math.floor);
  const total = raw.reduce((a, b) => a + b, 0);
  let left = Math.round(total) - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, rest: r - Math.floor(r) })).sort((a, b) => b.rest - a.rest);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i] = (floors[i] as number) + 1;
    left--;
  }
  return floors;
}

export interface Plate {
  /** A person's id, or null for due chores nobody carries. */
  userId: number | null;
  /** Their due chores, those with a "goes first" tag on top, then by title. */
  due: Chore[];
  /** The estimated time of the due chores, with GUESS_MINUTES for any without one. */
  minutes: number;
  /** Due chores counted at GUESS_MINUTES. */
  guessed: number;
  /** Chores this person finished today. Always 0 for the "Anyone" plate. */
  doneToday: number;
}

/**
 * What is on each person's plate tonight (issue 178), from chores only. A
 * handed-off chore sits with whoever took it, through effectiveAssigneeId.
 * A task nobody owns sits on no plate. The page lists those on their own.
 * `isToday` says whether an instant falls on today in the family's day.
 */
export function tonight(
  chores: readonly Chore[],
  userIds: readonly number[],
  isToday: (iso: string) => boolean,
): Plate[] {
  const plate = (userId: number | null): Plate => ({
    userId,
    due: [],
    minutes: 0,
    guessed: 0,
    doneToday: 0,
  });
  const plates = new Map<number | null, Plate>(userIds.map((id) => [id, plate(id)]));
  for (const chore of chores) {
    if (chore.lastDoneAt !== null && chore.lastDoneBy !== null && isToday(chore.lastDoneAt)) {
      const by = plates.get(chore.lastDoneBy);
      if (by) by.doneToday++;
    }
    if (!chore.due || isUnowned(chore)) continue;
    const owner = chore.effectiveAssigneeId;
    const key = owner !== null && plates.has(owner) ? owner : null;
    const p = plates.get(key) ?? plate(null);
    p.due.push(chore);
    p.minutes += chore.estimateMinutes ?? GUESS_MINUTES;
    if (chore.estimateMinutes === null) p.guessed++;
    plates.set(key, p);
  }
  for (const p of plates.values()) {
    p.due.sort((a, b) => byGoesFirst(a, b) || a.title.localeCompare(b.title));
  }
  return [...plates.values()];
}
