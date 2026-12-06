import type { CSSProperties } from "react";
import type { CalendarInfo } from "../../../shared/types.ts";
import { allHidden, type CalendarFilter as Filter } from "../../lib/calendarFilter.ts";
import { Card } from "../ui.tsx";

/**
 * One chip per shared calendar. A pressed chip shows that calendar's events.
 * When every calendar is hidden, a note says so and offers "Show all".
 */
export function CalendarFilter({
  calendars,
  filter,
}: {
  calendars: CalendarInfo[];
  filter: Filter;
}) {
  if (calendars.length === 0) return null;
  return (
    <>
      <fieldset className="calendar-chips">
        <legend className="sr-only">Calendars to show</legend>
        {calendars.map((cal) => (
          <button
            key={cal.id}
            type="button"
            className="calendar-chip"
            style={{ "--cal": cal.color } as CSSProperties}
            aria-pressed={!filter.hidden.has(cal.id)}
            onClick={() => filter.toggle(cal.id)}
          >
            <span className="swatch" aria-hidden="true" />
            {cal.name}
          </button>
        ))}
      </fieldset>
      {allHidden(calendars, filter.hidden) && (
        <Card title="Every calendar is hidden">
          <p>Tap a calendar above to show its events again.</p>
          <div className="button-row">
            <button type="button" className="primary" onClick={filter.showAll}>
              Show all
            </button>
          </div>
        </Card>
      )}
    </>
  );
}
