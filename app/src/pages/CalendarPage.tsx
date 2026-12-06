import type { CalendarDay, CalendarEvent, CalendarResponse } from "../../shared/types.ts";
import { CalendarFilter } from "../components/calendar/CalendarFilter.tsx";
import { Card, Empty, ErrorNote, Page } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { allHidden, useCalendarFilter, visibleDays } from "../lib/calendarFilter.ts";
import { useLoad } from "../lib/useLoad.ts";

const DAYS = 7;
// Events change in Google, not in Cody. The server's cache is also 30 seconds.
const REFRESH_MS = 30_000;

/** "Today", "Tomorrow", or "Wednesday, Dec 9". The date is already the family's. */
function dayLabel(date: string, index: number): string {
  if (index === 0) return "Today";
  if (index === 1) return "Tomorrow";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(new Date(`${date}T12:00:00Z`));
}

function EventRow({ event, titles }: { event: CalendarEvent; titles: Map<string, string> }) {
  const clashes = event.overlapsWith.map((key) => titles.get(key)).filter(Boolean);
  return (
    <li className="event">
      <span className="event-time">{event.time}</span>
      <span className="event-main">
        <span className="event-title">
          {event.title}
          {clashes.length > 0 && (
            <span className="tag overlap" title={`Overlaps ${clashes.join(", ")}`}>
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

function Day({ day, index }: { day: CalendarDay; index: number }) {
  const titles = new Map(day.events.map((e) => [e.key, e.title]));
  const clashes = day.events.filter((e) => e.overlapsWith.length > 0).length;
  return (
    <Card
      title={dayLabel(day.date, index)}
      aside={clashes > 0 ? <span className="tag overlap">{clashes} overlapping</span> : null}
    >
      {day.events.length === 0 ? (
        <Empty>Nothing booked.</Empty>
      ) : (
        <ul className="rows events">
          {day.events.map((event) => (
            <EventRow key={event.key} event={event} titles={titles} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function NotReady({ data }: { data: Exclude<CalendarResponse, { status: "ok" }> }) {
  if (data.status === "unavailable") {
    return (
      <Card title="Google isn't answering">
        <p>Cody couldn't reach Google just now. Try again in a few minutes.</p>
      </Card>
    );
  }
  const lost = data.status === "access-lost";
  return (
    <Card title={lost ? "Cody lost access to Google" : "Not connected yet"}>
      <p>
        {lost
          ? "Google stopped accepting Cody's sign-in. This happens after a password change on Cody's account."
          : "Cody reads the calendars you share with its own Gmail account. It never signs in to yours."}
      </p>
      <p>
        On the computer running Cody, open a terminal in the <code>app</code> folder and run{" "}
        <code>npm run google:auth</code>. Open the link it prints in the browser signed in as Cody.
      </p>
    </Card>
  );
}

export function CalendarPage() {
  const { data, error } = useLoad(() => api<CalendarResponse>(`/calendar?days=${DAYS}`), {
    refreshMs: REFRESH_MS,
  });
  const calendars = data?.status === "ok" ? data.calendars : [];
  const filter = useCalendarFilter(calendars);

  return (
    <Page title="Calendar" intro="The week ahead from every calendar shared with Cody. Read-only.">
      <ErrorNote error={error} />
      {data && data.status !== "ok" && <NotReady data={data} />}
      {data?.status === "ok" && <CalendarFilter calendars={calendars} filter={filter} />}
      {data?.status === "ok" && !allHidden(calendars, filter.hidden) && (
        <div className="stack">
          {visibleDays(data.days, calendars, filter.hidden).map((day, i) => (
            <Day key={day.date} day={day} index={i} />
          ))}
        </div>
      )}
    </Page>
  );
}
