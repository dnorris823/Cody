// Pausing the house (docs/redesign/PLAN.md). While you're away the chores stand still, apart
// from the ones that carry on.

import { addDays } from "./calendarDates.ts";
import { isTask } from "./tasks.ts";
import { dayWord } from "./tonightWords.ts";
import type { Chore } from "./types.ts";

/** The longest a pause can be. */
export const PAUSE_DAYS_MAX = 120;

export interface HousePause {
  id: number;
  /** The first and the last day away, as YYYY-MM-DD. Both are inside. */
  startsOn: string;
  endsOn: string;
  /** Whose chores stand still. Null for everyone's. */
  whoId: number | null;
  /** The trip it is for, if somebody started it from a plan. */
  planId: number | null;
  /** The chores that stand still. Everything else carries on, also what is added later. */
  stopped: number[];
}

/** What somebody picks. The server works out what stands still. */
export interface PauseInput {
  startsOn: string;
  endsOn: string;
  onlyMe: boolean;
  carryOn: number[];
  planId: number | null;
}

/**
 * Whether a pause can stop it. A task with a day keeps its day, because the letter still has
 * to go out by Friday.
 */
export const canPause = (chore: Pick<Chore, "cadence" | "dueOn" | "lastDoneAt">): boolean =>
  !isTask(chore) || (chore.dueOn === null && chore.lastDoneAt === null);

/** What would come round while you're away, so somebody has to say whether it carries on. */
export function comesRound(
  chore: Pick<Chore, "cadence" | "dueOn" | "lastDoneAt" | "points">,
  endsOn: string,
): boolean {
  const { dueOn } = chore.points;
  return canPause(chore) && !isTask(chore) && dueOn !== null && dueOn <= endsOn;
}

/** What is wrong with the days, in words, or null. */
export function pauseProblem(startsOn: string, endsOn: string, today: string): string | null {
  if (endsOn < startsOn) return "The last day is before the first.";
  if (endsOn < today) return "Those days are over.";
  if (addDays(startsOn, PAUSE_DAYS_MAX) <= endsOn) {
    return `A pause lasts ${PAUSE_DAYS_MAX} days at most.`;
  }
  return null;
}

/** Whether it has begun. */
export const isPauseOn = (pause: HousePause, today: string): boolean => pause.startsOn <= today;

/** "The house stands still until Monday." or "from Friday to Monday" before it begins. */
export function pauseWords(
  pause: HousePause,
  today: string,
  nameOf: (id: number) => string,
): string {
  const until = dayWord(pause.endsOn, today);
  const when = isPauseOn(pause, today)
    ? `until ${until}`
    : pause.startsOn === pause.endsOn
      ? dayWord(pause.startsOn, today)
      : `from ${dayWord(pause.startsOn, today)} to ${until}`;
  const what = pause.whoId === null ? "The house stands" : `${nameOf(pause.whoId)}'s chores stand`;
  return `${what} still ${when}.`;
}
