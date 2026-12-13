// When a plan's task is due and shows, as a form holds it while someone types.
// The plan's own form, a task's page and the sheet for a draft share it.

import { SHOW_DAYS_DEFAULT } from "../../shared/plans.ts";
import type { ChorePlan } from "../../shared/types.ts";

export type Unit = "weeks-before" | "days-before" | "day" | "days-after" | "date";

export const UNIT_LABEL: Record<Unit, string> = {
  "weeks-before": "Weeks before",
  "days-before": "Days before",
  day: "On the day",
  "days-after": "Days after",
  date: "On a date",
};

/** When a plan's task is due and shows, as the form holds it while someone types. */
export interface TaskDays {
  unit: Unit;
  /** How many weeks or days. Ignored for `day` and `date`. */
  count: string;
  /** The exact date, for `date`. */
  date: string;
  showDays: string;
}

export const NEW_TASK: TaskDays = {
  unit: "weeks-before",
  count: "1",
  date: "",
  showDays: String(SHOW_DAYS_DEFAULT),
};

export function taskDaysOf(
  plan: Pick<ChorePlan, "dueOffset" | "showDays">,
  dueOn: string | null,
): TaskDays {
  const { dueOffset, showDays } = plan;
  const base = { ...NEW_TASK, date: dueOn ?? "", showDays: String(showDays) };
  if (dueOffset === null) return { ...base, unit: "date" };
  if (dueOffset === 0) return { ...base, unit: "day" };
  if (dueOffset > 0) return { ...base, unit: "days-after", count: String(dueOffset) };
  return dueOffset % 7 === 0
    ? { ...base, unit: "weeks-before", count: String(-dueOffset / 7) }
    : { ...base, unit: "days-before", count: String(-dueOffset) };
}

/** What the server takes: days from the event, or an exact date. */
export function taskDaysInput(days: TaskDays) {
  const showDays = Number(days.showDays);
  if (days.unit === "date") return { dueOffset: null, dueOn: days.date, showDays };
  const n = Number(days.count);
  const dueOffset = {
    "weeks-before": -7 * n,
    "days-before": -n,
    day: 0,
    "days-after": n,
  }[days.unit];
  // `-7 * 0` is -0, which JSON writes as 0.
  return { dueOffset, showDays };
}
