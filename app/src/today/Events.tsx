import { useState } from "react";
import type { CalendarEvent, CalendarResponse } from "../../shared/types.ts";
import { EventDetails } from "../components/calendar/EventDetails.tsx";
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

/** Tonight's events over tonight's chores. A tap opens one. */
export function TonightEvents({ date }: { date: string }) {
  const { data } = useLoad(() => api<CalendarResponse>(`/calendar?from=${date}&days=1`), {
    refreshMs: REFRESH_MS,
    key: date,
  });
  const [opened, setOpened] = useState<CalendarEvent | null>(null);
  if (data?.status !== "ok") return null;
  const [day] = visibleDays(data.days, data.calendars, readHidden());
  const events = stillToCome(day?.events ?? [], Date.now());
  if (events.length === 0) return null;
  return (
    <div className="today-events">
      {events.map((event) => (
        <button key={event.key} type="button" onClick={() => setOpened(event)}>
          {startOf(event) && <b style={{ borderColor: event.color }}>{startOf(event)}</b>}
          {event.title}
        </button>
      ))}
      {opened && (
        <EventDetails eventKey={opened.key} preview={opened} onClose={() => setOpened(null)} />
      )}
    </div>
  );
}
