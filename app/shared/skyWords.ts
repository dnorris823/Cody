// Rain, snow and wind in words, for every place that has them: the line under the date, the
// Weather page, the brief and the chat. They all start from `restOfDay` and the same spells, so
// none of them can say something else than another.

import {
  clockOf,
  dayOf,
  type Forecast,
  forecastInTime,
  type HourAhead,
  hourIn,
  inches,
  isCalm,
  isWet,
  pointOf,
  QUARTER_MS,
  type QuarterAhead,
  rainOnly,
  rangeWords,
  SNOW_COUNTS,
  snowInches,
  windFrom,
} from "./forecast.ts";
import { isWindy, type WeatherKind, type WeatherNow } from "./weather.ts";

type Zone = string | undefined;

/** A dry hour between two wet ones doesn't end the rain. */
const GAP = 2;
/** From this chance on, a dry forecast isn't sure enough to say "dry" and no more. */
const UNSURE = 30;
/** From this hour on, "today" is over soon, so the sentence is about the night. */
const EVENING = 20;
/** Less rain than this over the rest of the day is too little to bring up. */
const RAIN_COUNTS = 0.05;
/** What falls unsure at this many degrees or less would be snow. */
const COLD = 33;

export interface Rest {
  hours: HourAhead[];
  night: boolean;
  /** "for the rest of the day". */
  span: string;
}
/** The hours left today. After eight in the evening they go on to six in the morning. */
export function restOfDay(hours: readonly HourAhead[], zone: Zone): Rest {
  const first = hours[0];
  if (!first) return { hours: [], night: false, span: "" };
  const today = dayOf(first.at, zone);
  const hour = hourIn(first.at, zone);
  const night = hour >= EVENING;
  return {
    hours: hours.filter((h) => {
      const there = dayOf(h.at, zone);
      return (
        there === today ||
        (night &&
          Date.parse(h.at) - Date.parse(first.at) < 12 * 3_600_000 &&
          hourIn(h.at, zone) < 6)
      );
    }),
    night,
    span: night ? "tonight" : hour < 5 ? "all day" : "for the rest of the day",
  };
}

interface Spell {
  from: number;
  to: number;
}
function spellsOf<T>(steps: readonly T[], is: (step: T) => boolean, gap: number): Spell[] {
  const spells: Spell[] = [];
  steps.forEach((step, n) => {
    if (!is(step)) return;
    const last = spells.at(-1);
    if (last && n - last.to < gap) last.to = n + 1;
    else spells.push({ from: n, to: n + 1 });
  });
  return spells;
}

const isSnow = (h: { kind: WeatherKind }) => h.kind === "snow";
function whatFalls(kinds: ReadonlySet<WeatherKind>): string {
  if (kinds.has("snow") && kinds.size > 1) return "Snow and rain";
  if (kinds.has("snow")) return "Snow";
  if (kinds.has("thunder")) return "Thunder and rain";
  return kinds.has("rain") ? "Rain" : "Drizzle";
}

interface Falling {
  rest: Rest;
  spells: Spell[];
  /** "Rain", "Snow and rain". */
  what: string;
  /** The hour at which snow turns to rain for good, or the other way. */
  turn: { at: number; first: string; next: string } | null;
}
function falling(hours: readonly HourAhead[], zone: Zone): Falling {
  const rest = restOfDay(hours, zone);
  const spells = spellsOf(rest.hours, isWet, GAP);
  const wet = rest.hours.filter(isWet);
  const at = rest.hours.findIndex((h, n) => {
    const before = rest.hours.slice(0, n).filter(isWet);
    const after = rest.hours.slice(n).filter(isWet);
    const [a, b] = [before[0], after[0]];
    if (!isWet(h) || !a || !b || isSnow(a) === isSnow(b)) return false;
    return (
      before.every((x) => isSnow(x) === isSnow(a)) && after.every((x) => isSnow(x) !== isSnow(a))
    );
  });
  const kinds = (from: number, to?: number) =>
    whatFalls(
      new Set(
        rest.hours
          .slice(from, to)
          .filter(isWet)
          .map((h) => h.kind),
      ),
    );
  return {
    rest,
    spells,
    what: whatFalls(new Set(wet.map((h) => h.kind))),
    turn: spells.length === 1 && at > 0 ? { at, first: kinds(0, at), next: kinds(at) } : null,
  };
}
/** The highest chance in a dry forecast that isn't sure, with what would fall. */
function maybe(hours: readonly HourAhead[]): { chance: number; what: string } | null {
  const top = hours.reduce<HourAhead | null>(
    (best, h) => ((h.chance ?? 0) > (best?.chance ?? 0) ? h : best),
    null,
  );
  if (!top?.chance || top.chance < UNSURE) return null;
  return { chance: top.chance, what: top.temperature <= COLD ? "snow" : "rain" };
}
const small = (words: string) => `${words[0]?.toLowerCase()}${words.slice(1)}`;
const big = (words: string) => `${words[0]?.toUpperCase()}${words.slice(1)}`;

/**
 * One sentence about what falls in the rest of the day: "Rain until 3 PM, then dry." It ends
 * at midnight. After eight in the evening it goes on to six in the morning.
 */
export function wetWords(hours: readonly HourAhead[], zone: Zone): string | null {
  if (!hours.length) return null;
  const { rest, spells, what, turn } = falling(hours, zone);
  const { span } = rest;
  const [one, two] = spells;
  if (!one) {
    const unsure = maybe(rest.hours);
    return unsure
      ? `Probably dry ${span}, with a ${unsure.chance}% chance of ${unsure.what}.`
      : `Dry ${span}.`;
  }
  const at = (n: number) => clockOf((rest.hours[n] as HourAhead).at, zone);
  const goesOn = (spell: { to: number }) => spell.to >= rest.hours.length;
  if (two) {
    const last = spells.at(-1) as Spell;
    return goesOn(last)
      ? `${what} on and off ${span}.`
      : `${what} on and off until ${at(last.to)}, then dry.`;
  }
  if (turn) {
    const end = goesOn(one) ? "" : ` until ${at(one.to)}`;
    return one.from === 0
      ? `${turn.first} until ${at(turn.at)}, then ${small(turn.next)}${end}.`
      : `Dry until ${at(one.from)}, then ${small(turn.first)}, and ${small(turn.next)} from ${at(turn.at)}${end}.`;
  }
  if (one.from === 0) {
    return goesOn(one) ? `${what} ${span}.` : `${what} until ${at(one.to)}, then dry.`;
  }
  return goesOn(one)
    ? `Dry until ${at(one.from)}, then ${small(what)}.`
    : `${what} from ${at(one.from)} to ${at(one.to)}. Dry before and after.`;
}

// ---------------------------------------------------------------- the line under the date

/** "2 to 5 PM", or "11 AM to 2 PM". */
export function between(from: string, to: string, zone: Zone): string {
  const [a, b] = [clockOf(from, zone), clockOf(to, zone)];
  return `${a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} to ${b}`;
}

/** How much falls in these hours: "0.4 in", "2 in of snow and 0.1 in of rain". Null for a trace. */
export function amountWords(hours: ReadonlyArray<{ rain: number; snow: number }>): string | null {
  const [rain, snow] = [sum(hours.map(rainOnly)), sum(hours.map((h) => h.snow))];
  const snowy = snowInches(snow);
  const rainy = rain >= RAIN_COUNTS ? inches(rain) : null;
  return snowy && rainy ? `${snowy} of snow and ${rainy} of rain` : (snowy ?? rainy);
}
const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);

/** When something is over: "until 6 PM", "past midnight", "all night". */
function endWords(rest: Rest, to: number, after: boolean, zone: Zone): string {
  const end = rest.hours[to];
  if (end) return `until ${clockOf(end.at, zone)}`;
  return rest.night ? "all night" : after ? "past midnight" : "until midnight";
}
/** From when, and until when if that is before the day is over: "from 2 PM", "from 2 to 5 PM". */
function fromWords(rest: Rest, { from, to }: Spell, zone: Zone): string {
  const start = (rest.hours[from] as HourAhead).at;
  const end = rest.hours[to];
  return `from ${end ? between(start, end.at, zone) : clockOf(start, zone)}`;
}

/**
 * When it falls and how much, to follow "44° and raining": "Until 6 PM, 0.4 in more". On a dry
 * day, and when only a trace falls, there is nothing to say.
 */
export function fallWords(
  now: Pick<WeatherNow, "kind"> | null,
  hours: readonly HourAhead[],
  zone: Zone,
): string | null {
  if (!hours.length) return null;
  const { rest, spells, what, turn } = falling(hours, zone);
  const [first] = spells;
  const last = spells.at(-1);
  const wetNow = isWet(now ?? (hours[0] as HourAhead));
  if (!first || !last) {
    const unsure = maybe(rest.hours);
    return unsure && !wetNow ? `${unsure.chance}% chance of ${unsure.what}` : null;
  }
  const amount = amountWords(rest.hours.filter(isWet));
  const after = hours[rest.hours.length];
  const end = endWords(rest, last.to, Boolean(after && isWet(after)), zone);
  const falls = first.from === 0;
  const { kind } = now ?? (hours[0] as HourAhead);
  // "44° and raining" has said already what falls, when it is the same.
  const same = wetNow && falls && (kind === "snow") === isSnow(rest.hours[first.from] as HourAhead);
  if (!amount) {
    // It is worth knowing when a drizzle stops, but not that one is to come.
    return same && spells.length === 1 && last.to < rest.hours.length
      ? `${big(end)}, hardly any more`
      : null;
  }
  if (turn) {
    const part = (from: number, to?: number) =>
      amountWords(rest.hours.slice(from, to).filter(isWet));
    const [before, then] = [part(0, turn.at), part(turn.at)];
    const at = clockOf((rest.hours[turn.at] as HourAhead).at, zone);
    const next = then
      ? `${small(turn.next)} from ${at}, ${then}`
      : `${small(turn.next)} from ${at}`;
    if (!before) return big(next);
    if (same) return `${big(before)} more, then ${next}`;
    const start = falls
      ? turn.first
      : `${turn.first} from ${clockOf((rest.hours[first.from] as HourAhead).at, zone)}`;
    return `${start}, ${before}, then ${next}`;
  }
  const spread = spells.length > 1 ? "on and off " : "";
  if (same) return `${big(`${spread}${end}`)}, ${amount} more`;
  if (falls) return `${what} ${spread}${end}, ${amount}`;
  const again = wetNow && !spread ? "again " : "";
  const when = fromWords(rest, { from: first.from, to: last.to }, zone);
  return `${what} ${again}${spread}${when}, ${amount}`;
}

/** "South wind", or "Wind" when it comes from everywhere. */
const windOf = (from: number | null) => (from === null ? "Wind" : `${big(pointOf(from))} wind`);

/**
 * The wind, once `isWindy` says that it is worth knowing: "South wind, gusts to 35 from 2 PM".
 * Null on a day without that much.
 */
export function gustWords(
  now: Pick<WeatherNow, "wind" | "gusts" | "from"> | null,
  hours: readonly HourAhead[],
  zone: Zone,
): string | null {
  const rest = restOfDay(hours, zone);
  const spells = spellsOf(rest.hours, isWindy, GAP + 1);
  const [first, last] = [spells[0], spells.at(-1)];
  if (!first || !last) {
    return now && isWindy(now) ? `${windOf(windFrom([now]))}, gusts to ${top([now])}` : null;
  }
  const windy = rest.hours.filter(isWindy);
  const blows = first.from === 0 || (now !== null && isWindy(now));
  const after = hours[rest.hours.length];
  const when = blows
    ? endWords(rest, last.to, Boolean(after && isWindy(after)), zone)
    : fromWords(rest, { from: first.from, to: last.to }, zone);
  const peak = top(blows && now ? [now, ...windy] : windy);
  return `${windOf(startOf(windy) ?? windFrom(windy))}, gusts to ${peak} ${when}`;
}
/** Where wind that turns comes from at first, as the page says it. Null when it stays the same. */
function startOf(hours: readonly HourAhead[]): number | null {
  const [start, end] = [windFrom(hours.slice(0, 3)), windFrom(hours.slice(-3))];
  return start !== null && end !== null && apart(start, end) >= TURNED ? start : null;
}
const top = (hours: ReadonlyArray<{ wind: number; gusts: number }>) =>
  Math.max(...hours.map((h) => Math.max(h.gusts, h.wind)));

/** What there is to know about the rest of today, after "44° and raining". Rain comes first. */
export const todayWords = (
  now: WeatherNow | null,
  hours: readonly HourAhead[],
  zone: Zone,
): string | null =>
  [fallWords(now, hours, zone), gustWords(now, hours, zone)].filter(Boolean).join(". ") || null;

/**
 * The line in the morning brief. It says when it was asked, because a brief is read all day:
 * "The forecast at 7 AM: rain until 3 PM, then dry. 35° to 49°."
 */
export function briefWeather(f: Forecast, when: number, zone: string): string | null {
  const now = forecastInTime(f, when, zone);
  const [today] = now?.days ?? [];
  const words = now && wetWords(now.hours, zone);
  if (!today || !words) return null;
  const gusts = gustWords(null, now.hours, zone);
  return `The forecast at ${clockOf(f.at, zone)}: ${small(words)}${gusts ? ` ${gusts}.` : ""} ${rangeWords(today)}.`;
}

// ---------------------------------------------------------------- the next few hours

/** How far the quarters of an hour go. */
export const SOON_STEPS = 16;
/** What a quarter measures below this isn't falling. */
const DROPS = 0.002;
/** The quarters that count, and whether something falls in each. The hours have the last word. */
export function soonSteps(
  soon: readonly QuarterAhead[] | undefined,
  hours: readonly HourAhead[],
): Array<QuarterAhead & { kind: WeatherKind | null }> {
  return (soon ?? []).slice(0, SOON_STEPS).map((q) => {
    const start = Date.parse(q.at);
    const hour = hours.find((h) => {
      const from = Date.parse(h.at);
      return start >= from && start < from + 4 * QUARTER_MS;
    });
    const wet = hour && isWet(hour) && q.rain + q.snow >= DROPS;
    return { ...q, kind: wet ? hour.kind : null };
  });
}

/**
 * When something starts and stops, to the quarter of an hour: "Rain starts about 2:15 PM and
 * stops about 3:45 PM." Null where the forecast only has hours.
 */
export function soonWords(
  now: Pick<WeatherNow, "kind"> | null,
  steps: ReturnType<typeof soonSteps>,
  zone: Zone,
): string | null {
  const last = steps.at(-1);
  if (steps.length < 4 || !last) return null;
  const end = clockOf(Date.parse(last.at) + QUARTER_MS, zone);
  const spells = spellsOf(steps, (q) => q.kind !== null, GAP);
  const wetNow = now !== null && isWet(now);
  const [one, two] = spells;
  if (!one) {
    return wetNow
      ? `It should stop soon. Nothing more falls before ${end}.`
      : `Nothing falls before ${end}.`;
  }
  const kinds = (from: number, to?: number) =>
    whatFalls(new Set(steps.slice(from, to).flatMap((q) => q.kind ?? [])));
  const what = kinds(0);
  const start = (spell: Spell) => `about ${clockOf((steps[spell.from] as QuarterAhead).at, zone)}`;
  const stop = (spell: Spell) => {
    const step = steps[spell.to];
    return step ? `about ${clockOf(step.at, zone)}` : null;
  };
  if (two) {
    const over = stop(spells.at(-1) as Spell);
    const begins = one.from === 0 ? "" : ` from ${start(one)}`;
    return `${what} on and off${begins}${over ? ` until ${over}` : ` past ${end}`}.`;
  }
  const over = stop(one);
  // Snow that turns to rain, or the other way.
  const turn = steps.findIndex(
    (q, n) =>
      n > one.from && q.kind !== null && (q.kind === "snow") !== (steps[one.from]?.kind === "snow"),
  );
  const stays = (q: { kind: WeatherKind | null }) =>
    q.kind === null || (q.kind === "snow") === (steps[turn]?.kind === "snow");
  if (turn > 0 && steps.slice(turn).every(stays)) {
    const first = kinds(0, turn);
    const begins =
      one.from > 0
        ? `${first} starts ${start(one)}`
        : now === null || wetNow
          ? `${first} now`
          : `${first} starts any minute`;
    const at = clockOf((steps[turn] as QuarterAhead).at, zone);
    return `${begins}. It turns to ${small(kinds(turn))} about ${at}${over ? ` and stops ${over}` : ""}.`;
  }
  if (one.from > 0) {
    const again = wetNow ? " again" : "";
    return `${what} starts${again} ${start(one)} and ${over ? `stops ${over}` : `goes on past ${end}`}.`;
  }
  const starts = now === null || wetNow ? `${what} now. It` : `${what} starts any minute. It`;
  return `${starts} ${over ? `stops ${over}` : `goes on past ${end}`}.`;
}

/** "Light rain", "Heavy snow", for what falls in `share` of an hour. */
export function hardness({ rain, snow }: { rain: number; snow: number }, share = 1): string {
  const wet = rainOnly({ rain, snow }) / share;
  const how = (rate: number, [light, moderate]: readonly [number, number]) =>
    rate < light ? "Light" : rate < moderate ? "Moderate" : "Heavy";
  if (snow / share >= 0.02 && snow / 7 >= rain / 2) return `${how(snow / share, SNOW_RATES)} snow`;
  return `${how(wet, RAIN_RATES)} rain`;
}
/** Where light ends and heavy starts, in inches an hour. The first two are the weather service's. */
export const RAIN_RATES = [0.1, 0.3] as const;
export const SNOW_RATES = [0.5, 1] as const;

// ---------------------------------------------------------------- the wind

/** "from the southwest at 12 mph", "calm". Speeds are miles an hour. */
export function windWords(hour: { wind: number; from?: number | null | undefined }): string {
  if (isCalm(hour)) return "calm";
  return hour.from == null
    ? `${hour.wind} mph`
    : `from the ${pointOf(hour.from)} at ${hour.wind} mph`;
}
/** How far apart two directions are, 0 to 180. */
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
/** From here on, another direction is another wind. */
const TURNED = 65;
/** Gusts under this aren't worth a sentence. */
const GUSTY = 20;

/**
 * The wind over the rest of the day: "Wind from the south at 15 mph, turning west about 5 PM,
 * with gusts to 32 about 4 PM. Calmer after 8 PM."
 */
export function windDayWords(hours: readonly HourAhead[], zone: Zone): string | null {
  const rest = restOfDay(hours, zone);
  const all = rest.hours;
  if (!all.length) return null;
  const blowing = all.filter((h) => !isCalm(h));
  if (!blowing.length) return `Calm ${rest.span}.`;
  const at = (n: number) => clockOf((all[n] as HourAhead).at, zone);
  const speed = Math.round(sum(blowing.map((h) => h.wind)) / blowing.length);
  const start = windFrom(blowing.slice(0, 3));
  const end = windFrom(blowing.slice(-3));
  let turning = "";
  if (start !== null && end !== null && apart(start, end) >= TURNED) {
    // The first hour from which it stays nearer to where it ends up.
    let n = all.length;
    while (n > 0) {
      const { from, wind } = all[n - 1] as HourAhead;
      if (from != null && wind >= 4 && apart(from, end) > apart(from, start)) break;
      n--;
    }
    if (n > 0 && n < all.length) turning = `, turning ${pointOf(end)} about ${at(n)}`;
  }
  const from = turning ? start : windFrom(blowing);
  const peak = top(all);
  const strong = peak >= GUSTY && peak >= speed + 8;
  const peakAt = all.findIndex((h) => Math.max(h.gusts, h.wind) === peak);
  const gusts = strong
    ? `, with gusts to ${peak} ${peakAt === 0 ? "now" : `about ${at(peakAt)}`}`
    : "";
  const lively = (h: HourAhead) => Math.max(h.gusts, h.wind) >= peak * 0.65;
  const [starts, stops] = [all.findIndex(lively), all.findLastIndex(lively) + 1];
  const change = !strong
    ? ""
    : stops <= all.length - 2
      ? ` Calmer after ${at(stops)}.`
      : starts >= 2
        ? ` It picks up about ${at(starts)}.`
        : "";
  const origin = from === null ? "Wind from changing directions" : `Wind from the ${pointOf(from)}`;
  return `${origin} at ${speed} mph${turning}${gusts}.${change}`;
}

/** Whether a day or an hour has snow that counts. */
export const hasSnow = (h: { snow: number }): boolean => h.snow >= SNOW_COUNTS;
