import { useState } from "react";
import { addDays, monthGrid, monthStart } from "../../shared/calendarDates.ts";
import type { PlanCard, Week } from "../../shared/types.ts";
import { WEEKDAYS } from "../components/calendar/labels.ts";
import { Icon } from "../components/Icon.tsx";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { AddTo, DayEvents, DayRows, roundsByDay } from "./DaysAhead.tsx";
import { useCalendarDays } from "./Events.tsx";
import { dayParts } from "./words.ts";

const MS = 86_400_000;
const between = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / MS);

/**
 * The month under the line, with a dot for each event. The chosen day opens under it. It
 * starts at this month, because nothing that is over needs doing.
 */
export function Month({
  today,
  chosen,
  onPick,
  plans,
  titles = false,
}: {
  today: string;
  chosen: string;
  onPick: (date: string) => void;
  plans: readonly PlanCard[];
  /** Name the events in each day, where there is room for it. */
  titles?: boolean;
}) {
  const [ahead, setAhead] = useState(0);
  const first = monthStart(today, ahead);
  const { from, weeks } = monthGrid(first);
  const calendar = useCalendarDays(from, weeks * 7);
  // As many days as the grid shows, today being the first.
  const length = Math.min(200, Math.max(7, between(today, addDays(from, weeks * 7 - 1)) + 1));
  const { data: week } = useLoad(() => api<Week>(`/week?days=${length}`), { key: String(length) });
  const rounds = week ? (roundsByDay(week).get(chosen) ?? []) : [];
  const long = dayParts(chosen);
  const events = calendar.on(chosen);
  return (
    <>
      <div className={titles ? "ahead-month with-titles" : "ahead-month"}>
        <div className="ahead-title">
          <button
            type="button"
            disabled={ahead === 0}
            aria-label="The month before"
            onClick={() => setAhead(ahead - 1)}
          >
            <Icon name="back" />
          </button>
          <h2>
            {new Date(`${first}T12:00:00Z`).toLocaleDateString("en-US", {
              month: "long",
              year: first.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
              timeZone: "UTC",
            })}
          </h2>
          <button
            type="button"
            disabled={ahead >= 5}
            aria-label="The next month"
            onClick={() => setAhead(ahead + 1)}
          >
            <Icon name="forward" />
          </button>
        </div>
        <div className="ahead-week" aria-hidden="true">
          {WEEKDAYS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="ahead-days">
          {Array.from({ length: weeks * 7 }, (_, n) => addDays(from, n)).map((date) => {
            const own = calendar.on(date);
            const plan = plans.find((p) => date >= p.plan.eventOn && date <= p.plan.endsOn);
            const { weekday, date: name } = dayParts(date);
            const state = [
              date.slice(0, 7) !== first.slice(0, 7) && "outside",
              date < today && "past",
              date === today && "today-cell",
              plan && "planned",
            ];
            const says = [`${weekday}, ${name}`, plan?.plan.title, ...own.map((e) => e.title)];
            return (
              <button
                key={date}
                type="button"
                className={state.filter(Boolean).join(" ")}
                aria-pressed={date === chosen}
                aria-label={says.filter(Boolean).join(", ")}
                onClick={() => onPick(date)}
              >
                <b>{Number(date.slice(8))}</b>
                {titles ? (
                  <span className="titles" aria-hidden="true">
                    {own.slice(0, own.length > 3 ? 2 : 3).map((e) => (
                      <span key={e.key} style={{ borderColor: e.color }}>
                        {e.title}
                      </span>
                    ))}
                    {own.length > 3 && <span>{own.length - 2} more</span>}
                  </span>
                ) : (
                  <span className="dots" aria-hidden="true">
                    {own.slice(0, 3).map((e) => (
                      <i key={e.key} style={{ background: e.color }} />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <section className="day open">
        <h3 className="ahead-chosen">
          {long.weekday}, {long.date}
        </h3>
        <div className="day-inside">
          <DayEvents calendar={calendar} date={chosen} />
          {chosen > today && <DayRows rounds={rounds} />}
          {chosen === today && <p className="days-note">Tonight's chores are at the top.</p>}
          {chosen !== today && rounds.length + events.length === 0 && (
            <p className="days-note">Nothing on this day.</p>
          )}
          {chosen >= today && <AddTo date={chosen} />}
        </div>
      </section>
    </>
  );
}
