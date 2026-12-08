import type { Chore } from "../../shared/types.ts";

/**
 * A chore that has waited since before today: due, not flexible, and it fell
 * due on an earlier day. A flexible chore is fine a little late, so it is
 * never late. Rows carry this as the class `late` for themes to use; the app
 * itself shows nothing for it. `today` is YYYY-MM-DD in the family's timezone.
 */
export function isLate(chore: Pick<Chore, "due" | "flexible" | "points">, today: string): boolean {
  const dueOn = chore.points.dueOn;
  return chore.due && !chore.flexible && dueOn !== null && dueOn < today;
}
