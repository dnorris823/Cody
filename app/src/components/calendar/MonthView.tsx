// The month as a grid of whole weeks. Each cell shows up to 3 event titles and
// opens its day in the today view.

import { useContext } from "react";
import { Link } from "react-router";
import { countChoresAndTasks } from "../../../shared/tasks.ts";
import type { CalendarDay } from "../../../shared/types.ts";
import { DayLabels, withoutHolidays } from "../DayLabels.tsx";
import { ChoresContext } from "./CalendarChores.tsx";
import { EventItem } from "./EventItem.tsx";
import { longDate, WEEKDAYS } from "./labels.ts";

const SHOWN = 3;

function cellLabel(day: CalendarDay): string {
  const events = withoutHolidays(day.events);
  const holidays = day.events.filter((e) => e.holiday).map((e) => e.title);
  const count = events.length;
  const parts = [longDate(day.date), ...holidays, count === 1 ? "1 event" : `${count} events`];
  if (events.some((e) => e.overlapsWith.length > 0)) parts.push("has overlaps");
  return parts.join(", ");
}

export function MonthView({
  days,
  month,
  today,
}: {
  days: CalendarDay[];
  /** Any date in the month shown. Days outside it are dimmed. */
  month: string;
  today: string;
}) {
  const inMonth = month.slice(0, 7);
  const chores = useContext(ChoresContext);
  return (
    <section className="month" aria-label="Month">
      <div className="month-head" aria-hidden="true">
        {WEEKDAYS.map((d) => (
          <span key={d} className="month-weekday">
            {d}
          </span>
        ))}
      </div>
      <div className="month-grid">
        {days.map((day) => {
          // Holidays show as labels under the day number, not as events.
          const events = withoutHolidays(day.events);
          const overlap = events.some((e) => e.overlapsWith.length > 0);
          const hidden = events.length - SHOWN;
          const classes = [
            "month-cell",
            day.date.slice(0, 7) !== inMonth && "outside",
            day.date === today && "today",
          ];
          return (
            <Link
              key={day.date}
              className={classes.filter(Boolean).join(" ")}
              to={{ search: `?view=today&date=${day.date}` }}
              aria-label={cellLabel(day)}
            >
              <span className="month-day">
                <span className="month-num">{Number(day.date.slice(8))}</span>
                {overlap && <span className="overlap-dot" title="Overlap" />}
              </span>
              <DayLabels events={day.events} />
              {events.length > 0 && (
                <ul className="month-events">
                  {events.slice(0, SHOWN).map((event) => (
                    <EventItem key={event.key} event={event} compact />
                  ))}
                </ul>
              )}
              {hidden > 0 && <span className="month-more">+{hidden} more</span>}
              {chores && chores.on(day.date).length > 0 && (
                <span className="month-chores">
                  {countChoresAndTasks(chores.on(day.date).map((c) => c.chore))}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
