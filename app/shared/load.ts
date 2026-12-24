// How long the chores take, and who carries how much in a week. No page shows the second
// one, and Cody never says it. Only the draft of a new plan reads it, to give out its tasks
// fairly.
//
// A chore's weekly time is its estimate times how often it comes up in a week.
// A chore with no estimate counts as GUESS_MINUTES, and the split says how many
// chores that covers. Tasks are done once, so they never count.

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
