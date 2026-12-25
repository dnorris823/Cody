import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { type DayAhead, kindWord, rangeWords } from "../../shared/forecast.ts";
import type { WeekDay } from "../../shared/types.ts";
import { Icon } from "../components/Icon.tsx";
import { WeatherMark } from "../components/WeatherMark.tsx";
import { useDaysWeather } from "../lib/weather.ts";
import { useLook } from "../themes/LookProvider.tsx";
import { useWide } from "../themes/look.ts";
import type { DayLineProps } from "../themes/touches.ts";
import { shortParts } from "./words.ts";

const HEIGHT = 34;
/** The size a picture is drawn at on a phone. A real phone stretches it a little. */
const PHONE = { width: 390, lead: 0, tail: 46 };

/**
 * The same on a computer. The picture runs from edge to edge and the days keep to the page's
 * grid, so it is measured: the line, and where its first and last days are.
 */
function useSize(wide: boolean) {
  const row = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1048, lead: 0, tail: 60 });
  useLayoutEffect(() => {
    const el = row.current;
    if (!el || !wide) return;
    const measure = () => {
      const all = el.getBoundingClientRect();
      const first = el.firstElementChild?.getBoundingClientRect();
      const month = el.lastElementChild?.getBoundingClientRect();
      if (!first || !month || all.width === 0) return;
      setSize({
        width: Math.round(all.width),
        lead: Math.round(first.left - all.left),
        tail: Math.round(all.right - month.left),
      });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [wide]);
  return { row, size: wide ? size : PHONE };
}

/** "30 min", "1h 50", "2h". It has to fit under a day's name. A free day says nothing. */
function brief(minutes: number): string {
  if (minutes === 0) return "";
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)}h${rest ? ` ${rest}` : ""}`;
}

/** Whether the line is held at the top of the screen, because its own place has scrolled away. */
function useHeld() {
  const peg = useRef<HTMLElement>(null);
  const [atTop, setAtTop] = useState(false);
  useEffect(() => {
    if (!peg.current || typeof IntersectionObserver === "undefined") return;
    const seen = new IntersectionObserver(([e]) => {
      if (e) setAtTop(!e.isIntersecting && e.boundingClientRect.top <= 0);
    });
    seen.observe(peg.current);
    return () => seen.disconnect();
  }, []);
  return { peg, atTop };
}

/**
 * Seven days with your minutes on each. It stays in reach: on a long evening it docks over
 * the bar, and when you scroll it stays at the top.
 */
export function DaysLine({
  days,
  chosen,
  onPick,
  month,
  onMonth,
}: {
  days: readonly Pick<WeekDay, "date" | "minutes">[];
  chosen: string;
  onPick: (date: string) => void;
  /** Whether the month is open. */
  month: boolean;
  onMonth: () => void;
}) {
  const { touches, theme, mode } = useLook();
  const { peg, atTop } = useHeld();
  const { row, size } = useSize(useWide());
  const minutes = days.map((d) => d.minutes);
  const weather = useDaysWeather();
  const at = days.findIndex((d) => d.date === chosen);
  const drop = at < 0 ? 0 : (touches.markDrop?.(minutes[at] ?? 0, theme) ?? 0);
  const Art = touches.DayLine ?? Bars;
  const Mark = touches.DayMark;
  return (
    <>
      <nav
        className={`days-line${atTop ? " at-top" : ""}${weather.size ? " skies" : ""}`}
        aria-label="The next seven days"
      >
        {Mark && at >= 0 && (
          <div
            className="day-mark"
            style={{ transform: `translate(${at * 100}%, ${drop.toFixed(1)}px)` }}
          >
            <Mark theme={theme} mode={mode} />
          </div>
        )}
        <div className="line-art">
          <Art {...size} height={HEIGHT} minutes={minutes} theme={theme} mode={mode} />
        </div>
        <div className="line-days" ref={row}>
          {days.map(({ date, minutes }) => {
            const { weekday, date: number } = shortParts(date);
            return (
              <button
                key={date}
                type="button"
                aria-pressed={date === chosen}
                onClick={() => onPick(date)}
              >
                <b>
                  {weekday} <span>{number}</span>
                </b>
                <small>{brief(minutes)}</small>
                <DaySky day={weather.get(date)} />
              </button>
            );
          })}
          <button
            type="button"
            className="line-month"
            aria-pressed={month}
            aria-label={month ? "Back to the week" : "The month"}
            onClick={onMonth}
          >
            <Icon name="calendar" />
          </button>
        </div>
      </nav>
      <i ref={peg} className="line-peg" />
    </>
  );
}

/** The day's weather, small: a mark, the high and the low. */
function DaySky({ day }: { day: DayAhead | undefined }) {
  if (!day) return null;
  return (
    <span className="line-sky">
      <WeatherMark sky={day} size={15} />
      <span className="sr-only">
        {kindWord(day)}, {rangeWords(day)}
      </span>
      <span aria-hidden="true">
        {day.high}
        <u>°</u>
      </span>
      <i aria-hidden="true">
        {day.low}
        <u>°</u>
      </i>
    </span>
  );
}

/** The line in a theme with no picture for it: a bar for each day. */
function Bars({ minutes, width, height, lead, tail }: DayLineProps) {
  const each = (width - lead - tail) / minutes.length;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0 ${height - 1}H${width}`} stroke="var(--band-soft)" strokeWidth="1" />
      {minutes.map((m, n) => {
        const tall = Math.max(2, Math.min(1, m / 100) * (height - 6));
        return (
          <rect
            // biome-ignore lint/suspicious/noArrayIndexKey: the days never reorder
            key={n}
            x={lead + each * (n + 0.5) - 9}
            y={height - tall}
            width="18"
            height={tall}
            fill="var(--band-lit)"
          />
        );
      })}
    </svg>
  );
}
