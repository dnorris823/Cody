// How a model writes a chore, and how Cody reads it. The Sunday reset and Tell Cody
// share this, so a schedule means the same thing in both.

import { z } from "zod";
import { isYmd } from "../../shared/calendarDates.ts";
import { ALWAYS, type ChoreDates, datesFor, isMonthDay } from "../../shared/choreDates.ts";
import type { ResetFields } from "../../shared/reset.ts";
import { EVERY_DAYS_MAX, EVERY_DAYS_MIN, WEEKDAYS } from "../../shared/types.ts";

/** A list where one bad entry drops out and the rest stay. */
export const listOf = <T extends z.ZodType>(item: T, most = 100) =>
  z
    .array(z.unknown())
    .nullish()
    .transform((all) =>
      (all ?? []).slice(0, most).flatMap((one) => {
        const parsed = item.safeParse(one);
        return parsed.success ? [parsed.data as z.infer<T>] : [];
      }),
    );

/** The JSON object in the model's answer, even if it wrapped it in a code fence. */
export function parseJson<T extends z.ZodType>(text: string, shape: T): z.infer<T> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = shape.safeParse(JSON.parse(text.slice(start, end + 1)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** A new chore or task, as the model writes one. */
export const choreAnswer = z.object({
  title: z.string().trim().min(1).max(200),
  area_id: z.number().int().nullable().optional(),
  new_area: z.string().trim().min(1).max(200).nullable().optional(),
  assignee_id: z.number().int().nullable().optional(),
  cadence: z.enum(["daily", "weekly", "every", "once"]).catch("once"),
  every_days: z.number().int().nullable().optional().catch(null),
  weekday: z
    .enum(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"])
    .nullable()
    .optional()
    .catch(null),
  flexible: z.boolean().optional().catch(false),
  starts_on: z.string().nullable().optional().catch(null),
  ends_on: z.string().nullable().optional().catch(null),
  season_from: z.string().nullable().optional().catch(null),
  season_to: z.string().nullable().optional().catch(null),
  due_on: z.string().nullable().optional().catch(null),
  note: z.string().trim().max(300).nullable().optional().catch(null),
  duplicate_of: z.number().int().nullable().optional(),
});
type ChoreAnswer = z.infer<typeof choreAnswer>;

/**
 * The dates a proposal can save, and a note when the model's dates don't work,
 * such as a day that doesn't exist or an end before the start. The chore then
 * always runs, or the task has no dates, and the person can set them before
 * saving.
 */
function runDates(p: ChoreAnswer): { dates: ChoreDates; note: string | null } {
  const startsOn = p.starts_on || null;
  if (p.cadence === "once") return taskDates(startsOn, p.due_on || null);
  const endsOn = p.ends_on || null;
  const from = p.season_from || null;
  const to = p.season_to || null;
  const exact = startsOn !== null || endsOn !== null;
  if (!(exact || from || to)) return { dates: ALWAYS, note: null };
  if (!exact && from && to && isMonthDay(from) && isMonthDay(to)) {
    return { dates: { ...ALWAYS, seasonFrom: from, seasonTo: to }, note: null };
  }
  const real = [startsOn, endsOn].every((d) => d === null || isYmd(d));
  const ordered = startsOn === null || endsOn === null || startsOn <= endsOn;
  if (exact && !from && !to && real && ordered) {
    return { dates: { ...ALWAYS, startsOn, endsOn }, note: null };
  }
  return { dates: ALWAYS, note: "Cody couldn't work out when it runs, so it picked Always." };
}

/** The same for a task's "Show from" and "Due by". Each bad one drops out on its own. */
function taskDates(
  startsOn: string | null,
  dueOn: string | null,
): { dates: ChoreDates; note: string | null } {
  const due = dueOn !== null && isYmd(dueOn) ? dueOn : null;
  const from =
    startsOn !== null && isYmd(startsOn) && (due === null || startsOn <= due) ? startsOn : null;
  const note =
    due !== dueOn
      ? "Cody couldn't work out when it's due, so it has no due day."
      : from !== startsOn
        ? "Cody couldn't work out when to show it, so it shows right away."
        : null;
  return { dates: datesFor("once", { startsOn: from, dueOn: due }), note };
}

/**
 * The schedule fields a proposal can save. An every-N-days chore without a
 * usable N becomes weekly, and says so. A weekday only goes with weekly.
 */
export function schedule(
  p: ChoreAnswer,
): Pick<ResetFields, "cadence" | "everyDays" | "weekday" | "flexible"> &
  ChoreDates & { note: string | null } {
  const { dates, note: dateNote } = runDates(p);
  const note = [p.note, dateNote].filter(Boolean).join(" ") || null;
  const flexible = p.cadence !== "once" && p.flexible === true;
  if (p.cadence === "every") {
    const n = p.every_days;
    if (typeof n === "number" && n >= EVERY_DAYS_MIN && n <= EVERY_DAYS_MAX) {
      return { cadence: "every", everyDays: n, weekday: null, ...dates, flexible, note };
    }
    return {
      cadence: "weekly",
      everyDays: null,
      weekday: null,
      ...dates,
      flexible,
      note: note ?? "Cody couldn't tell how many days apart, so it picked weekly.",
    };
  }
  const weekday =
    p.cadence === "weekly" && p.weekday
      ? (WEEKDAYS.find((d) => d.name.toLowerCase() === p.weekday)?.value ?? null)
      : null;
  return { cadence: p.cadence, everyDays: null, weekday, ...dates, flexible, note };
}
