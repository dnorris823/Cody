import type { Chore, Tonight } from "../../shared/types.ts";
import type { Change } from "./useDo.ts";
import type { DropPlace } from "./useDrag.ts";
import { dayWord } from "./words.ts";

/**
 * What letting a chore go somewhere does. On a day, this round moves there. On your own
 * evening it goes on tonight's list, and on somebody else's it asks them. Null when that
 * changes nothing.
 */
export function dropOf(
  chore: Pick<Chore, "id" | "title" | "effectiveAssigneeId"> & {
    points: Pick<Chore["points"], "dueOn">;
  },
  place: DropPlace,
  meId: number,
  { evening, nameOf }: { evening: Pick<Tonight, "date" | "list">; nameOf: (id: number) => string },
): Change | null {
  const { id, effectiveAssigneeId: who } = chore;
  const title = `"${chore.title}"`;
  const today = evening.date;
  const toDay = (day: string): Change => ({
    method: "PUT",
    path: `/chores/${id}/day`,
    body: { day },
    text: `${title} is on ${day === today ? "tonight" : dayWord(day, today)}.`,
  });
  if (place.kind === "day") return place.date === chore.points.dueOn ? null : toDay(place.date);
  if (place.userId === meId) {
    if (evening.list.some((t) => t.choreId === id)) return null;
    if (who !== null && who !== meId) {
      return {
        method: "POST",
        path: `/tonight/chores/${id}/instead`,
        text: `${title} is yours. ${nameOf(who)} knows.`,
      };
    }
    return {
      method: "PUT",
      path: `/tonight/chores/${id}`,
      text: `${title} is on tonight's list.`,
    };
  }
  if (who === place.userId) return chore.points.dueOn === today ? null : toDay(today);
  if (who !== meId) return null;
  return {
    method: "POST",
    path: `/chores/${id}/handoff`,
    body: { toId: place.userId },
    text: `${nameOf(place.userId)} gets asked about ${title}.`,
  };
}
