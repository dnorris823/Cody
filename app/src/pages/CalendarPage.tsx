import { useSearchParams } from "react-router";
import {
  addDays,
  CALENDAR_VIEWS,
  type CalendarView,
  isYmd,
  stepDate,
  viewRange,
} from "../../shared/calendarDates.ts";
import type { CalendarInfo, CalendarResponse } from "../../shared/types.ts";
import { ChoresContext, useCalendarChores } from "../components/calendar/CalendarChores.tsx";
import { CalendarFilter } from "../components/calendar/CalendarFilter.tsx";
import {
  EventDetails,
  OpenEventContext,
  useOpenEvent,
} from "../components/calendar/EventDetails.tsx";
import { localToday, longDate, monthLabel, rangeLabel } from "../components/calendar/labels.ts";
import { MonthView } from "../components/calendar/MonthView.tsx";
import { TodayView } from "../components/calendar/TodayView.tsx";
import { WeekView } from "../components/calendar/WeekView.tsx";
import { Icon } from "../components/Icon.tsx";
import { Card, Empty, ErrorNote, Page, TO_HOUSE } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { allHidden, useCalendarFilter, visibleDays } from "../lib/calendarFilter.ts";
import { useLoad } from "../lib/useLoad.ts";

// Events change in Google, not in Cody. The server's cache is also 30 seconds.
const REFRESH_MS = 30_000;

const VIEW_NAMES: Record<CalendarView, string> = { today: "Today", week: "Week", month: "Month" };
const STEP_NAMES: Record<CalendarView, string> = { today: "day", week: "week", month: "month" };

/**
 * The "Chores" chip. Not a Google calendar, so its ID can never clash with one.
 * The theme sets its colour. Google sets every other calendar's.
 */
const CHORES: CalendarInfo = { id: "cody:chores", name: "Chores", color: "var(--calendar-chores)" };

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

function heading(view: CalendarView, date: string, from: string, days: number): string {
  if (view === "today") return longDate(date);
  if (view === "week") return rangeLabel(from, addDays(from, days - 1));
  return monthLabel(date);
}

/** The view and date live in the URL, so reload and the back button keep the place. */
function useCalendarPlace(today: string) {
  const [params, setParams] = useSearchParams();
  const asked = params.get("view");
  const view = CALENDAR_VIEWS.find((v) => v === asked) ?? "week";
  const date = params.get("date") ?? "";
  const place = { view, date: isYmd(date) ? date : today };
  const go = (next: Partial<typeof place>) => setParams({ ...place, ...next });
  return { ...place, go };
}

export function CalendarPage() {
  const today = localToday();
  const { view, date, go } = useCalendarPlace(today);
  const { from, days } = viewRange(view, date);
  const path = `/calendar?from=${from}&days=${days}`;
  const { data, error } = useLoad(() => api<CalendarResponse>(path), {
    refreshMs: REFRESH_MS,
    key: path,
  });
  const calendars = data?.status === "ok" ? data.calendars : [];
  // Chores get a chip of their own, next to the shared calendars.
  const chips = data?.status === "ok" ? [...calendars, CHORES] : [];
  const filter = useCalendarFilter(chips);
  const chores = useCalendarChores(days, from);
  const showChores = !filter.hidden.has(CHORES.id);

  // Until the new range arrives, show nothing rather than the old range under a new heading.
  const shown =
    data?.status === "ok" && data.days[0]?.date === from && data.days.length === days
      ? data.days
      : undefined;
  // Hidden calendars leave every view, and so do overlaps with their events.
  const visible =
    shown && !allHidden(chips, filter.hidden)
      ? visibleDays(shown, calendars, filter.hidden)
      : undefined;
  const showsToday = from <= today && today < addDays(from, days);
  const { openKey, open, close } = useOpenEvent();
  const preview = shown?.flatMap((d) => d.events).find((e) => e.key === openKey);
  const step = STEP_NAMES[view];

  return (
    <Page
      title="Calendar"
      back={TO_HOUSE}
      intro="Every calendar shared with Cody. Read-only."
      actions={
        <fieldset className="segmented">
          <legend className="sr-only">Show</legend>
          {CALENDAR_VIEWS.map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => go({ view: v })}>
              {VIEW_NAMES[v]}
            </button>
          ))}
        </fieldset>
      }
    >
      <nav className="cal-nav" aria-label="Move through the calendar">
        <button
          type="button"
          className="ghost icon-button"
          aria-label={`Previous ${step}`}
          onClick={() => go({ date: stepDate(view, date, -1) })}
        >
          <Icon name="back" />
        </button>
        <button
          type="button"
          className="ghost icon-button"
          aria-label={`Next ${step}`}
          onClick={() => go({ date: stepDate(view, date, 1) })}
        >
          <Icon name="forward" />
        </button>
        <h2 aria-live="polite">{heading(view, date, from, days)}</h2>
        <button
          type="button"
          className="pill"
          disabled={showsToday && (view !== "today" || date === today)}
          onClick={() => go({ date: today })}
        >
          Today
        </button>
      </nav>
      <ErrorNote error={error ?? chores.error} />
      {data && data.status !== "ok" && <NotReady data={data} />}
      {data?.status === "ok" && !shown && <Empty>Loading...</Empty>}
      {shown && <CalendarFilter calendars={chips} filter={filter} />}
      <ChoresContext value={showChores ? chores : null}>
        <OpenEventContext value={open}>
          {visible && view === "today" && visible[0] && (
            <TodayView day={visible[0]} today={today} />
          )}
          {visible && view === "week" && <WeekView days={visible} today={today} />}
          {visible && view === "month" && <MonthView days={visible} month={date} today={today} />}
        </OpenEventContext>
      </ChoresContext>
      {openKey && <EventDetails eventKey={openKey} preview={preview} onClose={close} />}
    </Page>
  );
}
