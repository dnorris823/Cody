import type { Cadence } from "../shared/types.ts";

/** The calendar date of `when` in `timezone`, as YYYY-MM-DD. */
export function localDate(when: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(when);
}

function daysBetween(fromYmd: string, toYmd: string): number {
  const ms = Date.parse(`${toYmd}T00:00:00Z`) - Date.parse(`${fromYmd}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/**
 * Whether a chore needs doing now.
 *
 * Days are counted in the family's timezone, so a daily chore done at 11 p.m.
 * is due again the next morning, not 24 hours later.
 */
export function isDue(
  cadence: Cadence,
  lastDoneAt: string | null,
  now: Date,
  timezone: string,
): boolean {
  if (lastDoneAt === null) return true;
  if (cadence === "once") return false;
  const days = daysBetween(localDate(new Date(lastDoneAt), timezone), localDate(now, timezone));
  return cadence === "daily" ? days >= 1 : days >= 7;
}
