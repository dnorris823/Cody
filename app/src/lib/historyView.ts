// The History page's filters and sort, saved on this device like the chores
// list, so the page opens the way the person left it. The search words are not
// saved: they are for one look.

import { useState } from "react";
import {
  DEFAULT_HISTORY_QUERY,
  HISTORY_GROUPS,
  type HistoryQuery,
  ORDER_LABEL,
  SOURCE_LABEL,
  WHEN_LABEL,
} from "../../shared/history.ts";

export const HISTORY_VIEW_KEY = "cody-history-view";

type Saved = Omit<HistoryQuery, "search">;

function isSaved(value: unknown): value is Saved {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    (v.who === "everyone" || typeof v.who === "number") &&
    typeof v.source === "string" &&
    v.source in SOURCE_LABEL &&
    typeof v.what === "string" &&
    (v.what === "all" || v.what in HISTORY_GROUPS) &&
    typeof v.when === "string" &&
    v.when in WHEN_LABEL &&
    typeof v.order === "string" &&
    v.order in ORDER_LABEL
  );
}

/** The saved filters, or the defaults if there are none or storage is blocked. */
export function readHistoryView(): HistoryQuery {
  try {
    const raw = localStorage.getItem(HISTORY_VIEW_KEY);
    const parsed: unknown = raw === null ? null : JSON.parse(raw);
    return isSaved(parsed) ? { ...parsed, search: "" } : DEFAULT_HISTORY_QUERY;
  } catch {
    return DEFAULT_HISTORY_QUERY;
  }
}

export function writeHistoryView({ search: _search, ...saved }: HistoryQuery): void {
  try {
    localStorage.setItem(HISTORY_VIEW_KEY, JSON.stringify(saved));
  } catch {
    // Private browsing. The filters last until the page reloads.
  }
}

/** True when any filter narrows the list, so the page can offer to clear them. */
export function isFiltered(query: HistoryQuery): boolean {
  return (
    query.who !== DEFAULT_HISTORY_QUERY.who ||
    query.source !== DEFAULT_HISTORY_QUERY.source ||
    query.what !== DEFAULT_HISTORY_QUERY.what ||
    query.when !== DEFAULT_HISTORY_QUERY.when ||
    query.search.trim() !== ""
  );
}

/**
 * The filters for this device, saved on every change. A saved "Perks and points"
 * filter counts as Everything for a person who has points off now.
 */
export function useHistoryView(
  showPoints: boolean,
): [HistoryQuery, (patch: Partial<HistoryQuery>) => void] {
  const [query, setQuery] = useState<HistoryQuery>(readHistoryView);
  function change(patch: Partial<HistoryQuery>) {
    setQuery((current) => {
      const next = { ...current, ...patch };
      writeHistoryView(next);
      return next;
    });
  }
  const usable = showPoints || query.what !== "perks";
  return [usable ? query : { ...query, what: "all" }, change];
}
