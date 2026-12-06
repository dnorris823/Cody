// Which shared calendars the Calendar page hides, on this device only.
//
// The choice lives in localStorage, not the database. Google calendar IDs are
// often email addresses, and the database goes into the backups. The list
// holds the hidden calendars, so a calendar shared with Cody later shows.

import { useCallback, useState } from "react";
import type { CalendarDay, CalendarEvent, CalendarInfo } from "../../shared/types.ts";

export const HIDDEN_KEY = "cody-hidden-calendars";

/** The hidden calendar IDs saved on this device. Empty if storage is blocked or garbled. */
export function readHidden(): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]");
    if (!Array.isArray(saved)) return new Set();
    return new Set(saved.filter((id): id is string => typeof id === "string"));
  } catch {
    return new Set();
  }
}

export function writeHidden(hidden: Set<string>): void {
  try {
    if (hidden.size === 0) localStorage.removeItem(HIDDEN_KEY);
    else localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden]));
  } catch {
    // Private browsing. The choice lasts until the page reloads.
  }
}

/**
 * Hide or show one calendar. Calendars no longer shared with Cody drop out,
 * so a calendar shared again later shows by default.
 */
export function toggled(hidden: Set<string>, id: string, calendars: CalendarInfo[]): Set<string> {
  const next = new Set(calendars.map((c) => c.id).filter((c) => hidden.has(c)));
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** True when there are calendars and the person hid every one of them. */
export function allHidden(calendars: CalendarInfo[], hidden: Set<string>): boolean {
  return calendars.length > 0 && calendars.every((c) => hidden.has(c.id));
}

/**
 * The days with hidden calendars' events taken out.
 *
 * An event on several calendars stays while any of them shows, and moves
 * under the first one that does. Overlap warnings keep only visible events:
 * the server's pairs are already pairwise, so dropping hidden keys is the
 * same as finding overlaps among the visible events again.
 */
export function visibleDays(
  days: CalendarDay[],
  calendars: CalendarInfo[],
  hidden: Set<string>,
): CalendarDay[] {
  if (hidden.size === 0) return days;
  const byId = new Map(calendars.map((c) => [c.id, c]));

  const shown = new Map<string, CalendarEvent>();
  for (const day of days) {
    for (const event of day.events) {
      if (shown.has(event.key)) continue;
      const showUnder = event.calendarIds.find((id) => !hidden.has(id));
      if (showUnder === undefined) continue;
      const cal = byId.get(showUnder);
      shown.set(
        event.key,
        showUnder === event.calendarIds[0] || !cal
          ? event
          : { ...event, calendar: cal.name, color: cal.color },
      );
    }
  }

  return days.map((day) => ({
    ...day,
    events: day.events.flatMap((event) => {
      const kept = shown.get(event.key);
      if (!kept) return [];
      return [{ ...kept, overlapsWith: kept.overlapsWith.filter((key) => shown.has(key)) }];
    }),
  }));
}

export interface CalendarFilter {
  hidden: Set<string>;
  toggle: (id: string) => void;
  showAll: () => void;
}

/** The hidden calendars for this device, saved as they change. */
export function useCalendarFilter(calendars: CalendarInfo[]): CalendarFilter {
  const [hidden, setHidden] = useState(readHidden);

  const toggle = useCallback(
    (id: string) => {
      const next = toggled(hidden, id, calendars);
      writeHidden(next);
      setHidden(next);
    },
    [hidden, calendars],
  );

  const showAll = useCallback(() => {
    writeHidden(new Set());
    setHidden(new Set());
  }, []);

  return { hidden, toggle, showAll };
}
