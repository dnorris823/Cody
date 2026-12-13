// A draft of a plan (issue 202): the limits, and the check for circles that the
// server and the sheet both make. Nothing here reads or writes the database.

/** The most tasks Cody drafts at once. */
export const MAX_DRAFT_TASKS = 25;
/** The most tasks one save can hold, so there is room for a person's own. */
export const MAX_NEW_PLAN_TASKS = 50;

/**
 * Whether making `task` wait for `first` would go round in a circle. `waits`
 * holds what each task waits for already. A task is named by its place in the
 * list, or by any other id.
 */
export function wouldCircle<Id>(
  waits: ReadonlyMap<Id, readonly Id[]>,
  task: Id,
  first: Id,
): boolean {
  const seen = new Set<Id>();
  const ahead = [first];
  while (ahead.length > 0) {
    const next = ahead.pop() as Id;
    if (next === task) return true;
    if (seen.has(next)) continue;
    seen.add(next);
    ahead.push(...(waits.get(next) ?? []));
  }
  return false;
}
