// Every run in the range, under the charts. The charts' taps narrow it. It is a table on a
// wide page and a list on a phone, where eight columns don't fit.

import type { ReactNode } from "react";
import { choiceParts } from "../../shared/chatModels.ts";
import {
  type CostRun,
  type CostRuns,
  countRuns,
  endOf,
  formatUsd,
  kindName,
  outcomeName,
  RUNS_MAX,
  RUNS_PAGE,
  type RunSort,
  type SortDir,
} from "../../shared/costs.ts";
import { Icon } from "../components/Icon.tsx";
import { useRoomy } from "../components/PageFrame.tsx";
import { Empty } from "../components/ui.tsx";
import { shortNumber } from "../lib/charts.ts";

export interface Order {
  sort: RunSort;
  dir: SortDir;
}
export const NEWEST: Order = { sort: "when", dir: "desc" };

const ORDERS: ReadonlyArray<[RunSort, SortDir, string]> = [
  ["when", "desc", "Newest first"],
  ["when", "asc", "Oldest first"],
  ["cost", "desc", "Most expensive first"],
  ["time", "desc", "Longest first"],
  ["tokens", "desc", "Most tokens first"],
  ["turns", "desc", "Most turns first"],
  ["kind", "asc", "By what for"],
  ["model", "asc", "By model"],
  ["outcome", "asc", "By how it went"],
];

/** The columns, and which way each one sorts first. */
const COLUMNS: ReadonlyArray<[RunSort, string, SortDir]> = [
  ["when", "When", "desc"],
  ["kind", "What for", "asc"],
  ["model", "Model", "asc"],
  ["turns", "Turns", "desc"],
  ["tokens", "Tokens", "desc"],
  ["time", "Time", "desc"],
  ["cost", "Cost", "desc"],
  ["outcome", "How it went", "asc"],
];
const NUMBERS = new Set<RunSort>(["turns", "tokens", "time", "cost"]);

function took(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 1) return "under 1 s";
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

const tokensOf = (r: CostRun) => shortNumber(r.inputTokens + r.outputTokens);

function When({ at, timezone }: { at: string; timezone: string }) {
  return (
    <time dateTime={at}>
      {new Date(at).toLocaleString("en-US", {
        timeZone: timezone,
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })}
    </time>
  );
}

function Outcome({ outcome }: { outcome: string }) {
  const failed = endOf(outcome) === "failed";
  return <span className={failed ? "cost-over" : "muted"}>{outcomeName(outcome)}</span>;
}

export interface Chip {
  key: string;
  label: string;
}

export function Runs({
  id,
  found,
  loading,
  timezone,
  order,
  onOrder,
  chips,
  onClear,
  limit,
  onMore,
}: {
  id: string;
  found: CostRuns | undefined;
  loading: boolean;
  timezone: string;
  order: Order;
  onOrder: (order: Order) => void;
  chips: readonly Chip[];
  /** Without a key, every filter goes. */
  onClear: (key?: string) => void;
  limit: number;
  onMore: () => void;
}) {
  const roomy = useRoomy();
  const expensive = order.sort === "cost" && order.dir === "desc";
  const more = found && found.total > found.runs.length;
  return (
    <section className="card cost-runs">
      <div className="card-head">
        {/* The charts send people here, so it takes the focus. */}
        <h2 id={id} tabIndex={-1}>
          Runs
        </h2>
        {roomy ? (
          <button
            type="button"
            className={expensive ? "pill on" : "pill"}
            aria-pressed={expensive}
            onClick={() => onOrder(expensive ? NEWEST : { sort: "cost", dir: "desc" })}
          >
            Most expensive first
          </button>
        ) : (
          <label className="cost-order">
            <span className="sr-only">Order</span>
            <select
              id="costs-order"
              value={`${order.sort} ${order.dir}`}
              onChange={(e) => {
                const [sort, dir] = e.target.value.split(" ") as [RunSort, SortDir];
                onOrder({ sort, dir });
              }}
            >
              {ORDERS.map(([sort, dir, label]) => (
                <option key={label} value={`${sort} ${dir}`}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {chips.length > 0 && (
        <div className="cost-chips">
          {chips.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className="pill on"
              aria-label={`${label}. Remove this filter`}
              onClick={() => onClear(key)}
            >
              {label}
              <Icon name="close" size={14} />
            </button>
          ))}
          {chips.length > 1 && (
            <button type="button" className="ghost small" onClick={() => onClear()}>
              Clear all
            </button>
          )}
          {found && (
            <span className="muted">
              {countRuns(found.total)}, {formatUsd(found.costUsd)}
            </span>
          )}
        </div>
      )}
      <div className={loading ? "cost-stale" : undefined}>
        {found?.total === 0 && <Empty>No runs match these filters.</Empty>}
        {found &&
          found.total > 0 &&
          (roomy ? (
            <Table runs={found.runs} timezone={timezone} order={order} onOrder={onOrder} />
          ) : (
            <List runs={found.runs} timezone={timezone} />
          ))}
      </div>
      {more && (
        <div className="cost-more">
          <span className="muted">
            {found.runs.length.toLocaleString("en-US")} of {found.total.toLocaleString("en-US")}
          </span>
          {limit < RUNS_MAX ? (
            <button type="button" className="secondary" disabled={loading} onClick={onMore}>
              Show {Math.min(RUNS_PAGE, found.total - found.runs.length)} more
            </button>
          ) : (
            <span className="muted">Pick a day or a kind above to see the rest.</span>
          )}
        </div>
      )}
    </section>
  );
}

function List({ runs, timezone }: { runs: readonly CostRun[]; timezone: string }) {
  return (
    <ul className="cost-list">
      {runs.map((r) => (
        <li key={r.id}>
          <b>{kindName(r.kind)}</b>
          <strong>{formatUsd(r.costUsd)}</strong>
          <span className="muted">
            <When at={r.startedAt} timezone={timezone} />, {choiceParts(r.model, null).model}
          </span>
          <span className="muted">
            {tokensOf(r)} tokens, {r.turns} {r.turns === 1 ? "turn" : "turns"}, {took(r.durationMs)}
          </span>
          {endOf(r.outcome) !== "worked" && <Outcome outcome={r.outcome} />}
        </li>
      ))}
    </ul>
  );
}

function Table({
  runs,
  timezone,
  order,
  onOrder,
}: {
  runs: readonly CostRun[];
  timezone: string;
  order: Order;
  onOrder: (order: Order) => void;
}) {
  const heading = ([sort, label, first]: (typeof COLUMNS)[number]): ReactNode => {
    const on = order.sort === sort;
    const other = order.dir === "asc" ? "desc" : "asc";
    return (
      <th
        key={sort}
        scope="col"
        className={NUMBERS.has(sort) ? "number" : undefined}
        aria-sort={on ? (order.dir === "asc" ? "ascending" : "descending") : undefined}
      >
        <button type="button" onClick={() => onOrder({ sort, dir: on ? other : first })}>
          {label}
          <span className="cost-sort" data-dir={on ? order.dir : undefined}>
            <Icon name="down" size={14} />
          </span>
        </button>
      </th>
    );
  };
  return (
    <table className="cost-table">
      <thead>
        <tr>{COLUMNS.map(heading)}</tr>
      </thead>
      <tbody>
        {runs.map((r) => {
          const { model, thinking } = choiceParts(r.model, r.effort);
          return (
            <tr key={r.id}>
              <td>
                <When at={r.startedAt} timezone={timezone} />
              </td>
              <td>
                <b>{kindName(r.kind)}</b>
              </td>
              <td>
                {model}
                {thinking && <span className="muted">, {thinking.toLowerCase()} thinking</span>}
              </td>
              <td className="number">{r.turns}</td>
              <td className="number">{tokensOf(r)}</td>
              <td className="number">{took(r.durationMs)}</td>
              <td className="number">
                <strong>{formatUsd(r.costUsd)}</strong>
              </td>
              <td>
                <Outcome outcome={r.outcome} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
