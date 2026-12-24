// Why a chore is on tonight's list, in words. The first page shows them, and Cody's chat,
// the briefs and the evening nudge use the same ones.

import { addDays } from "./calendarDates.ts";
import type { TonightWhy } from "./tonight.ts";

const format = (ymd: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });

/** "today", "tomorrow", "Monday" within six days either way, else "Apr 5". */
export function dayWord(ymd: string, today: string): string {
  if (ymd === today) return "today";
  if (ymd === addDays(today, 1)) return "tomorrow";
  const near = ymd > addDays(today, -7) && ymd < addDays(today, 7);
  return near ? format(ymd, { weekday: "long" }) : format(ymd, { month: "short", day: "numeric" });
}

/** "30 min", "1 h", "1 h 30 min". */
export function lasts(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

type NameOf = (id: number | null) => string;

/** Why a chore is on the list, as a line of its own. */
export function whyWords(why: TonightWhy, today: string, nameOf: NameOf): string {
  switch (why.kind) {
    case "minimum":
      return "On your minimum list";
    case "first":
      return `Tagged "${why.tag}", which goes first`;
    case "date":
      return why.dueOn < today ? `Was due ${dayWord(why.dueOn, today)}` : "Due today";
    case "holds":
      return `"${why.title}" waits on it`;
    case "since":
      return `Waiting since ${dayWord(why.dueOn, today)}`;
    case "today":
      return "Its day is today";
    case "added":
      return "You added it";
    case "took":
      return `For ${nameOf(why.fromId)}`;
  }
}
