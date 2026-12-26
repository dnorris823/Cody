import { isDoneForNow } from "../../shared/tasks.ts";
import type { Chore } from "../../shared/types.ts";

/**
 * What a chore's row and page add to their class: " done", or nothing. A chore that is
 * before its first day, out of season, waiting for something else, or left over from a
 * plan that is over is not done. It must not look ticked off.
 */
export const stateClass = (chore: Chore): string =>
  !chore.due && isDoneForNow(chore) ? " done" : "";
