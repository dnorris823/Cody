// What the list shows on this device: the view, what somebody changed in it, and what the
// rows say. It is a convenience and not family data, so it stays in this browser.

import { useState } from "react";
import { EVERYTHING, type ListFilters } from "../../shared/listView.ts";

/** What a row can say besides its name. */
export interface RowsShow {
  area: boolean;
  minutes: boolean;
  who: boolean;
  last: boolean;
  points: boolean;
}

export interface KeptList {
  /** One of the ids in views.ts. */
  view: string;
  /** What differs from that view. */
  changes: Partial<ListFilters>;
  rows: RowsShow;
  /** A computer has room for more. */
  wideRows: RowsShow;
}

const FIRST: KeptList = {
  view: "all",
  changes: {},
  rows: { area: false, minutes: true, who: true, last: false, points: true },
  wideRows: { area: true, minutes: true, who: true, last: true, points: true },
};

const keyFor = (userId: number) => `cody.list.${userId}`;

/** Only what this version knows, so an old or a broken entry can't break the page. */
export function readKept(raw: string | null): KeptList {
  try {
    const kept = JSON.parse(raw ?? "null") as Partial<KeptList> | null;
    const changes = Object.entries(kept?.changes ?? {}).filter(([key]) => key in EVERYTHING);
    return {
      view: typeof kept?.view === "string" ? kept.view : FIRST.view,
      changes: Object.fromEntries(changes),
      rows: { ...FIRST.rows, ...kept?.rows },
      wideRows: { ...FIRST.wideRows, ...kept?.wideRows },
    };
  } catch {
    return FIRST;
  }
}

export function useKept(userId: number): [KeptList, (patch: Partial<KeptList>) => void] {
  const [kept, setKept] = useState(() => {
    try {
      return readKept(localStorage.getItem(keyFor(userId)));
    } catch {
      return FIRST;
    }
  });
  const keep = (patch: Partial<KeptList>) =>
    setKept((was) => {
      const next = { ...was, ...patch };
      try {
        localStorage.setItem(keyFor(userId), JSON.stringify(next));
      } catch {
        // Private browsing. It lasts until the page reloads.
      }
      return next;
    });
  return [kept, keep];
}
