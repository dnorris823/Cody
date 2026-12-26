// What Cody costs, for the "What Cody costs" page. SQL does the sums, and the browser gets
// totals. Only the table of runs gets rows, and a row has no person and no error text.

import { addDays } from "../shared/calendarDates.ts";
import {
  type CostDay,
  type CostMonth,
  type CostReport,
  type CostRun,
  type CostRuns,
  type CostSlice,
  firstOf,
  type RunEnd,
  type RunSort,
  type SortDir,
  stepMonth,
} from "../shared/costs.ts";
import { SETTINGS } from "../shared/settings.ts";
import { daysBetween, localDate, localMidnight } from "./dates.ts";
import type { Db } from "./db.ts";

type Row = Record<string, unknown>;

/** The month's limit in dollars. It is one number for the whole family. */
export function monthlyLimit(db: Db): number {
  const row = db
    .prepare("SELECT value FROM settings WHERE scope = 'family' AND key = 'monthlyLimit'")
    .get() as { value: string } | undefined;
  return row ? (JSON.parse(row.value) as number) : SETTINGS.monthlyLimit.default;
}

const midnight = (ymd: string, timezone: string) => localMidnight(ymd, timezone).toISOString();

/** From the start of one family day to the end of another. */
const between = (from: string, to: string, timezone: string): [string, string] => [
  midnight(from, timezone),
  midnight(addDays(to, 1), timezone),
];

/**
 * Totals for spans of time, in order. A span nobody used Cody in comes back as zeros. Each
 * span has its own two moments, because a day the clocks change is 23 or 25 hours long.
 */
function totals(db: Db, spans: ReadonlyArray<[name: string, from: string, until: string]>) {
  return db
    .prepare(
      `WITH spans AS (
         SELECT key AS n, value ->> 0 AS name, value ->> 1 AS since, value ->> 2 AS until
         FROM json_each(?))
       SELECT name, COUNT(r.id) AS runs, COALESCE(SUM(r.cost_usd), 0) AS cost,
         COALESCE(SUM(r.input_tokens), 0) AS input, COALESCE(SUM(r.output_tokens), 0) AS output
       FROM spans LEFT JOIN agent_runs r ON r.started_at >= since AND r.started_at < until
       GROUP BY n ORDER BY n`,
    )
    .all(JSON.stringify(spans)) as Row[];
}

function split(db: Db, column: "kind" | "model", span: [string, string]): CostSlice[] {
  const rows = db
    .prepare(
      `SELECT ${column} AS key, COUNT(*) AS runs, SUM(cost_usd) AS cost FROM agent_runs
       WHERE started_at >= ? AND started_at < ?
       GROUP BY ${column} ORDER BY cost DESC, runs DESC, ${column}`,
    )
    .all(...span) as Row[];
  return rows.map((r) => ({
    key: r.key as string,
    costUsd: r.cost as number,
    runs: r.runs as number,
  }));
}

/** SQL for how a run ended. `endOf` in shared/costs.ts says the same. */
const ENDED: Record<RunEnd, string> = {
  worked: "outcome IN ('success', 'cut')",
  failed: "outcome NOT IN ('success', 'cut', 'stopped')",
  stopped: "outcome = 'stopped'",
};

/** What Cody cost from one family day to another, both inside. */
export function costReport(
  db: Db,
  timezone: string,
  range: { from: string; to: string },
  now = new Date(),
): CostReport {
  const { from, to } = range;
  const today = localDate(now, timezone);
  const span = between(from, to, timezone);
  const all = db
    .prepare(
      `SELECT COUNT(*) AS runs, COALESCE(SUM(cost_usd), 0) AS cost,
         COUNT(*) FILTER (WHERE ${ENDED.failed}) AS failed,
         COALESCE(SUM(cost_usd) FILTER (WHERE ${ENDED.failed}), 0) AS failedCost
       FROM agent_runs WHERE started_at >= ? AND started_at < ?`,
    )
    .get(...span) as Row;
  const first = db.prepare("SELECT MIN(started_at) AS at FROM agent_runs").get() as {
    at: string | null;
  };
  // A day still to come is not a zero. It has no number yet.
  const last = to < today ? to : today;
  const dates = Array.from({ length: Math.max(0, daysBetween(from, last) + 1) }, (_, n) =>
    addDays(from, n),
  );
  const days = totals(
    db,
    dates.map((d) => [d, ...between(d, d, timezone)]),
  ).map(
    (r): CostDay => ({
      date: r.name as string,
      costUsd: r.cost as number,
      runs: r.runs as number,
      inputTokens: r.input as number,
      outputTokens: r.output as number,
    }),
  );
  return {
    from,
    to,
    today,
    timezone,
    limitUsd: monthlyLimit(db),
    costUsd: all.cost as number,
    runs: all.runs as number,
    failedUsd: all.failedCost as number,
    failedRuns: all.failed as number,
    days,
    byKind: split(db, "kind", span),
    byModel: split(db, "model", span),
    firstDay: first.at === null ? null : localDate(new Date(first.at), timezone),
  };
}

/** The last `count` months, oldest first, with this one at the end. */
export function costMonths(db: Db, timezone: string, count: number, now = new Date()): CostMonth[] {
  const month = localDate(now, timezone).slice(0, 7);
  const months = Array.from({ length: count }, (_, n) => stepMonth(month, n + 1 - count));
  return totals(
    db,
    months.map((m) => [
      m,
      midnight(firstOf(m), timezone),
      midnight(firstOf(stepMonth(m, 1)), timezone),
    ]),
  ).map((r) => ({
    month: r.name as string,
    costUsd: r.cost as number,
    runs: r.runs as number,
  }));
}

export interface RunsQuery {
  from: string;
  to: string;
  kind?: string | undefined;
  model?: string | undefined;
  end?: RunEnd | undefined;
  sort: RunSort;
  dir: SortDir;
  limit: number;
}

const SORT_SQL: Record<RunSort, string> = {
  when: "started_at",
  kind: "kind",
  model: "model",
  turns: "turns",
  tokens: "input_tokens + output_tokens",
  time: "duration_ms",
  cost: "cost_usd",
  outcome: "outcome",
};

/** Single runs, for the table under the charts. */
export function costRuns(db: Db, timezone: string, query: RunsQuery): CostRuns {
  const { from, to, kind, model, end, sort, dir, limit } = query;
  const where = ["started_at >= ?", "started_at < ?"];
  const values: string[] = between(from, to, timezone);
  if (kind !== undefined) {
    where.push("kind = ?");
    values.push(kind);
  }
  if (model !== undefined) {
    where.push("model = ?");
    values.push(model);
  }
  if (end) where.push(ENDED[end]);
  const matching = `FROM agent_runs WHERE ${where.join(" AND ")}`;
  const all = db
    .prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(cost_usd), 0) AS cost ${matching}`)
    .get(...values) as Row;
  const rows = db
    .prepare(
      `SELECT id, kind, model, effort, started_at, duration_ms, turns, input_tokens,
         output_tokens, cost_usd, outcome ${matching}
       ORDER BY ${SORT_SQL[sort]} ${dir === "asc" ? "ASC" : "DESC"}, started_at DESC, id DESC
       LIMIT ?`,
    )
    .all(...values, limit) as Row[];
  return {
    total: all.total as number,
    costUsd: all.cost as number,
    runs: rows.map(
      (r): CostRun => ({
        id: r.id as number,
        kind: r.kind as string,
        model: r.model as string,
        effort: (r.effort as string | null) ?? null,
        startedAt: r.started_at as string,
        durationMs: r.duration_ms as number,
        turns: r.turns as number,
        inputTokens: r.input_tokens as number,
        outputTokens: r.output_tokens as number,
        costUsd: r.cost_usd as number,
        outcome: r.outcome as string,
      }),
    ),
  };
}
