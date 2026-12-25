// The charts on "What Cody costs". A tap on a bar narrows the runs under them, and a tap on
// a month shows that month.

import { useState } from "react";
import {
  type CostMonth,
  type CostRange,
  type CostReport,
  type CostSlice,
  countRuns,
  formatUsd,
  isMonth,
  kindName,
  longDay,
  modelName,
  monthName,
  monthYear,
  shortDay,
  shortMonth,
  wholeUsd,
} from "../../shared/costs.ts";
import { Bars } from "../components/charts/Bars.tsx";
import { type Column, Columns } from "../components/charts/Columns.tsx";
import { Card } from "../components/ui.tsx";
import {
  addingUp,
  axisTicks,
  axisUsd,
  daysToCome,
  limitFits,
  type Span,
  shortNumber,
  spansOf,
} from "../lib/charts.ts";

export interface Picks {
  /** The first day of the picked bar. */
  day: string | null;
  kind: string | null;
  model: string | null;
}
export type OnPick = (what: keyof Picks, key: string) => void;

export const spanName = ({ from, to }: Pick<Span, "from" | "to">): string =>
  from === to ? longDay(from) : `${shortDay(from)} to ${shortDay(to)}`;

/** The words under a chart of days: a few dates in a month, and the months over a longer time. */
function ticksFor(spans: ReadonlyArray<Pick<Span, "from" | "to">>, range: CostRange) {
  const month = isMonth(range);
  const weeks = spans.some((s) => s.from !== s.to);
  return spans.map(({ from }, n) => {
    if (month) return Number(from.slice(8)) % 7 === 1 ? String(Number(from.slice(8))) : undefined;
    if (!weeks) return n % 7 === 1 ? shortDay(from) : undefined;
    const before = spans[n - 1];
    // The first bar of each month, unless the name has no room before the edge.
    return before && before.from.slice(0, 7) === from.slice(0, 7)
      ? undefined
      : n < spans.length - 1
        ? shortMonth(from.slice(0, 7))
        : undefined;
  });
}

function dayColumns(
  report: CostReport,
  range: CostRange,
  value: (span: Span, n: number) => number,
  says: (span: Span, n: number) => string,
): Column[] {
  const spans = spansOf(report.days);
  const ahead = isMonth(range) ? daysToCome(report.from, report.to, report.today) : [];
  const ticks = ticksFor([...spans, ...ahead.map((d) => ({ from: d, to: d }))], range);
  return [
    ...spans.map((s, n) => ({
      key: s.from,
      value: value(s, n),
      name: spanName(s),
      says: says(s, n),
      tick: ticks[n],
    })),
    ...ahead.map((d, n) => ({
      key: d,
      value: 0,
      name: longDay(d),
      says: "",
      tick: ticks[spans.length + n],
      ahead: true as const,
    })),
  ];
}

/** "$1.20, 5 runs", or "No runs". */
const costAndRuns = ({ costUsd, runs }: { costUsd: number; runs: number }): string =>
  runs === 0 ? "No runs" : `${formatUsd(costUsd)}, ${countRuns(runs)}`;

const highest = <T,>(items: readonly T[], value: (item: T) => number): T | undefined =>
  items.reduce<T | undefined>(
    (best, item) => (best === undefined || value(item) > value(best) ? item : best),
    undefined,
  );

/** Two ways to see one chart. */
function Toggle<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<[T, string]>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="segmented small" aria-label={label}>
      {options.map(([key, name]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>
          {name}
        </button>
      ))}
    </fieldset>
  );
}

const ToRuns = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="today-link" onClick={onClick}>
    See the runs
  </button>
);

interface DayChartProps {
  report: CostReport;
  range: CostRange;
  picks: Picks;
  onPick: OnPick;
  toRuns: () => void;
}

export function SpendByDay({ report, range, picks, onPick, toRuns }: DayChartProps) {
  const [view, setView] = useState<"each" | "sum">("each");
  const spans = spansOf(report.days);
  const weeks = spans.some((s) => s.from !== s.to);
  const sums = addingUp(spans.map((s) => s.costUsd));
  const sum = view === "sum";
  const columns = sum
    ? dayColumns(
        report,
        range,
        (_, n) => sums[n] ?? 0,
        (s, n) =>
          `${formatUsd(sums[n] ?? 0)} so far, with ${formatUsd(s.costUsd)} that ${weeks ? "week" : "day"}`,
      )
    : dayColumns(report, range, (s) => s.costUsd, costAndRuns);
  const max = Math.max(0, ...columns.map((c) => c.value));
  // The limit is for one month, so it has no place on a longer stretch.
  const { limitUsd } = report;
  const limit = sum && isMonth(range) && limitFits(max, limitUsd);
  const ticks = axisTicks(limit ? Math.max(max, limitUsd) : max);
  const best = highest(spans, (s) => s.costUsd);
  return (
    <Card
      title={weeks ? "Spent each week" : "Spent each day"}
      aside={
        <Toggle
          label="How to show it"
          options={[
            ["each", weeks ? "By week" : "By day"],
            ["sum", "Adding up"],
          ]}
          value={view}
          onChange={setView}
        />
      }
    >
      <Columns
        label={sum ? "What Cody cost, adding up" : `What Cody cost each ${weeks ? "week" : "day"}`}
        head={[weeks ? "Week" : "Day", "Cost"]}
        columns={columns}
        ticks={ticks}
        format={axisUsd(ticks)}
        line={sum}
        limit={limit ? { value: limitUsd, label: `Limit ${wholeUsd(limitUsd)}` } : undefined}
        picked={picks.day}
        onPick={(key) => onPick("day", key)}
        aside={<ToRuns onClick={toRuns} />}
        summary={
          sum ? (
            <>
              {formatUsd(report.costUsd)} in all.
              {isMonth(range) &&
                !limit &&
                ` The ${wholeUsd(limitUsd)} limit is far above this line.`}
            </>
          ) : (
            best && `Highest: ${spanName(best)}, ${formatUsd(best.costUsd)}.`
          )
        }
      />
    </Card>
  );
}

export function ByMonth({
  months,
  limitUsd,
  range,
  onMonth,
}: {
  months: readonly CostMonth[];
  limitUsd: number;
  range: CostRange;
  onMonth: (month: string) => void;
}) {
  const max = Math.max(...months.map((m) => m.costUsd));
  const limit = limitFits(max, limitUsd);
  const ticks = axisTicks(limit ? Math.max(max, limitUsd) : max);
  const some = months.filter((m) => m.runs > 0);
  const best = highest(some, (m) => m.costUsd);
  return (
    <Card title="Month by month">
      <Columns
        label="What Cody cost each month. Picking one shows that month"
        head={["Month", "Cost"]}
        columns={months.map((m) => ({
          key: m.month,
          value: m.costUsd,
          name: monthYear(m.month),
          says: costAndRuns(m),
          tick: shortMonth(m.month),
        }))}
        ticks={ticks}
        format={axisUsd(ticks)}
        limit={limit ? { value: limitUsd, label: `Limit ${wholeUsd(limitUsd)}` } : undefined}
        picked={isMonth(range) ? range : null}
        onPick={onMonth}
        summary={
          best &&
          (some.length === 1
            ? `${monthName(best.month)} is the only month with runs so far.`
            : `Highest: ${monthName(best.month)}, ${formatUsd(best.costUsd)}.`)
        }
      />
    </Card>
  );
}

function slices(parts: readonly CostSlice[], name: (key: string) => string) {
  return parts.map((p) => ({
    key: p.key,
    name: name(p.key),
    value: p.costUsd,
    says: formatUsd(p.costUsd),
    more: countRuns(p.runs),
  }));
}

export function ByKind({
  report,
  picks,
  onPick,
}: Pick<DayChartProps, "report" | "picks" | "onPick">) {
  return (
    <Card title="What for">
      <Bars
        label="What Cody cost, by what it was for"
        bars={slices(report.byKind, kindName)}
        picked={picks.kind}
        onPick={(key) => onPick("kind", key)}
      />
    </Card>
  );
}

export function ByModel({
  report,
  picks,
  onPick,
}: Pick<DayChartProps, "report" | "picks" | "onPick">) {
  return (
    <Card title="Which model">
      <Bars
        label="What Cody cost, by model"
        bars={slices(report.byModel, modelName)}
        picked={picks.model}
        onPick={(key) => onPick("model", key)}
      />
    </Card>
  );
}

/**
 * Tokens in and tokens out. Cody reads about a hundred times what it writes, so in one
 * stack the writing would be too thin to see. Each has the chart to itself.
 */
export function Tokens({ report, range, picks, onPick, toRuns }: DayChartProps) {
  const [side, setSide] = useState<"in" | "out">("in");
  const spans = spansOf(report.days);
  const of = (s: Span) => (side === "in" ? s.inputTokens : s.outputTokens);
  const columns = dayColumns(report, range, of, (s) =>
    s.runs === 0
      ? "No runs"
      : `${s.inputTokens.toLocaleString("en-US")} read, ${s.outputTokens.toLocaleString("en-US")} written`,
  );
  const total = spans.reduce((sum, s) => sum + of(s), 0);
  const weeks = spans.some((s) => s.from !== s.to);
  return (
    <Card
      title="Tokens"
      aside={
        <Toggle
          label="Which tokens"
          options={[
            ["in", "Read"],
            ["out", "Written"],
          ]}
          value={side}
          onChange={setSide}
        />
      }
    >
      <Columns
        label={`Tokens Cody ${side === "in" ? "read" : "wrote"} each ${weeks ? "week" : "day"}`}
        head={[weeks ? "Week" : "Day", "Tokens"]}
        columns={columns}
        ticks={axisTicks(Math.max(0, ...columns.map((c) => c.value)), true)}
        format={shortNumber}
        picked={picks.day}
        onPick={(key) => onPick("day", key)}
        aside={<ToRuns onClick={toRuns} />}
        summary={`${shortNumber(total)} ${side === "in" ? "read" : "written"} in all. A token is a piece of a word.`}
      />
    </Card>
  );
}
