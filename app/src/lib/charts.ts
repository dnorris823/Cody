// The arithmetic behind the charts: where the axis ends, and what goes on it. No drawing.

import { addDays, weekday } from "../../shared/calendarDates.ts";
import type { CostDay } from "../../shared/costs.ts";

const STEPS = [1, 2, 2.5, 5, 10];

/**
 * Where the lines across a chart go, from 0 to just over the highest value. The steps are
 * round numbers, and there are two to four of them. With nothing to show there is only a 0.
 */
export function axisTicks(max: number, whole = false): number[] {
  if (!(max > 0)) return [0];
  const rough = max / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  let step = (STEPS.find((s) => s * power >= rough * 0.999) ?? 10) * power;
  if (whole) step = Math.max(1, Math.ceil(step));
  const count = Math.ceil(max / step - 1e-9);
  // Multiplying leaves 0.30000000000000004, so each tick is rounded to its own size.
  return Array.from({ length: count + 1 }, (_, n) => Number((n * step).toPrecision(12)));
}

/** "$10", "$0.50" or "$0.005", with the same number of cents on the whole axis. */
export function axisUsd(ticks: readonly number[]): (value: number) => string {
  const step = ticks[1] ?? 1;
  const cents = Number.isInteger(step) ? 0 : step * 100 >= 0.999 && isWhole(step * 100) ? 2 : 3;
  return (value) =>
    value === 0
      ? "$0"
      : `$${value.toLocaleString("en-US", {
          minimumFractionDigits: cents,
          maximumFractionDigits: Math.max(cents, step < 0.001 ? 5 : cents),
        })}`;
}
const isWhole = (n: number) => Math.abs(n - Math.round(n)) < 1e-6;

/** "850", "12K" or "1.2M". */
export function shortNumber(value: number): string {
  if (value < 1000) return String(Math.round(value));
  const [size, unit] = value < 999_500 ? [1000, "K"] : [1_000_000, "M"];
  const n = value / size;
  return `${n < 10 ? Number(n.toFixed(1)) : Math.round(n)}${unit}`;
}

/** Each value with everything before it added in. */
export function addingUp(values: readonly number[]): number[] {
  let sum = 0;
  return values.map((v) => {
    sum += v;
    return sum;
  });
}

/** Under this share of the limit, a line for it would leave the bars as dots. */
const LIMIT_FITS = 0.25;

/** Whether a line for the limit belongs on a chart whose highest value is `max`. */
export const limitFits = (max: number, limit: number): boolean => max >= limit * LIMIT_FITS;

/** One bar's worth of days. `from` and `to` are inside. */
export interface Span extends Omit<CostDay, "date"> {
  from: string;
  to: string;
}

/** More days than this, and a bar is a week. A bar for each day would be a hair on a phone. */
const DAY_BARS = 31;

/** A bar for each day, or for each week from Sunday when there are many. */
export function spansOf(days: readonly CostDay[]): Span[] {
  if (days.length <= DAY_BARS)
    return days.map(({ date, ...rest }) => ({ from: date, to: date, ...rest }));
  const weeks: Span[] = [];
  for (const { date, ...day } of days) {
    const last = weeks.at(-1);
    if (!last || weekday(date) === 0) weeks.push({ from: date, to: date, ...day });
    else {
      last.to = date;
      last.costUsd += day.costUsd;
      last.runs += day.runs;
      last.inputTokens += day.inputTokens;
      last.outputTokens += day.outputTokens;
    }
  }
  return weeks;
}

/** The days in a range that are still to come. A month's chart keeps room for them. */
export function daysToCome(from: string, to: string, today: string): string[] {
  const days: string[] = [];
  for (let day = today >= from ? addDays(today, 1) : from; day <= to; day = addDays(day, 1))
    days.push(day);
  return days;
}
