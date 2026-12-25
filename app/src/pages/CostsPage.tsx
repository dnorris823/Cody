import { useEffect, useId, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  type CostMonth,
  type CostReport,
  type CostRuns,
  daysOf,
  isMonth,
  kindName,
  LAST_6_MONTHS,
  LAST_30_DAYS,
  modelName,
  monthOf,
  monthYear,
  RUN_ENDS,
  RUN_SORTS,
  RUNS_PAGE,
  type RunEnd,
  type RunSort,
  readRange,
  stepMonth,
} from "../../shared/costs.ts";
import { localToday } from "../components/calendar/labels.ts";
import { Icon } from "../components/Icon.tsx";
import { Card, CodyLegend, Empty, ErrorNote, Page } from "../components/ui.tsx";
import {
  ByKind,
  ByModel,
  ByMonth,
  type OnPick,
  type Picks,
  SpendByDay,
  spanName,
  Tokens,
} from "../costs/Charts.tsx";
import { type Chip, NEWEST, type Order, Runs } from "../costs/Runs.tsx";
import { Tiles } from "../costs/Tiles.tsx";
import { api } from "../lib/api.ts";
import { spansOf } from "../lib/charts.ts";
import { useLoad } from "../lib/useLoad.ts";
import "../costs/costs.css";

const oneOf = <T extends string>(all: readonly T[], asked: string | null): T | null =>
  all.find((v) => v === asked) ?? null;

const query = (values: Record<string, string | number | null>): string =>
  new URLSearchParams(
    Object.entries(values).flatMap(([k, v]) => (v === null ? [] : [[k, String(v)]])),
  ).toString();

/**
 * What Cody has cost: how much, when, on what, and how close it is to the limit. Everyone
 * sees the same page, and nothing on it is about one person.
 */
export function CostsPage() {
  // What is on screen is in the address, so a reload and the back button keep it.
  const [params, setParams] = useSearchParams();
  // This device's date, until the server says what day it is at home.
  const [today, setToday] = useState(() => localToday());
  const range = readRange(params.get("show"), today);
  const { from, to } = daysOf(range, today);
  const [limit, setLimit] = useState(RUNS_PAGE);
  const runsId = useId();

  const ask = query({ from, to });
  const {
    data: report,
    error,
    loading,
  } = useLoad(() => api<CostReport>(`/agent/costs?${ask}`), { key: ask });
  const { data: months } = useLoad(() => api<CostMonth[]>("/agent/costs/months"));
  useEffect(() => {
    if (report) setToday(report.today);
  }, [report]);

  const picks: Picks = {
    day: params.get("day"),
    kind: params.get("kind"),
    model: params.get("model"),
  };
  const end = oneOf<RunEnd>(RUN_ENDS, params.get("end"));
  const order: Order = {
    sort: oneOf<RunSort>(RUN_SORTS, params.get("sort")) ?? NEWEST.sort,
    dir: params.get("dir") === "asc" ? "asc" : "desc",
  };
  // A bar is a day or a week. A day that isn't in this range narrows nothing.
  const span = report && spansOf(report.days).find((s) => s.from === picks.day);
  const askRuns = query({
    from: span?.from ?? from,
    to: span?.to ?? to,
    kind: picks.kind,
    model: picks.model,
    end,
    ...order,
    limit,
  });
  const runs = useLoad(() => api<CostRuns>(`/agent/costs/runs?${askRuns}`), { key: askRuns });

  /** Change what the address says. A null takes it away. */
  const change = (patch: Record<string, string | null>, replace = true) => {
    setLimit(RUNS_PAGE);
    setParams(
      (now) => {
        const next = new URLSearchParams(now);
        for (const [key, value] of Object.entries(patch)) {
          if (value === null) next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace, preventScrollReset: true },
    );
  };
  // A new range is a new page to go back from. The picked day belongs to the old one.
  const show = (next: string) =>
    change({ show: next === monthOf(today) ? null : next, day: null }, false);
  const pick: OnPick = (what, key) => change({ [what]: picks[what] === key ? null : key });
  const toRuns = () => {
    const heading = document.getElementById(runsId);
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start" });
  };

  const chips: Chip[] = [
    ...(span ? [{ key: "day", label: spanName(span) }] : []),
    ...(picks.kind ? [{ key: "kind", label: kindName(picks.kind) }] : []),
    ...(picks.model ? [{ key: "model", label: modelName(picks.model) }] : []),
    ...(end
      ? [{ key: "end", label: { worked: "Worked", failed: "Failed", stopped: "Stopped" }[end] }]
      : []),
  ];

  const charts = { picks: { ...picks, day: span?.from ?? null }, onPick: pick, toRuns };
  return (
    <Page
      title="What Cody costs"
      actions={<RangePicker range={range} today={today} first={report?.firstDay} onShow={show} />}
    >
      <ErrorNote error={error ?? runs.error} />
      {report && (
        <div className={loading ? "costs cost-stale" : "costs"}>
          <Tiles
            report={report}
            range={range}
            onFailed={() => {
              change({ end: "failed" });
              toRuns();
            }}
          />
          <p className="cost-note">
            These are the costs Cody's SDK reports. A run that was cut short can say less than it
            cost. The Anthropic console has the real bill.{" "}
            <Link to="/settings#admin">Change the limit</Link>
          </p>
          {report.firstDay === null ? (
            <Card>
              <Empty>Cody hasn't run yet, so it hasn't cost anything.</Empty>
              <CodyLegend />
            </Card>
          ) : (
            <div className="cost-charts">
              {report.runs > 0 ? (
                <SpendByDay key={range} report={report} range={range} {...charts} />
              ) : (
                <Card title="Nothing here">
                  <Empty>
                    {isMonth(range)
                      ? `Cody didn't run in ${monthYear(range)}.`
                      : "Cody didn't run in these days."}
                  </Empty>
                </Card>
              )}
              {months && (
                <ByMonth
                  months={months}
                  limitUsd={report.limitUsd}
                  range={range}
                  onMonth={(month) => show(month)}
                />
              )}
              {report.runs > 0 && (
                <>
                  <ByKind report={report} {...charts} />
                  <ByModel report={report} {...charts} />
                  <Tokens report={report} range={range} {...charts} />
                </>
              )}
            </div>
          )}
          {report.runs > 0 && (
            <Runs
              id={runsId}
              found={runs.data}
              loading={runs.loading}
              timezone={report.timezone}
              order={order}
              onOrder={({ sort, dir }) => change({ sort, dir })}
              chips={chips}
              onClear={(key) =>
                change(key ? { [key]: null } : { day: null, kind: null, model: null, end: null })
              }
              limit={limit}
              onMore={() => setLimit(limit + RUNS_PAGE)}
            />
          )}
        </div>
      )}
    </Page>
  );
}

function RangePicker({
  range,
  today,
  first,
  onShow,
}: {
  range: string;
  today: string;
  first: string | null | undefined;
  onShow: (range: string) => void;
}) {
  const now = monthOf(today);
  const options: Array<[string, string]> = [
    [now, `This month, ${monthYear(now)}`],
    [stepMonth(now, -1), `Last month, ${monthYear(stepMonth(now, -1))}`],
    [LAST_30_DAYS, "Last 30 days"],
    [LAST_6_MONTHS, "Last 6 months"],
  ];
  if (!options.some(([value]) => value === range)) options.push([range, monthYear(range)]);
  const month = isMonth(range);
  return (
    <div className="cost-range">
      <button
        type="button"
        className="secondary"
        aria-label="The month before"
        disabled={!month || !first || range <= monthOf(first)}
        onClick={() => onShow(stepMonth(range, -1))}
      >
        <Icon name="back" size={18} />
      </button>
      <label>
        <span className="sr-only">Show</span>
        <select id="costs-range" value={range} onChange={(e) => onShow(e.target.value)}>
          {options.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="secondary"
        aria-label="The month after"
        disabled={!month || range >= now}
        onClick={() => onShow(stepMonth(range, 1))}
      >
        <Icon name="forward" size={18} />
      </button>
    </div>
  );
}
