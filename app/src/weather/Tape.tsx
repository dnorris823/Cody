// The hours ahead, on a tape that runs under a fixed line. Whatever is at the line is the
// moment the page talks about, and in three themes the picture shows it.
//
// The tape is a plain scroller, so a thumb gets the phone's own feel. A mouse can drag it. A
// range input over the same hours takes the keyboard and the screen reader.

import { type PointerEvent, type RefObject, useEffect, useMemo, useRef } from "react";
import {
  clockOf,
  dayOf,
  type Forecast,
  HOUR_MS,
  type HourAhead,
  hourIn,
  hourWords,
} from "../../shared/forecast.ts";
import { MarkAt } from "../components/WeatherMark.tsx";
import { useReducedMotion } from "../themes/look.ts";
import { dayName } from "./words.ts";

/** One hour's width in pixels. */
const WIDE = 17;
/** Numbers and marks stand on every third hour. */
const EVERY = 3;
/** Where each row of the drawing is, from the top. */
const ROW = { mark: 2, numbers: 40, line: 50, lineEnd: 86, rain: 92, rainEnd: 122, hours: 138 };
const HIGH = 144;
/** A bar is full at this much rain in an hour, in inches. */
const FULL = 0.2;

export interface TapeHandle {
  /** Brings an hour to the line. */
  go: (hour: number, smooth?: boolean) => void;
}

/** A mouse or a thumb on `area` pulls the tape along. `speed` is how fast. */
export function usePull(tape: RefObject<HTMLElement | null>, speed: number, touch: boolean) {
  const from = useRef<{ x: number; left: number } | null>(null);
  /** Whether the last press pulled the tape. The click that ends a pull isn't a choice. */
  const pulled = useRef(false);
  const stop = () => {
    from.current = null;
  };
  const handlers = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const el = tape.current;
      if (!el || e.button !== 0 || (e.pointerType !== "mouse" && !touch)) return;
      if ((e.target as Element).closest("button, a, input")) return;
      from.current = { x: e.clientX, left: el.scrollLeft };
      pulled.current = false;
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const start = from.current;
      if (!start || !tape.current) return;
      const by = e.clientX - start.x;
      if (!pulled.current) {
        if (Math.abs(by) < 4) return;
        pulled.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      tape.current.scrollLeft = start.left - by * speed;
    },
    onPointerUp: stop,
    onPointerCancel: stop,
  };
  return { handlers, pulled };
}

export function Tape({
  forecast,
  zone,
  hour,
  onHour,
  scroller,
  handle,
}: {
  forecast: Forecast;
  zone: string | undefined;
  /** The hour at the line, counted from this one. It can have a fraction. */
  hour: number;
  onHour: (hour: number) => void;
  scroller: RefObject<HTMLDivElement | null>;
  handle: RefObject<TapeHandle | null>;
}) {
  const still = useReducedMotion();
  const { hours } = forecast;
  const last = hours.length - 1;
  const at = Math.min(last, Math.round(hour));

  useEffect(() => {
    handle.current = {
      go: (to, smooth = true) =>
        scroller.current?.scrollTo({
          left: to * WIDE,
          behavior: smooth && !still ? "smooth" : "instant",
        }),
    };
    return () => {
      handle.current = null;
    };
  }, [handle, scroller, still]);

  // When an hour is over the tape gets shorter at the front. The same hour stays at the line.
  const first = hours[0]?.at ?? "";
  const started = useRef(first);
  useEffect(() => {
    const el = scroller.current;
    const gone = (Date.parse(first) - Date.parse(started.current)) / HOUR_MS;
    started.current = first;
    if (el && gone > 0 && el.scrollLeft > 0) {
      el.scrollLeft = Math.max(0, el.scrollLeft - gone * WIDE);
    }
  }, [first, scroller]);

  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const onScroll = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const left = scroller.current?.scrollLeft ?? 0;
      onHour(Math.min(last, Math.max(0, left / WIDE)));
    });
  };

  const days = useMemo(() => {
    const all: Array<{ date: string; hours: number }> = [];
    for (const h of hours) {
      const date = dayOf(h.at, zone);
      const day = all.at(-1);
      if (day?.date === date) day.hours++;
      else all.push({ date, hours: 1 });
    }
    return all;
  }, [hours, zone]);
  const drawing = useMemo(() => <Drawing hours={hours} zone={zone} />, [hours, zone]);
  const now = hours[at] as HourAhead;
  const pull = usePull(scroller, 1, false);
  return (
    <div className="weather-tape">
      <input
        type="range"
        className="weather-range"
        aria-label="Hour in the forecast"
        aria-valuetext={`${at === 0 ? "This hour" : `${dayName(dayOf(now.at, zone), zone)} at ${clockOf(now.at, zone)}`}: ${hourWords(now)}`}
        min={0}
        max={last}
        step={1}
        value={at}
        onChange={(e) => handle.current?.go(Number(e.target.value), false)}
        onKeyDown={(e) => {
          const by = { PageUp: 24, PageDown: -24 }[e.key];
          if (!by) return;
          e.preventDefault();
          handle.current?.go(Math.min(last, Math.max(0, at + by)), false);
        }}
      />
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the range input over it takes the keys */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the same */}
      <div
        ref={scroller}
        className="weather-roll"
        aria-hidden="true"
        tabIndex={-1}
        onScroll={onScroll}
        {...pull.handlers}
        // A click on an hour brings it to the line.
        onClick={(e) => {
          if (pull.pulled.current) return;
          const strip = e.currentTarget.querySelector("svg")?.getBoundingClientRect();
          if (strip) handle.current?.go(Math.max(0, Math.floor((e.clientX - strip.left) / WIDE)));
        }}
      >
        <div className="weather-strip" style={{ width: hours.length * WIDE }}>
          <div className="weather-tape-days">
            {days.map((day) => (
              <div key={day.date} style={{ width: day.hours * WIDE }}>
                <span>{day.hours > 3 && dayName(day.date, zone)}</span>
              </div>
            ))}
          </div>
          {drawing}
        </div>
      </div>
      <i className="weather-line" />
    </div>
  );
}
/** Temperature as a line, rain as bars, and the nights a little darker. */
function Drawing({ hours, zone }: { hours: HourAhead[]; zone: string | undefined }) {
  const temps = hours.map((h) => h.temperature);
  const [low, high] = [Math.min(...temps), Math.max(...temps)];
  const y = (t: number) =>
    ROW.lineEnd - ((t - low) / Math.max(8, high - low)) * (ROW.lineEnd - ROW.line - 14);
  const x = (n: number) => n * WIDE;
  const width = hours.length * WIDE;
  const clock = (h: HourAhead) => clockOf(h.at, zone);
  const nights: Array<[number, number]> = [];
  hours.forEach((h, n) => {
    if (h.light) return;
    const night = nights.at(-1);
    if (night?.[1] === n) night[1] = n + 1;
    else nights.push([n, n + 1]);
  });
  return (
    <svg width={width} height={HIGH} viewBox={`0 0 ${width} ${HIGH}`} aria-hidden="true">
      {nights.map(([from, to]) => (
        <rect
          key={from}
          className="night"
          x={x(from)}
          y={0}
          width={(to - from) * WIDE}
          height={ROW.rainEnd}
        />
      ))}
      <path className="ground" d={`M0 ${ROW.rainEnd}H${width}`} />
      {hours.map((h, n) => {
        const tall = Math.min(1, Math.sqrt(h.rain / FULL)) * (ROW.rainEnd - ROW.rain);
        return (
          h.rain >= 0.005 && (
            <rect
              key={h.at}
              className="fall"
              x={x(n) + 2}
              y={ROW.rainEnd - Math.max(2, tall)}
              width={WIDE - 4}
              height={Math.max(2, tall)}
              rx={2}
            />
          )
        );
      })}
      <path
        className="warmth"
        d={`M${temps.map((t, n) => `${x(n)} ${y(t).toFixed(1)}`).join("L")}`}
      />
      {hours.map((h, n) => {
        const on = hourIn(h.at, zone);
        if (on === 0 && n) return <path key={h.at} className="midnight" d={`M${x(n)} 0V${HIGH}`} />;
        if (on % EVERY || n === 0) return null;
        return (
          <g key={h.at}>
            <MarkAt sky={h} light={h.light} x={x(n) - 12} y={ROW.mark} />
            <text x={x(n)} y={ROW.numbers} className="degrees">
              {h.temperature}°
            </text>
            <text x={x(n)} y={ROW.hours}>
              {clock(h)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
