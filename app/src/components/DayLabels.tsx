// Holidays and no-school days, shown as labels on a day rather than as events.
// The server sets `holiday` from the calendar each event came from.

import type { CalendarEvent } from "../../shared/types.ts";

/** A day's events without its holidays, for the event list. */
export function withoutHolidays(events: CalendarEvent[]): CalendarEvent[] {
  return events.filter((e) => !e.holiday);
}

/** The day's holiday names. Renders nothing on an ordinary day. */
export function DayLabels({ events }: { events: CalendarEvent[] }) {
  const labels = events.filter((e) => e.holiday);
  if (labels.length === 0) return null;
  return (
    <p className="day-labels">
      {labels.map((e) => (
        <span key={e.key} className="day-label" title={e.calendar}>
          <span className="swatch" style={{ background: e.color }} aria-hidden="true" />
          {e.title}
        </span>
      ))}
    </p>
  );
}
