// What the weather page shows, in words both sides use. server/outlook.ts asks for it.
//
// Each part can be missing on its own. Null means that Cody couldn't ask, or that the answer
// is too old. `inTime` takes away what is over or too old, so a page that stays open never
// shows an old number as the one for now.

import {
  isFresh,
  isWindy,
  type NearDevice,
  type SkyNow,
  type WeatherKind,
  type WeatherNow,
  weatherWord,
} from "./weather.ts";

export const HOUR_MS = 3_600_000;
export const FORECAST_DAYS = 7;

export interface HourAhead extends SkyNow {
  /** When the hour starts, as an ISO time. */
  at: string;
  /** Degrees Fahrenheit, whole. */
  temperature: number;
  feelsLike: number;
  /** The chance that something falls, in percent. */
  chance: number | null;
  /** Inches of rain and melted snow. */
  rain: number;
  /** Inches of new snow. */
  snow: number;
  /** Whether the sun is up. */
  light: boolean;
}
export interface DayAhead {
  /** YYYY-MM-DD, in the family's timezone. */
  date: string;
  kind: WeatherKind;
  strength: number;
  high: number;
  low: number;
  chance: number | null;
  /** Inches of rain and melted snow. */
  rain: number;
  /** Inches of new snow. */
  snow: number;
  wind: number;
  gusts: number;
  sunrise: string;
  sunset: string;
}
export interface Forecast {
  /** When Cody asked. */
  at: string;
  /** This hour, and every hour until the seventh day is over. */
  hours: HourAhead[];
  /** Today and the six days after it. */
  days: DayAhead[];
  /** Inches in the seven days before today. It comes from the forecast, not from a gauge. */
  rainBefore: number | null;
}

/** An official warning, watch or advisory from the National Weather Service, word for word. */
export interface Warning {
  id: string;
  /** "Winter Storm Warning". */
  event: string;
  severity: "Extreme" | "Severe" | "Moderate" | "Minor" | "Unknown";
  headline: string;
  description: string;
  instruction: string | null;
  starts: string;
  /** After this it is over, and nobody may show it. */
  ends: string;
  /** Its text on weather.gov. */
  url: string;
}
export interface Warnings {
  /**
   * "checked": the list is what counts now. "unknown": Cody couldn't check, which is not the
   * same as no warning, and the list has what it knew before. "elsewhere": the National
   * Weather Service only covers the United States.
   */
  state: "checked" | "unknown" | "elsewhere";
  /** The last time Cody could check. */
  at: string | null;
  list: Warning[];
}

export interface AirHour {
  at: string;
  /** The air quality index of the United States. */
  aqi: number;
  /** Fine particles, which is what smoke is made of, in micrograms in a cubic meter. */
  fine: number;
}
export interface Air {
  at: string;
  hours: AirHour[];
}

export interface MountainDay {
  date: string;
  kind: WeatherKind;
  strength: number;
  high: number;
  low: number;
  snow: number;
  gusts: number;
  /** Feet. About how far down snow falls, at its lowest and its highest that day. */
  snowLevel: { low: number; high: number } | null;
}
export interface Tide {
  at: string;
  high: boolean;
  /** Feet over the mean lower low water, as a chart counts. It can be less than zero. */
  height: number;
}

/** A mountain or a tide station somebody can pick. */
export interface PlaceFound {
  kind: PlaceKind;
  name: string;
  region: string | null;
  latitude: number;
  longitude: number;
  /** Feet. */
  elevation: number | null;
  station: string | null;
  /** Its timezone. Null until somebody picks it. */
  zone: string | null;
}
export type PlaceKind = "mountain" | "water";
interface PlaceBase {
  id: number;
  name: string;
  region: string | null;
  zone: string;
}
/** A place the family picked. The part is null when Cody couldn't ask. */
export type PlaceAhead =
  | (PlaceBase & {
      kind: "mountain";
      elevation: number | null;
      days: MountainDay[] | null;
      at: string | null;
    })
  | (PlaceBase & { kind: "water"; tides: Tide[] | null });

export interface WeatherPage {
  /** The family's town, or null when nobody has picked one. */
  town: string | null;
  /** Set when this page is for the place of the device that asked, and not for the town. */
  device: NearDevice | null;
  now: WeatherNow | null;
  forecast: Forecast | null;
  warnings: Warnings;
  air: Air | null;
  places: PlaceAhead[];
}

/** An older forecast than this is a guess, so nobody sees it. */
export const FORECAST_GONE_MS = 6 * HOUR_MS;
/** From this age on, the page says how old the forecast is. */
export const FORECAST_OLD_MS = 2 * HOUR_MS;
/** A warning can come at any minute, so a check doesn't count for long. */
export const CHECK_GONE_MS = 15 * 60_000;
/** The most places a family can have. Each one is a question of its own to a service. */
export const MOST_PLACES = 6;

const age = (at: string, when: number) => when - Date.parse(at);
const running = (at: string, when: number) => Date.parse(at) + HOUR_MS > when;

/** What still counts at this moment. The server and the page both ask. */
export function inTime(page: WeatherPage, when: number, zone: string | undefined): WeatherPage {
  const { forecast, warnings, air } = page;
  return {
    ...page,
    now: page.now && isFresh(page.now, when) ? page.now : null,
    forecast: forecast && forecastInTime(forecast, when, zone),
    warnings: {
      ...warnings,
      state:
        warnings.state === "checked" &&
        (warnings.at === null || age(warnings.at, when) >= CHECK_GONE_MS)
          ? "unknown"
          : warnings.state,
      list: warnings.list.filter((w) => Date.parse(w.ends) > when),
    },
    air:
      air && age(air.at, when) < FORECAST_GONE_MS
        ? some({ ...air, hours: air.hours.filter((h) => running(h.at, when)) }, (a) => a.hours)
        : null,
    places: page.places.map((place) => {
      if (place.kind === "water") {
        const left = place.tides?.filter((t) => Date.parse(t.at) > when);
        return { ...place, tides: left?.length ? left : null };
      }
      const old = place.at === null || age(place.at, when) >= FORECAST_GONE_MS;
      const there = dayOf(when, place.zone);
      const days = old ? null : place.days?.filter((d) => d.date >= there);
      return { ...place, days: days?.length ? days : null };
    }),
  };
}
const some = <T>(part: T, list: (part: T) => unknown[]): T | null =>
  list(part).length ? part : null;

/** The most of these that falls in a day is what the day is called. */
const WETTEST: readonly WeatherKind[] = ["thunder", "snow", "rain", "drizzle"];

/**
 * Today, for the hours that are left. The service counts the whole day, so rain that is over
 * would stand beside "Dry for the rest of the day".
 */
function restOf(day: DayAhead, hours: readonly HourAhead[]): DayAhead {
  if (!hours.length) return day;
  const most = (of: (h: HourAhead) => number) => Math.max(...hours.map(of));
  const wet = WETTEST.find((kind) => hours.some((h) => h.kind === kind));
  const count = (kind: WeatherKind) => hours.filter((h) => h.kind === kind).length;
  const kind =
    wet ??
    hours.reduce(
      (best, h) => (count(h.kind) > count(best) ? h.kind : best),
      hours[0]?.kind ?? day.kind,
    );
  const chances = hours.flatMap((h) => h.chance ?? []);
  const sum = (of: (h: HourAhead) => number) => hours.reduce((all, h) => all + of(h), 0);
  return {
    ...day,
    kind,
    strength: Math.max(...hours.map((h) => (h.kind === kind ? h.strength : 0))),
    high: most((h) => h.temperature),
    low: -most((h) => -h.temperature),
    chance: chances.length ? Math.max(...chances) : null,
    // What a dry hour measures is too little to call rain.
    rain: wet ? sum((h) => h.rain) : 0,
    snow: wet ? sum((h) => h.snow) : 0,
    wind: most((h) => h.wind),
    gusts: most((h) => h.gusts),
  };
}

/** The forecast from this hour on, or null when it is too old to use. */
export function forecastInTime(
  f: Forecast,
  when: number,
  zone: string | undefined,
): Forecast | null {
  if (age(f.at, when) >= FORECAST_GONE_MS) return null;
  const today = dayOf(when, zone);
  const hours = f.hours.filter((h) => running(h.at, when));
  const left = hours.filter((h) => dayOf(h.at, zone) === today);
  const days = f.days
    .filter((d) => d.date >= today)
    .map((d) => (d.date === today ? restOf(d, left) : d));
  // After midnight the seven days before today are other days.
  const rainBefore = f.days[0]?.date === today ? f.rainBefore : null;
  return hours.length && days.length ? { ...f, hours, days, rainBefore } : null;
}

// ---------------------------------------------------------------- words

/** A new formatter takes longer than a hundred uses of it, and a drag asks for hundreds. */
function formats(locale: string, options: Intl.DateTimeFormatOptions) {
  const kept = new Map<string | undefined, Intl.DateTimeFormat>();
  return (when: number | string, zone: string | undefined): string => {
    let format = kept.get(zone);
    if (!format) {
      format = new Intl.DateTimeFormat(locale, { ...options, timeZone: zone });
      kept.set(zone, format);
    }
    return format.format(new Date(when));
  };
}
/** The date somewhere, YYYY-MM-DD. */
export const dayOf = formats("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" });
const clock = formats("en-US", { hour: "numeric", minute: "2-digit" });
/** "3 PM", or "3:40 PM" when it isn't on the hour. */
export const clockOf = (when: number | string, zone: string | undefined): string =>
  clock(when, zone).replace(":00", "");
const hour24 = formats("en-US", { hour: "2-digit", hourCycle: "h23" });
/** The hour on the clock there, 0 to 23. */
export const hourIn = (when: number | string, zone: string | undefined): number =>
  Number(hour24(when, zone));

/** Whether something falls in this weather. */
export const isWet = ({ kind }: { kind: WeatherKind }): boolean =>
  kind === "rain" || kind === "drizzle" || kind === "snow" || kind === "thunder";

/** "Rain", "Partly cloudy", for a day or an hour in a list. */
export function kindWord(sky: Pick<SkyNow, "kind" | "strength" | "wind" | "gusts">): string {
  switch (sky.kind) {
    case "thunder":
      return "Thunder";
    case "rain":
      return sky.strength >= 1 ? "Hard rain" : "Rain";
    case "snow":
      return sky.strength >= 1 ? "Heavy snow" : "Snow";
    case "drizzle":
      return "Drizzle";
    case "fog":
      return "Fog";
    default:
      if (isWindy(sky)) return "Windy";
      return { clear: "Clear", partly: "Partly cloudy", cloudy: "Cloudy" }[sky.kind];
  }
}

/** "44° and raining", for an hour ahead as for now. */
export const hourWords = (hour: HourAhead | WeatherNow): string =>
  `${hour.temperature}° and ${weatherWord(hour as WeatherNow)}`;

/** A dry hour between two wet ones doesn't end the rain. */
const GAP = 2;
/** From this chance on, a dry forecast isn't sure enough to say "dry" and no more. */
const UNSURE = 30;
/** From this hour on, "today" is over soon, so the sentence is about the night. */
const EVENING = 20;

/**
 * One sentence about what falls in the rest of the day: "Rain until 3 PM, then dry." It ends
 * at midnight. After eight in the evening it goes on to six in the morning.
 */
export function wetWords(hours: HourAhead[], zone: string | undefined): string | null {
  const first = hours[0];
  if (!first) return null;
  const today = dayOf(first.at, zone);
  const hourOf = (h: HourAhead) => hourIn(h.at, zone);
  const night = hourOf(first) >= EVENING;
  const rest = night
    ? hours.slice(0, 24 - hourOf(first) + 6)
    : hours.filter((h) => dayOf(h.at, zone) === today);
  const span = night ? "tonight" : hourOf(first) < 5 ? "all day" : "for the rest of the day";

  const spells: Array<{ from: number; to: number }> = [];
  rest.forEach((h, n) => {
    if (!isWet(h)) return;
    const last = spells.at(-1);
    if (last && n - last.to < GAP) last.to = n + 1;
    else spells.push({ from: n, to: n + 1 });
  });
  const [one, two] = spells;
  if (!one) {
    const chance = Math.max(0, ...rest.map((h) => h.chance ?? 0));
    return chance < UNSURE
      ? `Dry ${span}.`
      : `Probably dry ${span}, with a ${chance}% chance of rain.`;
  }
  const wet = rest.filter(isWet);
  const kinds = new Set(wet.map((h) => h.kind));
  const what =
    kinds.has("snow") && kinds.size > 1
      ? "Snow and rain"
      : kinds.has("snow")
        ? "Snow"
        : kinds.has("thunder")
          ? "Thunder and rain"
          : kinds.has("rain")
            ? "Rain"
            : "Drizzle";
  const at = (n: number) => clockOf((rest[n] as HourAhead).at, zone);
  const goesOn = (spell: { to: number }) => spell.to >= rest.length;
  if (two) {
    const last = spells.at(-1) as { to: number };
    return goesOn(last)
      ? `${what} on and off ${span}.`
      : `${what} on and off until ${at(last.to)}, then dry.`;
  }
  if (one.from === 0) {
    return goesOn(one) ? `${what} ${span}.` : `${what} until ${at(one.to)}, then dry.`;
  }
  return goesOn(one)
    ? `Dry until ${at(one.from)}, then ${what.toLowerCase()}.`
    : `${what} from ${at(one.from)} to ${at(one.to)}. Dry before and after.`;
}

/** "35° to 49°", or "49°" when it stays the same, as late in the evening. */
export const rangeWords = (day: Pick<DayAhead, "low" | "high">): string =>
  day.low === day.high ? `${day.high}°` : `${day.low}° to ${day.high}°`;

/** Tags that say a chore is outdoors. A family makes the tag itself. */
const OUTDOORS = ["outside", "outdoor", "outdoors"];
export const isOutdoors = (chore: { tags: ReadonlyArray<{ name: string }> }): boolean =>
  chore.tags.some((tag) => OUTDOORS.includes(tag.name.trim().toLowerCase()));

/** Rain under this doesn't stop anybody. */
const DRY = 0.02;
const isDry = (day: DayAhead) => day.rain < DRY && day.snow < 0.1 && (day.chance ?? 0) < 40;
/** Lower is better outdoors. Every inch counts for more than any chance does. */
const badness = (day: DayAhead) =>
  day.rain * 300 + day.snow * 100 + (day.chance ?? 0) + (isWindy(day) ? 60 : 0);

/**
 * The best day for a chore outdoors, and whether it is a dry one. The earliest wins when two
 * are about as good. Null without days.
 */
export function driestDay(days: readonly DayAhead[]): { day: DayAhead; dry: boolean } | null {
  const [first, ...rest] = days;
  if (!first) return null;
  const day = rest.reduce((best, d) => (badness(d) < badness(best) - 10 ? d : best), first);
  return { day, dry: isDry(day) };
}

/**
 * The line in the morning brief. It says when it was asked, because a brief is read all day:
 * "The forecast at 7 AM: rain until 3 PM, then dry. 35° to 49°."
 */
export function briefWeather(f: Forecast, when: number, zone: string): string | null {
  const now = forecastInTime(f, when, zone);
  const [today] = now?.days ?? [];
  const words = now && wetWords(now.hours, zone);
  if (!today || !words) return null;
  return `The forecast at ${clockOf(f.at, zone)}: ${words[0]?.toLowerCase()}${words.slice(1)} ${rangeWords(today)}.`;
}

/** The names the Environmental Protection Agency gives to each part of the index. */
const AQI: ReadonlyArray<readonly [upTo: number, name: string]> = [
  [50, "Good"],
  [100, "Moderate"],
  [150, "Unhealthy for sensitive groups"],
  [200, "Unhealthy"],
  [300, "Very unhealthy"],
];
export const aqiName = (aqi: number): string =>
  AQI.find(([upTo]) => aqi <= upTo)?.[1] ?? "Hazardous";

/** Rain in inches: "0.4 in", "under 0.05 in", or null when none falls. */
export function inches(amount: number): string | null {
  if (amount < 0.005) return null;
  if (amount < 0.05) return "under 0.05 in";
  return `${amount.toFixed(amount < 1 ? 2 : 1).replace(/(\.\d)0$/, "$1")} in`;
}
export const feet = (height: number): string => `${Math.round(height).toLocaleString("en-US")} ft`;

/** What each service asks for, near its numbers. */
export const SOURCES = {
  air: {
    text: "Copernicus Atmosphere Monitoring Service",
    url: "https://atmosphere.copernicus.eu/",
  },
  smoke: { text: "AirNow's fire and smoke map", url: "https://fire.airnow.gov/" },
  warnings: { text: "National Weather Service", url: "https://www.weather.gov/" },
  tides: { text: "NOAA Tides and Currents", url: "https://tidesandcurrents.noaa.gov/" },
} as const;
