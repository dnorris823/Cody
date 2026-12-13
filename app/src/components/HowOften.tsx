// How often a chore repeats, as one picker: daily, weekly, a set day each
// week, once, or every N days. Weekly and the weekdays sit between every 6
// and every 8 days, so the list reads in order. Every 7 days is left out
// because Weekly already covers it, unless Cody made a chore that uses it.
// Every 30 days reads as Monthly.

import {
  type Cadence,
  type Chore,
  EVERY_DAYS_MAX,
  EVERY_DAYS_MIN,
  type Freshness,
  WEEKDAYS,
  weekdayName,
} from "../../shared/types.ts";

export interface HowOftenValue {
  cadence: Cadence;
  everyDays: number | null;
  /** The day a weekly chore falls on, 0 for Sunday. Null for any day. */
  weekday: number | null;
}

/** The days in a month, as the picker and labels count one. */
const MONTH_DAYS = 30;

const EVERY: number[] = [];
for (let n = EVERY_DAYS_MIN; n <= EVERY_DAYS_MAX; n++) EVERY.push(n);

/** "Daily", "Every 3 days", "Weekly", "Every Tuesday", "Monthly", "Once". */
export function howOftenLabel(chore: HowOftenValue): string {
  switch (chore.cadence) {
    case "daily":
      return "Daily";
    case "weekly":
      return chore.weekday === null ? "Weekly" : `Every ${weekdayName(chore.weekday)}`;
    case "every":
      return chore.everyDays === MONTH_DAYS ? "Monthly" : `Every ${chore.everyDays} days`;
    case "once":
      return "Once";
  }
}

export const FRESHNESS_LABEL: Record<Freshness, string> = {
  fresh: "Fresh",
  soon: "Soon",
  due: "Due",
};

/** The tag a flexible chore shows. Null for every other chore. */
export function freshnessTag(chore: Chore): Freshness | null {
  return chore.flexible ? chore.freshness : null;
}

function encode(value: HowOftenValue): string {
  if (value.cadence === "every") return `every:${value.everyDays}`;
  if (value.cadence === "weekly" && value.weekday !== null) return `weekly:${value.weekday}`;
  return value.cadence;
}

function decode(raw: string): HowOftenValue {
  if (raw.startsWith("every:")) {
    return { cadence: "every", everyDays: Number(raw.slice(6)), weekday: null };
  }
  if (raw.startsWith("weekly:")) {
    return { cadence: "weekly", everyDays: null, weekday: Number(raw.slice(7)) };
  }
  return { cadence: raw as Cadence, everyDays: null, weekday: null };
}

export function HowOftenSelect({
  id,
  className,
  label,
  value,
  onChange,
  disabled,
  once = true,
}: {
  id: string;
  className?: string;
  /** For a select with no visible label. */
  label?: string;
  value: HowOftenValue;
  onChange: (value: HowOftenValue) => void;
  disabled?: boolean;
  /** False on the add-a-chore form, because a task has a form of its own. */
  once?: boolean;
}) {
  const shown = EVERY.filter((n) => n !== 7 || value.everyDays === 7);
  const option = (v: HowOftenValue) => (
    <option key={encode(v)} value={encode(v)}>
      {howOftenLabel(v)}
    </option>
  );
  return (
    <select
      id={id}
      className={className}
      aria-label={label}
      value={encode(value)}
      onChange={(e) => onChange(decode(e.target.value))}
      disabled={disabled}
    >
      {option({ cadence: "daily", everyDays: null, weekday: null })}
      {shown
        .filter((n) => n <= 7)
        .map((n) => option({ cadence: "every", everyDays: n, weekday: null }))}
      {option({ cadence: "weekly", everyDays: null, weekday: null })}
      {WEEKDAYS.map((d) => option({ cadence: "weekly", everyDays: null, weekday: d.value }))}
      {shown
        .filter((n) => n > 7)
        .map((n) => option({ cadence: "every", everyDays: n, weekday: null }))}
      {once && <option value="once">Once (a task)</option>}
    </select>
  );
}
