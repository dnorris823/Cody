// Chores on the Calendar page, under each day's events.
//
// Weekly, every-N-days and one-time chores show on the days they fall due. Daily chores
// would fill every day, so only today shows them, as one line.

import { createContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { CalendarChore, CalendarChores, ChoreDay } from "../../../shared/types.ts";
import { api, notifyChanged } from "../../lib/api.ts";
import { useSession } from "../../lib/session.tsx";
import { useLoad } from "../../lib/useLoad.ts";
import { Person } from "../ui.tsx";
import { markDone } from "../WelcomeBack.tsx";

export interface LoadedChores {
  /** Today in the family's timezone, once loaded. */
  today: string | null;
  /** The chores due on a date, or none. */
  on: (date: string) => CalendarChore[];
  /** Daily chores still to do today. */
  dailyDue: number;
  error: string | null;
}

/**
 * Chores for `days` days from `from`, or from today. Loads again after any
 * change in Cody, such as a chore marked done here or on the Chores page.
 */
export function useCalendarChores(days: number, from?: string): LoadedChores {
  const path = `/calendar/chores?days=${days}${from ? `&from=${from}` : ""}`;
  const { data, error, reload } = useLoad(() => api<CalendarChores>(path));
  const loaded = useRef(path);
  useEffect(() => {
    if (loaded.current === path) return;
    loaded.current = path;
    reload();
  }, [path, reload]);

  const byDate = new Map<string, ChoreDay>((data?.days ?? []).map((d) => [d.date, d]));
  return {
    today: data?.today ?? null,
    on: (date) => byDate.get(date)?.chores ?? [],
    dailyDue: data?.dailyDue ?? 0,
    error,
  };
}

/** The chores for the days on screen, or null when the "Chores" chip is off. */
export const ChoresContext = createContext<LoadedChores | null>(null);

/** "1 chore" or "3 chores". For a month cell, where chores are counted apart from events. */
export function choreCount(count: number): string {
  return `${count} ${count === 1 ? "chore" : "chores"}`;
}

/** The chores due on one day. Renders nothing on a day without any. */
export function DayChores({ chores }: { chores: CalendarChore[] }) {
  if (chores.length === 0) return null;
  return (
    <ul className="cal-chores" aria-label="Chores">
      {chores.map((c) => (
        <CalendarChoreRow key={c.chore.id} item={c} />
      ))}
    </ul>
  );
}

/** Today's daily chores, as one line that opens the Chores page. */
export function DailyChores({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <p className="cal-daily">
      <Link to="/chores">
        {count} daily {count === 1 ? "chore" : "chores"} to do
      </Link>
    </p>
  );
}

/** One chore. Tapping it marks it done, the same way the Chores page does. */
function CalendarChoreRow({ item }: { item: CalendarChore }) {
  const { chore, overdue } = item;
  const { userById } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function done() {
    setBusy(true);
    setError(null);
    try {
      await markDone(chore.id);
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li>
      <button type="button" className="cal-chore" onClick={done} disabled={busy} title="Mark done">
        <span className="sr-only">Mark done: </span>
        <span className="check cal-check">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5 9.5 17 19 7.5" />
          </svg>
        </span>
        <span className="chore-main">
          <span className="chore-title">
            {chore.title}
            {overdue && <span className="tag">Carried over</span>}
          </span>
          <span className="chore-meta">
            <Person user={userById(chore.effectiveAssigneeId)} size="sm" />
          </span>
        </span>
      </button>
      {error && <span className="error small">{error}</span>}
    </li>
  );
}
