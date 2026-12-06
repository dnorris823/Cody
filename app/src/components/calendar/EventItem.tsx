// One event, wherever the calendar shows it. Every view renders events through
// this component, so behavior added here reaches the today, week and month
// views at once.

import type { CalendarEvent } from "../../../shared/types.ts";

export function EventItem({
  event,
  titles,
  compact = false,
}: {
  event: CalendarEvent;
  /** Titles by event key, to name the events this one overlaps. */
  titles?: Map<string, string>;
  /** A one-line title for a month cell, instead of a full agenda row. */
  compact?: boolean;
}) {
  if (compact) {
    return (
      <li className="event-chip" style={{ borderLeftColor: event.color }}>
        {event.title}
      </li>
    );
  }

  const clashes = event.overlapsWith.map((key) => titles?.get(key)).filter(Boolean);
  return (
    <li className="event">
      <span className="event-time">{event.time}</span>
      <span className="event-main">
        <span className="event-title">
          {event.title}
          {event.overlapsWith.length > 0 && (
            <span
              className="tag overlap"
              title={clashes.length > 0 ? `Overlaps ${clashes.join(", ")}` : undefined}
            >
              Overlap
            </span>
          )}
        </span>
        <span className="event-calendar">
          <span className="swatch" style={{ background: event.color }} aria-hidden="true" />
          {event.calendar}
        </span>
      </span>
    </li>
  );
}
