// What the card of rain, snow and wind shows for each choice. No drawing. Rain, snow and wind go
// through one chart, so an hour and a day look the same for all three.

import {
  clockOf,
  type DayAhead,
  type Forecast,
  type HourAhead,
  hourIn,
  inches,
  QUARTER_MS,
  rainOnly,
  snowInches,
} from "../../shared/forecast.ts";
import {
  between,
  hardness,
  hasSnow,
  RAIN_RATES,
  restOfDay,
  SNOW_RATES,
  soonSteps,
  soonWords,
  windDayWords,
  windWords,
} from "../../shared/skyWords.ts";
import { isWindy, type WeatherNow } from "../../shared/weather.ts";
import type { Column } from "../components/charts/Columns.tsx";
import { axisTicks } from "../lib/charts.ts";
import { dayName, weekdayOf } from "./words.ts";

export type What = "rain" | "snow" | "wind";
export type Span = "soon" | "today" | "days" | "past";
type Zone = string | undefined;

/** A column, with where its wind comes from in degrees. The card draws that as an arrow. */
export type WeatherColumn = Omit<Column, "note"> & { note?: string; from?: number | null };
export interface View {
  /** What it comes to, in words. */
  says: string;
  /** How to read the chart. */
  hint: string;
  /** Empty when there is nothing to draw. */
  columns: WeatherColumn[];
  ticks: number[];
  format: (value: number) => string;
}

/** Marks stand under every third hour. */
const EVERY = 3;
const plain = (value: number) => String(value);
const chanceOf = (h: { chance: number | null }) =>
  h.chance === null ? null : `${h.chance}% chance`;
const amountOf = (what: What, h: { rain: number; snow: number }) =>
  what === "snow" ? h.snow : rainOnly(h);
const inWords = (what: What, amount: number) =>
  what === "snow"
    ? (snowInches(amount) ?? (amount >= 0.005 ? "a few flakes" : null))
    : inches(amount);
const Name = { rain: "Rain", snow: "Snow", wind: "Wind" } as const;
/** An axis that ends lower than this would make a few drops look like a storm. */
const LEAST = { rain: 0.1, snow: 0.5, wind: 10 };

/** What the card can show. Snow is there only when some is coming. */
export function choices(forecast: Forecast, zone: Zone): What[] {
  const { hours } = restOfDay(forecast.hours, zone);
  const snow = forecast.days.some(hasSnow) || hours.some((h) => h.snow > 0);
  return snow ? ["rain", "snow", "wind"] : ["rain", "wind"];
}
export function spansFor(what: What, forecast: Forecast): Span[] {
  if (what === "wind") return ["today", "days"];
  const soon: Span[] = forecast.soon && forecast.soon.length >= 4 ? ["soon"] : [];
  return [...soon, "today", "days", ...(what === "rain" ? (["past"] as const) : [])];
}
/** What it opens with: whatever comes first. */
export function opensWith(forecast: Forecast, zone: Zone): { what: What; span: Span } {
  const { hours } = restOfDay(forecast.hours, zone);
  const steps = soonSteps(forecast.soon, forecast.hours).filter((s) => s.kind);
  const span = (what: What, now: boolean, today: boolean): Span =>
    what !== "wind" && now ? "soon" : today ? "today" : "days";
  const total = (what: What) => hours.reduce((sum, h) => sum + amountOf(what, h), 0);
  if (total("snow") >= 0.1) {
    return {
      what: "snow",
      span: span(
        "snow",
        steps.some((s) => s.snow > 0),
        true,
      ),
    };
  }
  if (total("rain") >= 0.005) return { what: "rain", span: span("rain", steps.length > 0, true) };
  if (hours.some(isWindy)) return { what: "wind", span: "today" };
  return { what: "rain", span: "days" };
}

export function viewOf(
  what: What,
  span: Span,
  forecast: Forecast,
  now: WeatherNow | null,
  zone: Zone,
): View {
  if (span === "soon") return soonView(what, forecast, now, zone);
  if (what === "wind") return windView(span, forecast, zone);
  return fallView(what, span, forecast, zone);
}

const nothing = (says: string): View => ({
  says,
  hint: "",
  columns: [],
  ticks: [0],
  format: plain,
});

function soonView(what: What, forecast: Forecast, now: WeatherNow | null, zone: Zone): View {
  const steps = soonSteps(forecast.soon, forecast.hours);
  const says = soonWords(now, steps, zone) ?? "";
  const rate = (s: (typeof steps)[number]) => (s.kind ? amountOf(what, s) * 4 : 0);
  if (!steps.some((s) => rate(s) > 0)) return nothing(says);
  const [moderate, heavy] = what === "snow" ? SNOW_RATES : RAIN_RATES;
  const top = Math.max(...steps.map(rate));
  return {
    says,
    hint: "How hard it falls in each quarter of an hour.",
    columns: steps.map((s) => {
      const end = new Date(Date.parse(s.at) + QUARTER_MS).toISOString();
      const clock = clockOf(s.at, zone);
      const fell = inWords(what, amountOf(what, s));
      return {
        key: s.at,
        value: rate(s),
        name: between(s.at, end, zone),
        says: rate(s) > 0 ? `${hardness(s, 0.25)}${fell ? `, ${fell}` : ""}` : "nothing",
        tick: clock.includes(":") ? undefined : clock,
      };
    }),
    ticks: top > heavy ? [0, moderate, heavy, top] : [0, moderate, heavy],
    format: (v) => (v === moderate ? "Moderate" : v === heavy ? "Heavy" : ""),
  };
}

const hourTick = (h: HourAhead, n: number, few: boolean, zone: Zone) =>
  few || (n > 0 && hourIn(h.at, zone) % EVERY === 0);
/** Three hours or so leave room for a word under each one. */
const FEW = 7;
const nextHour = (at: string) => new Date(Date.parse(at) + 4 * QUARTER_MS).toISOString();

function fallView(what: What, span: Span, forecast: Forecast, zone: Zone): View {
  const rest = restOfDay(forecast.hours, zone);
  const list: Array<HourAhead | DayAhead> = span === "days" ? forecast.days : rest.hours;
  const amounts = list.map((x) => amountOf(what, x));
  const sum = amounts.reduce((a, b) => a + b, 0);
  const all = inWords(what, sum);
  const days = forecast.days.length;
  const period = span === "days" ? `in the next ${days === 7 ? "seven" : days} days` : rest.span;
  if (!all) return nothing(`No ${what} in the forecast ${period}.`);
  const top = Math.max(...amounts);
  const most = list[amounts.indexOf(top)];
  const few = list.length <= FEW;
  const when =
    most && "date" in most && list.length > 1 && top < sum * 0.95
      ? ` Most of it ${onDay(most.date, zone)}, ${inWords(what, top) ?? "a little"}.`
      : "";
  return {
    says: `${what === "snow" ? "Snow" : "Rain"}: ${all} ${period}.${when}`,
    hint: `Inches each ${span === "days" ? "day" : "hour"}, with the chance under them.`,
    columns: list.map((x, n) => {
      const amount = amounts[n] ?? 0;
      const words = [inWords(what, amount) ?? "none", chanceOf(x)].filter(Boolean).join(", ");
      const day = "date" in x;
      const mark = day || hourTick(x, n, few, zone);
      return {
        key: day ? x.date : x.at,
        value: amount,
        name: day ? dayTitle(x.date, n) : between(x.at, nextHour(x.at), zone),
        says: words,
        tick: mark ? (day ? weekdayOf(x.date, "short") : clockOf(x.at, zone)) : undefined,
        ...(mark && x.chance !== null && { note: `${x.chance}%` }),
      };
    }),
    ticks: axisTicks(Math.max(LEAST[what], top)),
    format: plain,
  };
}
const dayTitle = (date: string, n: number) =>
  n === 0
    ? "Rest of today"
    : new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
        weekday: "long",
        timeZone: "UTC",
      });
const onDay = (date: string, zone: Zone) => {
  const name = dayName(date, zone);
  return name === "Today" || name === "Tomorrow" ? name.toLowerCase() : `on ${name}`;
};

function windView(span: Span, forecast: Forecast, zone: Zone): View {
  const rest = restOfDay(forecast.hours, zone);
  const list: Array<HourAhead | DayAhead> = span === "days" ? forecast.days : rest.hours;
  const gusts = list.map((x) => Math.max(x.gusts, x.wind));
  const top = Math.max(...gusts);
  const few = list.length <= FEW;
  const windiest = forecast.days[gusts.indexOf(top)];
  const says =
    span === "days" && windiest
      ? isWindy(windiest)
        ? `The most wind is ${onDay(windiest.date, zone)}, ${windWords(windiest)} with gusts to ${top}.`
        : `No strong wind in the next ${list.length === 7 ? "seven" : list.length} days. Gusts reach ${top} ${onDay(windiest.date, zone)}.`
      : (windDayWords(forecast.hours, zone) ?? "");
  return {
    says,
    hint: `Miles an hour, with gusts paler on top. ${span === "days" ? "Each day has its strongest wind. " : ""}Arrows fly with the wind.`,
    columns: list.map((x, n) => {
      const day = "date" in x;
      const mark = day || hourTick(x, n, few, zone);
      return {
        key: day ? x.date : x.at,
        value: x.wind,
        over: gusts[n] ?? 0,
        name: day ? dayTitle(x.date, n) : clockOf(x.at, zone),
        says: `${windWords(x)}, gusts ${gusts[n]}`,
        tick: mark ? (day ? weekdayOf(x.date, "short") : clockOf(x.at, zone)) : undefined,
        ...(mark && x.wind >= 4 && { from: x.from ?? null }),
      };
    }),
    ticks: axisTicks(Math.max(LEAST.wind, top), true),
    format: plain,
  };
}
export const WHAT_NAMES: Record<What, string> = Name;
