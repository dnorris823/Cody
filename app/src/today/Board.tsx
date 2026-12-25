import { useContext } from "react";
import type { Week } from "../../shared/types.ts";
import { useSession } from "../lib/session.tsx";
import type { Dinners } from "../meals/useDinners.ts";
import { SmallPrint } from "../themes/SmallPrint.tsx";
import { AddTo, byPerson, DayDinner, roundsByDay } from "./DaysAhead.tsx";
import { type CalendarDays, EventName, OpenEvent } from "./Events.tsx";
import { Face } from "./parts.tsx";
import { useToday } from "./TodayContext.tsx";
import { dragProps, dropProps } from "./useDrag.ts";

/**
 * The week on a computer: each day hangs under its part of the line, with every event and
 * every name. A chore can be dragged to another day, and a click opens its card.
 */
export function Board({
  week,
  calendar,
  dinners,
  chosen,
}: {
  week: Week;
  calendar: CalendarDays;
  dinners: Dinners;
  chosen: string;
}) {
  const { me, users } = useSession();
  const { open } = useToday();
  const openEvent = useContext(OpenEvent);
  const rounds = roundsByDay(week);
  const ids = users.map((u) => u.id);
  return (
    <div className="board">
      {week.days.map(({ date }, n) => {
        const events = calendar.on(date);
        const dinner = dinners.on(date);
        return (
          <section
            key={date}
            className={date === chosen ? "board-day on" : "board-day"}
            aria-label={date}
            {...dropProps({ kind: "day", date })}
          >
            {events.map((e) => (
              <button
                key={e.key}
                type="button"
                className="board-event"
                onClick={() => openEvent(e)}
              >
                <EventName event={e} day={events} />
              </button>
            ))}
            {dinner && <DayDinner name={dinner.name} />}
            {n === 0 ? (
              <p className="muted small">Tonight's chores are above.</p>
            ) : (
              byPerson(rounds.get(date) ?? [], me.id, ids).map(({ whoId, rounds: theirs }) => (
                <div key={whoId ?? "nobody"} className="board-whose">
                  <Face id={whoId} small />
                  <div>
                    {theirs.map(({ chore, next }) => (
                      <button
                        key={chore.id}
                        type="button"
                        className="board-chore"
                        onClick={() => open({ kind: "chore", id: chore.id })}
                        // Only the next round can move. The ones after it follow from it.
                        {...(next ? dragProps(chore.id) : {})}
                      >
                        {chore.title}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
            {n > 0 && events.length + (rounds.get(date)?.length ?? 0) === 0 && !dinner && (
              <SmallPrint name="day" n={n} />
            )}
            <AddTo date={date} short />
          </section>
        );
      })}
    </div>
  );
}
