import { isDoneForNow, isLate } from "../../shared/tasks.ts";
import type { Chore } from "../../shared/types.ts";

export { isLate };

/**
 * The state classes a chore's row and page carry for the themes: `due`, `done`
 * or `later`, plus `late`. `later` is anything that is neither ready nor done: before
 * its first day, out of season, waiting for something else, or left over from a plan
 * that is over. It must not look ticked off.
 */
export function stateClass(chore: Chore, today: string): string {
  const state = chore.due ? "due" : isDoneForNow(chore) ? "done" : "later";
  return isLate(chore, today) ? `${state} late` : state;
}
