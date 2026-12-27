// The cards on today's brief. They are the app's own parts, so a tick, a dinner and a grocery
// go the same way as on Today, with the same history and the same undo. Everything here needs
// the `Evening` around it.

import { type ReactNode, useContext, useEffect, useState } from "react";
import { Link } from "react-router";
import type {
  BriefCard,
  CardChore,
  CardDay,
  CardEvent,
  CardPlan,
} from "../../shared/briefBlocks.ts";
import { type Forecast, forecastInTime } from "../../shared/forecast.ts";
import { isOpen, type NewOp, named } from "../../shared/groceries.ts";
import { briefWeather } from "../../shared/skyWords.ts";
import type { CalendarEvent } from "../../shared/types.ts";
import { ChoreName } from "../components/ChoreName.tsx";
import { AddGroceries } from "../groceries/AddGroceries.tsx";
import { useSay } from "../groceries/say.ts";
import { api } from "../lib/api.ts";
import { familyZone } from "../lib/connection.ts";
import { useGroceries } from "../lib/groceries.ts";
import { useLoad } from "../lib/useLoad.ts";
import { DinnerLine } from "../meals/Tonight.tsx";
import { useDinners } from "../meals/useDinners.ts";
import { clashes, OpenEvent, useCalendarDays } from "../today/Events.tsx";
import { Row, rowsOf } from "../today/Row.tsx";
import { useToday } from "../today/TodayContext.tsx";
import { TimeButton } from "../today/TonightList.tsx";
import "../groceries/groceries.css";
import { Chores, Credit, Inside } from "./Cards.tsx";
import { Countdown, DayTimeline, WeatherHours, WeekGlance } from "./visuals.tsx";

/** The time, again every minute. */
function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const toCard = (e: CalendarEvent, day: readonly CalendarEvent[]): CardEvent => ({
  ...e,
  clash: clashes(e, day),
});

function LiveEvents({ card }: { card: Extract<BriefCard, { is: "events" | "tomorrow" }> }) {
  const zone = familyZone();
  const now = useNow();
  const today = useToday().evening.date;
  const open = useContext(OpenEvent);
  const week = card.is === "events" && card.kind === "weekly";
  const calendar = useCalendarDays(card.date, week ? 7 : 1);
  const was =
    card.is === "events" ? card.days : card.events && [{ date: card.date, events: card.events }];
  // Until Google answers, and when it can't, the card says what it said this morning.
  if (calendar.status !== "ok") {
    return was === null ? (
      <p className="muted">The calendar couldn't be read.</p>
    ) : week ? (
      <WeekGlance days={was} zone={zone} today={today} />
    ) : (
      was[0] && <DayTimeline day={was[0]} zone={zone} now={now} />
    );
  }
  const dates = was?.map((d) => d.date) ?? [card.date];
  const found = dates.flatMap((date) => calendar.on(date));
  const days = dates.map(
    (date): CardDay => ({
      date,
      events: calendar.on(date).map((e) => toCard(e, calendar.on(date))),
    }),
  );
  const onOpen = (key: string) => {
    const event = found.find((e) => e.key === key);
    if (event) open(event);
  };
  if (found.length === 0) return <p className="muted">Nothing on the calendar.</p>;
  const [first] = days;
  return week ? (
    <WeekGlance days={days} zone={zone} today={today} onOpen={onOpen} />
  ) : (
    first && <DayTimeline day={first} zone={zone} now={now} onOpen={onOpen} />
  );
}

/** Tonight's list, as Today has it. A tick here is a tick there. */
function LiveChores() {
  const { chores, list } = useToday().evening;
  const mine = rowsOf(chores, list);
  if (mine.length === 0) return <p className="muted">Nothing on your list tonight.</p>;
  return (
    <>
      <ul className="rows">
        {mine.map(({ item, chore }) => (
          <Row key={chore.id} chore={chore} why={item.why} done={item.done !== null} />
        ))}
      </ul>
      <p className="brief-more">
        <TimeButton />
        <Link to="/">All of tonight</Link>
      </p>
    </>
  );
}

const choreLink = (c: CardChore) => (
  <ChoreName id={c.id} className="brief-link">
    {c.title}
  </ChoreName>
);

/** How often to ask for the hours. The server keeps each answer for half an hour. */
const ASK_MS = 15 * 60_000;

/** The hours in the family's town, never the device's place. An old forecast is gone. */
function LiveWeather() {
  const now = useNow();
  const zone = familyZone() ?? "UTC";
  const { data, loading } = useLoad(() => api<{ forecast: Forecast | null }>("/weather/hours"), {
    refreshMs: ASK_MS,
  });
  const forecast = data?.forecast ? forecastInTime(data.forecast, now, zone) : null;
  const said = data?.forecast && briefWeather(data.forecast, now, zone);
  if (!forecast || !said) {
    return (
      <p className="muted">{loading && !data ? "Looking..." : "There is no forecast just now."}</p>
    );
  }
  return (
    <>
      <p>{said}</p>
      <WeatherHours hours={forecast.hours.slice(0, 16)} zone={zone} />
      <p className="brief-more">
        <Link to="/weather">More weather</Link>
      </p>
      <Credit />
    </>
  );
}

/** What is on the list now, and the box that adds to it. It works with no signal. */
function LiveGroceries() {
  const groceries = useGroceries();
  const { said, say, undo } = useSay();
  const open = groceries.items.filter(isOpen);
  const added = (names: string[], back: NewOp[]) => {
    say({ text: `${named(names)} ${names.length === 1 ? "is" : "are"} on the list.`, undo: back });
  };
  return (
    <>
      <AddGroceries groceries={groceries} store={null} say={say} onAdd={added} />
      <div role="status">
        {said && (
          <p className="brief-said-so">
            {said.text}{" "}
            {said.undo && (
              <button type="button" className="today-link" onClick={undo}>
                Undo
              </button>
            )}
          </p>
        )}
        {groceries.waiting > 0 && (
          <p className="brief-said-so muted">Only on this device until Cody is back.</p>
        )}
      </div>
      <p>
        {open.length === 0
          ? "Nothing to buy."
          : open.map((i) => [i.amount, i.name].filter(Boolean).join(" ")).join(", ")}
      </p>
      <p className="brief-more">
        <Link to="/groceries">The whole list</Link>
      </p>
    </>
  );
}

function LiveDinner({ card }: { card: Extract<BriefCard, { is: "dinner" }> }) {
  const dinners = useDinners();
  return dinners.week ? <DinnerLine dinners={dinners} /> : <Inside card={card} zone={undefined} />;
}

const planLink = (p: CardPlan) => (
  <Link className="brief-link" to={`/plans/${p.id}`}>
    {p.title}
  </Link>
);

function LivePlans({ card }: { card: Extract<BriefCard, { is: "plans" }> }) {
  const today = useToday().evening.date;
  return <Countdown plans={card.plans} today={today} title={planLink} />;
}

/** What is in a card on today's brief. */
export function LiveInside({ card }: { card: BriefCard }): ReactNode {
  switch (card.is) {
    case "events":
      return <LiveEvents card={card} />;
    case "tomorrow":
      return (
        <>
          {(card.events === null || card.events.length > 0) && <LiveEvents card={card} />}
          {card.chores.length > 0 && <Chores chores={card.chores} name={choreLink} />}
        </>
      );
    case "chores":
      return <LiveChores />;
    case "soon":
    case "waiting":
      return <Chores chores={card.chores} name={choreLink} />;
    case "dinner":
      return <LiveDinner card={card} />;
    case "weather":
      return <LiveWeather />;
    case "groceries":
      return <LiveGroceries />;
    case "plans":
      return <LivePlans card={card} />;
    case "offers":
      return (
        <>
          <p>{card.text}</p>
          <p className="brief-more">
            <Link to="/">See it on Today</Link>
          </p>
        </>
      );
    default:
      return <Inside card={card} zone={familyZone()} />;
  }
}
