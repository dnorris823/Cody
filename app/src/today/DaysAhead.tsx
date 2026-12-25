import { type ReactNode, useContext, useState } from "react";
import type { Chore, Week, WeekDay, WeekRound } from "../../shared/types.ts";
import { Icon } from "../components/Icon.tsx";
import { openAdd } from "../lib/addBox.ts";
import { useSession } from "../lib/session.tsx";
import type { Dinners } from "../meals/useDinners.ts";
import { type CalendarDays, EventName, OpenEvent } from "./Events.tsx";
import { Face } from "./parts.tsx";
import { Row } from "./Row.tsx";
import { dayParts, shortParts } from "./words.ts";

/** One round on a day, and whether it is the chore's next one. Only that one can be ticked. */
interface Round extends WeekRound {
  chore: Chore;
  next: boolean;
}

/** The rounds on each day, with their chores. */
export function roundsByDay(week: Week): Map<string, Round[]> {
  const byId = new Map(week.chores.map((c) => [c.id, c]));
  const seen = new Set<number>();
  return new Map(
    week.days.map((day: WeekDay) => [
      day.date,
      day.rounds.flatMap((round) => {
        const chore = byId.get(round.choreId);
        if (!chore) return [];
        const next = !seen.has(chore.id);
        seen.add(chore.id);
        return [{ ...round, chore, next }];
      }),
    ]),
  );
}

/** Yours first, then each other person's, then what nobody has. */
export function byPerson(
  rounds: readonly Round[],
  meId: number,
  userIds: readonly number[],
): Array<{ whoId: number | null; rounds: Round[] }> {
  const order = [meId, ...userIds.filter((id) => id !== meId), null];
  return order
    .map((whoId) => ({ whoId, rounds: rounds.filter((r) => r.whoId === whoId) }))
    .filter((group) => group.rounds.length > 0);
}

/** Everyone's chores on one day, a group for each person. */
export function DayRows({ rounds }: { rounds: readonly Round[] }) {
  const { me, users } = useSession();
  return byPerson(
    rounds,
    me.id,
    users.map((u) => u.id),
  ).map(({ whoId, rounds: theirs }) => (
    <div key={whoId ?? "nobody"} className="whose">
      <Face id={whoId} small />
      <ul className="rows">
        {theirs.map(({ chore, next }) => (
          <Row key={chore.id} chore={chore} minutes={whoId === me.id} later={!next} />
        ))}
      </ul>
    </div>
  ));
}

const SHOW_KEY = "cody.today.showChores";

/** Whether the days ahead name everyone's chores. Each person keeps it on their device. */
function useShowChores(meId: number): [boolean, (on: boolean) => void] {
  const key = `${SHOW_KEY}.${meId}`;
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  });
  return [
    on,
    (next) => {
      try {
        localStorage.setItem(key, next ? "1" : "0");
      } catch {
        // Private browsing. The choice lasts until the page reloads.
      }
      setOn(next);
    },
  ];
}

/** The six days after today. They show only events until someone opens one. */
export function DaysAhead({
  week,
  calendar,
  dinners,
  open,
  onFold,
}: {
  week: Week;
  calendar: CalendarDays;
  dinners: Dinners;
  /** The days that are open. */
  open: ReadonlySet<string>;
  onFold: (date: string) => void;
}) {
  const { me, users } = useSession();
  const [showAll, setShowAll] = useShowChores(me.id);
  const rounds = roundsByDay(week);
  const connected = calendar.status === "ok" || calendar.status === null;
  return (
    <>
      {!connected && (
        <p className="days-note">
          {calendar.status === "unavailable"
            ? "Google Calendar isn't answering right now, so these are only chores."
            : "No calendar is connected, so these are only chores."}
        </p>
      )}
      {week.days.slice(1).map(({ date }) => (
        <DayBlock
          key={date}
          date={date}
          open={open.has(date)}
          onFold={() => onFold(date)}
          calendar={calendar}
          dinner={dinners.on(date)?.name ?? null}
          rounds={rounds.get(date) ?? []}
          // Without events, a day has nothing else to say.
          names={showAll || !connected}
        />
      ))}
      {connected && (
        <button
          type="button"
          className="today-link days-switch"
          onClick={() => setShowAll(!showAll)}
        >
          {showAll
            ? "Show only events"
            : `Show ${users.length > 1 ? "everyone's" : "your"} chores too`}
        </button>
      )}
    </>
  );
}

function DayBlock({
  date,
  open,
  onFold,
  calendar,
  dinner,
  rounds,
  names,
}: {
  date: string;
  open: boolean;
  onFold: () => void;
  calendar: CalendarDays;
  dinner: string | null;
  rounds: readonly Round[];
  /** Name the chores on a line for each person, though the day is closed. */
  names: boolean;
}) {
  const { weekday, date: number } = shortParts(date);
  const events = calendar.on(date);
  const long = dayParts(date);
  let inside: ReactNode = null;
  if (open) {
    inside = (
      <div className="day-inside">
        <DayEvents calendar={calendar} date={date} />
        {dinner && <DayDinner name={dinner} />}
        <DayRows rounds={rounds} />
        {rounds.length + events.length === 0 && <p className="days-note">Nothing yet.</p>}
        <AddTo date={date} />
      </div>
    );
  } else if (names) inside = <WhoLines rounds={rounds} />;
  return (
    <section className={open ? "day open" : "day"} id={`day-${date}`}>
      <button type="button" className="day-head" aria-expanded={open} onClick={onFold}>
        <span className="day-name">
          <b>{weekday}</b>
          <small>{number}</small>
        </span>
        <span className="day-events">
          {open ? (
            <span className="day-long">
              {long.weekday}, {long.date}
            </span>
          ) : events.length > 0 ? (
            events.map((e) => <EventName key={e.key} event={e} day={events} />)
          ) : (
            !dinner && (
              <span className="muted">
                {calendar.status === "ok" ? "Nothing on the calendar" : ""}
              </span>
            )
          )}
          {!open && dinner && <DayDinner name={dinner} />}
        </span>
      </button>
      {inside}
    </section>
  );
}

/** What is planned for dinner on a day. */
export function DayDinner({ name }: { name: string }) {
  return (
    <span className="day-dinner">
      <Icon name="meals" size={16} />
      <span className="sr-only">Dinner: </span>
      {name}
    </span>
  );
}

/** Opens the Add box with this day filled in. `short` is only the sign, for a narrow column. */
export function AddTo({ date, short = false }: { date: string; short?: boolean }) {
  const { weekday, date: long } = dayParts(date);
  return (
    <button
      type="button"
      className="today-link add-to"
      aria-label={`Add to ${weekday}, ${long}`}
      onClick={() => openAdd({ dueOn: date })}
    >
      <Icon name="plus" size={18} />
      {!short && `Add to ${weekday}`}
    </button>
  );
}

/** A day's events, one on each line, with when they end. A tap opens one. */
export function DayEvents({ calendar, date }: { calendar: CalendarDays; date: string }) {
  const openEvent = useContext(OpenEvent);
  const events = calendar.on(date);
  if (events.length === 0) return null;
  return (
    <div className="day-full">
      {events.map((e) => (
        <button key={e.key} type="button" onClick={() => openEvent(e)}>
          <EventName event={e} day={events} full />
        </button>
      ))}
    </div>
  );
}

function WhoLines({ rounds }: { rounds: readonly Round[] }) {
  const { me, users } = useSession();
  const groups = byPerson(
    rounds,
    me.id,
    users.map((u) => u.id),
  );
  if (groups.length === 0) return null;
  return (
    <div className="who-lines">
      {groups.map(({ whoId, rounds: theirs }) => (
        <div key={whoId ?? "nobody"}>
          <Face id={whoId} small />
          <span>{theirs.map((r) => r.chore.title).join(", ")}</span>
        </div>
      ))}
    </div>
  );
}
