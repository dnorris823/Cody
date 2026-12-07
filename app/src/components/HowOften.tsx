// How often a chore repeats, as one picker: daily, weekly, once, or every N
// days. Weekly sits between every 6 and every 8 days, so the list reads in
// order. Every 7 days is left out because Weekly already covers it, unless
// Cody made a chore that uses it.

import {
  type Cadence,
  type Chore,
  EVERY_DAYS_MAX,
  EVERY_DAYS_MIN,
  type Freshness,
} from "../../shared/types.ts";

export interface HowOftenValue {
  cadence: Cadence;
  everyDays: number | null;
}

const EVERY: number[] = [];
for (let n = EVERY_DAYS_MIN; n <= EVERY_DAYS_MAX; n++) EVERY.push(n);

/** "Daily", "Every 3 days", "Weekly", "Once". */
export function howOftenLabel(chore: HowOftenValue): string {
  switch (chore.cadence) {
    case "daily":
      return "Daily";
    case "weekly":
      return "Weekly";
    case "every":
      return `Every ${chore.everyDays} days`;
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

const encode = (value: HowOftenValue) =>
  value.cadence === "every" ? `every:${value.everyDays}` : value.cadence;

function decode(raw: string): HowOftenValue {
  if (raw.startsWith("every:")) return { cadence: "every", everyDays: Number(raw.slice(6)) };
  return { cadence: raw as Cadence, everyDays: null };
}

export function HowOftenSelect({
  id,
  className,
  label,
  value,
  onChange,
  disabled,
}: {
  id: string;
  className?: string;
  /** For a select with no visible label. */
  label?: string;
  value: HowOftenValue;
  onChange: (value: HowOftenValue) => void;
  disabled?: boolean;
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
      {option({ cadence: "daily", everyDays: null })}
      {shown.filter((n) => n <= 7).map((n) => option({ cadence: "every", everyDays: n }))}
      {option({ cadence: "weekly", everyDays: null })}
      {shown.filter((n) => n > 7).map((n) => option({ cadence: "every", everyDays: n }))}
      {option({ cadence: "once", everyDays: null })}
    </select>
  );
}
