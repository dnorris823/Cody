// The pictures in a brief: the day, the week, the hours of the weather and the days to a plan.
//
// They follow the rules for charts in DESIGN.md. Each is one color, the theme's accent. Names
// and numbers are words beside the picture and never on it, and those words say all of it, so a
// screen reader gets the same and the drawing itself is hidden from it.

import type { CSSProperties, ReactNode } from "react";
import type { CardDay, CardEvent, CardHour, CardPlan } from "../../shared/briefBlocks.ts";
import { hourWords, longDate, planWords } from "../../shared/briefBlocks.ts";
import { addDays } from "../../shared/calendarDates.ts";
import { clockOf, dayOf, hourIn } from "../../shared/forecast.ts";
import { daysFrom } from "../../shared/plans.ts";
import { WeatherMark } from "../components/WeatherMark.tsx";
import { shortParts } from "../today/words.ts";

const vars = (values: Record<string, number | string>) => values as CSSProperties;

/** The hour an event starts and ends on the clock of one day, 0 to 24. */
function spanOn(e: CardEvent, date: string, zone: string | undefined): [number, number] {
  const at = (iso: string) => {
    const day = dayOf(iso, zone);
    if (day < date) return 0;
    if (day > date) return 24;
    return hourIn(iso, zone) + new Date(iso).getUTCMinutes() / 60;
  };
  const [from, to] = [at(e.start), at(e.end)];
  return [from, Math.max(to, from + 0.25)];
}

/** From the first event to the last, and at least from 8 in the morning to 8 at night. */
function reach(events: CardEvent[], dates: string[], zone: string | undefined): [number, number] {
  const spans = events.flatMap((e, n) => (e.allDay ? [] : [spanOn(e, dates[n] ?? "", zone)]));
  const from = Math.min(8, ...spans.map(([a]) => Math.floor(a)));
  const to = Math.max(20, ...spans.map(([, b]) => Math.ceil(b)));
  return [from, to];
}
const clockWord = (hour: number) => `${hour % 12 || 12} ${hour % 24 < 12 ? "AM" : "PM"}`;

export type OnEvent = (key: string) => void;

function EventLine({
  event,
  onOpen,
  bar,
}: {
  event: CardEvent;
  onOpen?: OnEvent | undefined;
  bar?: ReactNode;
}) {
  const said = (
    <>
      <span className="ev-when" style={{ borderColor: event.color }}>
        {event.allDay ? "All day" : event.time}
      </span>
      <span className="ev-title">
        {event.title}
        {event.clash && <em className="clash">same time</em>}
      </span>
      {bar}
    </>
  );
  return (
    <li>
      {onOpen ? (
        <button type="button" onClick={() => onOpen(event.key)}>
          {said}
        </button>
      ) : (
        <div>{said}</div>
      )}
    </li>
  );
}

/** The day from morning to night. Each event is a row, with a bar for when it is on. */
export function DayTimeline({
  day,
  zone,
  now,
  onOpen,
}: {
  day: CardDay;
  zone: string | undefined;
  /** Where the line for now goes. Left out on a day that is over. */
  now?: number | undefined;
  onOpen?: OnEvent | undefined;
}) {
  const { events, date } = day;
  const [from, to] = reach(
    events,
    events.map(() => date),
    zone,
  );
  const share = (hour: number) => ((hour - from) / (to - from)) * 100;
  const step = to - from > 14 ? 4 : 3;
  const ticks = Array.from({ length: 24 / step + 1 }, (_, n) => n * step).filter(
    (h) => h >= from && h <= to - 1,
  );
  const line =
    now !== undefined && dayOf(now, zone) === date
      ? share(hourIn(now, zone) + new Date(now).getUTCMinutes() / 60)
      : null;
  const timed = events.some((e) => !e.allDay);
  return (
    <div className="day-line-up">
      <ul className="ev-list">
        {events.map((event) => {
          const [a, b] = event.allDay ? [from, to] : spanOn(event, date, zone);
          return (
            <EventLine
              key={event.key}
              event={event}
              onOpen={onOpen}
              bar={
                timed && (
                  <span className={event.allDay ? "ev-bar all" : "ev-bar"} aria-hidden="true">
                    <i
                      style={vars({ "--at": `${share(a)}%`, "--long": `${share(b) - share(a)}%` })}
                    />
                    {line !== null && line >= 0 && line <= 100 && (
                      <b style={vars({ "--at": `${line}%` })} />
                    )}
                  </span>
                )
              }
            />
          );
        })}
      </ul>
      {timed && (
        <div className="ev-hours" aria-hidden="true">
          {ticks.map((h) => (
            <span key={h} style={vars({ "--at": `${share(h)}%` })}>
              {clockWord(h)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Seven days side by side with when each is busy, and what is on under them. */
export function WeekGlance({
  days,
  zone,
  today,
  onOpen,
}: {
  days: CardDay[];
  zone: string | undefined;
  /** Null on a week that is over. */
  today: string | null;
  onOpen?: OnEvent | undefined;
}) {
  const all = days.flatMap((d) => d.events.map((e) => [e, d.date] as const));
  const [from, to] = reach(
    all.map(([e]) => e),
    all.map(([, date]) => date),
    zone,
  );
  const share = (hour: number) => ((hour - from) / (to - from)) * 100;
  return (
    <div className="week-glance">
      <div className="week-days" aria-hidden="true">
        {days.map((day) => {
          const { weekday, date } = shortParts(day.date);
          return (
            <div key={day.date} className={day.date === today ? "today" : undefined}>
              <span className="week-col">
                {day.events.map((e) => {
                  if (e.allDay) return <i key={e.key} className="all" />;
                  const [a, b] = spanOn(e, day.date, zone);
                  return (
                    <i
                      key={e.key}
                      style={vars({ "--at": `${share(a)}%`, "--long": `${share(b) - share(a)}%` })}
                    />
                  );
                })}
              </span>
              <b>{weekday}</b>
              <small>{date}</small>
            </div>
          );
        })}
      </div>
      <dl>
        {days
          .filter((d) => d.events.length > 0)
          .map((day) => (
            <div key={day.date}>
              <dt>
                {shortParts(day.date).weekday} {shortParts(day.date).date}
                <span className="sr-only">, {longDate(day.date)}</span>
              </dt>
              <dd>
                <ul className="ev-list">
                  {day.events.map((e) => (
                    <EventLine key={e.key} event={e} onOpen={onOpen} />
                  ))}
                </ul>
              </dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

/** As many hours as fit on a phone, evenly apart, with the first and the last among them. */
const MOST_HOURS = 7;
function some(hours: CardHour[]): CardHour[] {
  if (hours.length <= MOST_HOURS) return hours;
  const step = (hours.length - 1) / (MOST_HOURS - 1);
  return Array.from({ length: MOST_HOURS }, (_, n) => hours[Math.round(n * step)] as CardHour);
}

/** The temperature as a line over the hours, with what falls and how likely under it. */
export function WeatherHours({ hours, zone }: { hours: CardHour[]; zone: string }) {
  const shown = some(hours);
  if (shown.length < 2) return null;
  const temps = shown.map((h) => h.temperature);
  const [low, high] = [Math.min(...temps), Math.max(...temps)];
  // A flat day is a flat line in the middle, not one at the top.
  const share = (t: number) => (high === low ? 50 : ((t - low) / (high - low)) * 100);
  const x = (n: number) => ((n + 0.5) / shown.length) * 100;
  return (
    <div className="hours">
      <div className="hours-line" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={temps.map((t, n) => `${x(n)},${100 - share(t)}`).join(" ")} />
        </svg>
        {temps.map((t, n) => (
          <span key={shown[n]?.at} style={vars({ "--x": `${x(n)}%`, "--y": `${100 - share(t)}%` })}>
            {t}°
          </span>
        ))}
      </div>
      <ol>
        {shown.map((h) => (
          <li key={h.at}>
            <span className="sr-only">{hourWords(h, zone)}</span>
            <WeatherMark sky={h} light={h.light} />
            <small aria-hidden="true">
              {h.chance !== null && h.chance >= 20 ? `${h.chance}%` : ""}
            </small>
            <small aria-hidden="true">{clockOf(h.at, zone)}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** How far the line of days goes. "Upcoming plans" looks as far. */
const AHEAD = 30;

/** The days until the next plan as a number, and all of them on a line of 30 days. */
export function Countdown({
  plans,
  today,
  title,
}: {
  plans: CardPlan[];
  today: string;
  /** The plan's name, with a link where there is one. */
  title: (plan: CardPlan) => ReactNode;
}) {
  const [next, ...later] = plans.filter((p) => p.ends >= today);
  if (!next) return <p className="muted">These are over.</p>;
  const days = Math.max(0, daysFrom(today, next.on));
  const words = (p: CardPlan) => planWords(p, today).slice(p.title.length + 2);
  return (
    <div className="countdown">
      <p>
        <strong>{days === 0 ? "Now" : days}</strong>
        <span>
          <b>
            {days > 0 && (days === 1 ? "day to " : "days to ")}
            {title(next)}
          </b>
          <small>{words(next)}</small>
        </span>
      </p>
      <div className="countdown-line" aria-hidden="true">
        {Array.from({ length: AHEAD + 1 }, (_, n) => addDays(today, n)).map((day) => (
          <i
            key={day}
            data-to={day < next.on || undefined}
            data-plan={
              plans.some((p) => p.on === day || (p.on < today && day === today)) || undefined
            }
          />
        ))}
      </div>
      {later.length > 0 && (
        <ul className="brief-list">
          {later.map((p) => (
            <li key={p.id}>
              {title(p)} <small>{words(p)}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
