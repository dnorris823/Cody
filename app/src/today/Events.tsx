import { createContext, useContext, useMemo } from "react";
import type { CalendarEvent, CalendarResponse } from "../../shared/types.ts";
import { api } from "../lib/api.ts";
import { readHidden, visibleDays } from "../lib/calendarFilter.ts";
import { useLoad } from "../lib/useLoad.ts";

/** How often to ask again. The server keeps Google's answer for a while, so this is cheap. */
const REFRESH_MS = 5 * 60_000;

/** "6:30" from "6:30 PM to 7:15 PM". Empty for an all-day event. */
export const startOf = (event: Pick<CalendarEvent, "allDay" | "time">): string =>
  event.allDay ? "" : event.time.replace(/ .*/, "");

/** What is still to come: all-day events, and the ones that haven't ended yet. */
export const stillToCome = (events: readonly CalendarEvent[], now: number): CalendarEvent[] =>
  events.filter((e) => e.allDay || Date.parse(e.end) > now);

/** Whether it starts while another one that day is on, so one of you can't be at both. */
export const clashes = (event: CalendarEvent, day: readonly CalendarEvent[]): boolean =>
  event.overlapsWith.some((key) => day.some((e) => e.key === key && e.start <= event.start));

export interface CalendarDays {
  /** Null until Google answers, and when the calendar can't be read. */
  status: CalendarResponse["status"] | null;
  on: (date: string) => CalendarEvent[];
}

/** The events on some days, without the calendars this device hides. */
export function useCalendarDays(from: string | undefined, days: number): CalendarDays {
  const { data } = useLoad(
    async () => (from ? api<CalendarResponse>(`/calendar?from=${from}&days=${days}`) : null),
    { refreshMs: REFRESH_MS, key: `${from} ${days}` },
  );
  return useMemo(() => {
    const shown = data?.status === "ok" ? visibleDays(data.days, data.calendars, readHidden()) : [];
    const byDate = new Map(shown.map((d) => [d.date, d.events]));
    return { status: data?.status ?? null, on: (date) => byDate.get(date) ?? [] };
  }, [data]);
}

/** Opens one event. The page holds it, so any list of events can. */
export const OpenEvent = createContext<(event: CalendarEvent) => void>(() => {});

/** A start time over its calendar's color, then the title. `full` adds when it ends. */
export function EventName({
  event,
  day,
  full = false,
}: {
  event: CalendarEvent;
  day: readonly CalendarEvent[];
  full?: boolean;
}) {
  const start = startOf(event);
  return (
    <span className="event-name">
      {start && (
        <>
          <b style={{ borderColor: event.color }}>{start}</b>{" "}
        </>
      )}
      {event.title}
      {clashes(event, day) && <em className="clash">same time</em>}
      {full && !event.allDay && <small>{event.time}</small>}
    </span>
  );
}

/** Tonight's events over tonight's chores. A tap opens one. */
export function TonightEvents({ calendar, date }: { calendar: CalendarDays; date: string }) {
  const open = useContext(OpenEvent);
  // Google can take a moment. Their line is there from the start, so nothing moves.
  if (calendar.status === null) return <div className="today-events" />;
  const events = calendar.on(date);
  const next = stillToCome(events, Date.now());
  if (next.length === 0) return null;
  return (
    <div className="today-events">
      {next.map((event) => (
        <button key={event.key} type="button" onClick={() => open(event)}>
          <EventName event={event} day={events} />
        </button>
      ))}
    </div>
  );
}
