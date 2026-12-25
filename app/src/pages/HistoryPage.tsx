import { useEffect, useState } from "react";
import {
  DEFAULT_HISTORY_QUERY,
  HISTORY_GROUPS,
  HISTORY_MAX,
  HISTORY_PAGE,
  type HistoryGroup,
  type HistoryOrder,
  type HistorySource,
  type HistoryWhen,
  historyGroups,
  historyParams,
  ORDER_LABEL,
  SOURCE_LABEL,
  WHEN_LABEL,
} from "../../shared/history.ts";
import { removePlanQuestion } from "../../shared/plans.ts";
import { removeTellQuestion } from "../../shared/tell.ts";
import type { HistoryEntry } from "../../shared/types.ts";
import { HighFiveButton } from "../components/HighFive.tsx";
import { Card, ChangedBy, Empty, ErrorNote, Page } from "../components/ui.tsx";
import { api, notifyChanged, send } from "../lib/api.ts";
import { isFiltered, useHistoryView } from "../lib/historyView.ts";
import { useSession, useShowsPoints } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { SmallPrint } from "../themes/SmallPrint.tsx";

function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

/** Wait this long after the last key before searching, so typing doesn't reload every letter. */
const SEARCH_DELAY_MS = 300;

export function HistoryPage() {
  const { me, users } = useSession();
  const showPoints = useShowsPoints();
  const [query, setQuery] = useHistoryView(showPoints);
  const [draft, setDraft] = useState(query.search);
  const [limit, setLimit] = useState(HISTORY_PAGE);
  const params = historyParams(query, limit);
  const { data, error, loading } = useLoad(() => api<HistoryEntry[]>(`/history?${params}`), {
    key: params,
  });
  const [undoError, setUndoError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: only the typed words start a search.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (draft !== query.search) change({ search: draft });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft]);

  /** A new filter starts from the first page again. */
  function change(patch: Parameters<typeof setQuery>[0]) {
    setLimit(HISTORY_PAGE);
    setQuery(patch);
  }

  function clearFilters() {
    setDraft("");
    change({ ...DEFAULT_HISTORY_QUERY, order: query.order });
  }

  async function undo(entry: HistoryEntry) {
    if (entry.removesTell && !window.confirm(removeTellQuestion(entry.removesTell))) return;
    if (entry.removesPlan && !window.confirm(removePlanQuestion(entry.removesPlan, showPoints)))
      return;
    setBusy(entry.id);
    setUndoError(null);
    try {
      await send("POST", `/history/${entry.id}/undo`);
      notifyChanged();
    } catch (e) {
      setUndoError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const days = new Map<string, HistoryEntry[]>();
  for (const entry of data ?? []) {
    const key = dayLabel(entry.at);
    days.set(key, [...(days.get(key) ?? []), entry]);
  }
  // A full page means there may be more. The server never sends more than asked.
  const more = (data?.length ?? 0) >= limit && limit < HISTORY_MAX;
  const filtered = isFiltered(query);

  return (
    <Page
      title="History"
      intro="Every change, by whom and when. You can undo the latest change to anything."
    >
      <Card>
        <div className="chore-toolbar">
          <label className="history-search">
            Find
            <input
              id="history-search"
              enterKeyHint="search"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Words in a change, like dishes"
              maxLength={200}
            />
          </label>
          <label>
            Who
            <select
              id="history-who"
              value={String(query.who)}
              onChange={(e) =>
                change({ who: e.target.value === "everyone" ? "everyone" : Number(e.target.value) })
              }
            >
              <option value="everyone">Everyone</option>
              <option value={me.id}>Me</option>
              {users
                .filter((u) => u.id !== me.id)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Made by
            <select
              id="history-source"
              value={query.source}
              onChange={(e) => change({ source: e.target.value as HistorySource })}
            >
              {(Object.keys(SOURCE_LABEL) as HistorySource[]).map((key) => (
                <option key={key} value={key}>
                  {SOURCE_LABEL[key]}
                </option>
              ))}
            </select>
          </label>
          <label>
            What
            <select
              id="history-what"
              value={query.what}
              onChange={(e) => change({ what: e.target.value as "all" | HistoryGroup })}
            >
              <option value="all">Everything</option>
              {historyGroups(showPoints).map((key) => (
                <option key={key} value={key}>
                  {HISTORY_GROUPS[key].label}
                </option>
              ))}
            </select>
          </label>
          <label>
            When
            <select
              id="history-when"
              value={query.when}
              onChange={(e) => change({ when: e.target.value as HistoryWhen })}
            >
              {(Object.keys(WHEN_LABEL) as HistoryWhen[]).map((key) => (
                <option key={key} value={key}>
                  {WHEN_LABEL[key]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort
            <select
              id="history-order"
              value={query.order}
              onChange={(e) => change({ order: e.target.value as HistoryOrder })}
            >
              {(Object.keys(ORDER_LABEL) as HistoryOrder[]).map((key) => (
                <option key={key} value={key}>
                  {ORDER_LABEL[key]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {data && data.length === 0 && <SmallPrint name="history" />}
        {data && data.length === 0 && (
          <Empty>
            {filtered ? (
              <>
                Nothing matches these filters.{" "}
                <button type="button" className="ghost small" onClick={clearFilters}>
                  Clear filters
                </button>
              </>
            ) : (
              "Nothing has happened yet."
            )}
          </Empty>
        )}
      </Card>

      <ErrorNote error={error ?? undoError} />
      <div className="stack">
        {[...days].map(([day, entries]) => (
          <Card key={day} title={day}>
            <ul className="feed">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <ChangedBy entry={entry} />
                  <span className={entry.undone ? "undone" : undefined}>
                    {entry.summary}
                    {entry.via === "cody" && <span className="tag">Cody</span>}
                    {entry.undone && <span className="tag">Undone</span>}
                    <HighFiveButton highFives={entry.highFives} />
                    {entry.dropped.length > 0 && (
                      <span className="history-dropped">Dropped: {entry.dropped.join(", ")}</span>
                    )}
                    {entry.undoable && (
                      <button
                        type="button"
                        className="ghost small"
                        disabled={busy !== null}
                        onClick={() => undo(entry)}
                      >
                        Undo
                      </button>
                    )}
                  </span>
                  <time dateTime={entry.at}>
                    {new Date(entry.at).toLocaleTimeString(undefined, {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </time>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      {more && (
        <button
          type="button"
          className="secondary history-more"
          disabled={loading}
          onClick={() => setLimit((n) => Math.min(n + HISTORY_PAGE, HISTORY_MAX))}
        >
          {loading ? "Loading…" : "Show more"}
        </button>
      )}
    </Page>
  );
}
