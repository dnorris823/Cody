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
export const QUARTER_MS = HOUR_MS / 4;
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
  /** Where the wind comes from, in degrees. 0 is north and 90 is east. */
  from?: number | null;
  /** Whether the sun is up. */
  light: boolean;
}
/** What falls in a quarter of an hour. */
export interface QuarterAhead {
  /** When it starts, as an ISO time. */
  at: string;
  /** Inches of rain and melted snow. */
  rain: number;
  snow: number;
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
  /** Where most of the wind comes from, in degrees. */
  from?: number | null;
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
  /**
   * The next hours in steps of 15 minutes. Left out where the service only cuts its hours into
   * four, because then the steps say no more than the hours do.
   */
  soon?: QuarterAhead[] | undefined;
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
    from: windFrom(hours),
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
  const soon = f.soon?.filter((q) => Date.parse(q.at) + QUARTER_MS > when);
  return hours.length && days.length ? { ...f, hours, days, soon } : null;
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
  return `${tenths(amount)} in`;
}
/** Snow in inches, by the whole inch from one on: "0.5 in", "2 in". Null for a few flakes. */
export function snowInches(amount: number): string | null {
  if (amount < SNOW_COUNTS) return null;
  return amount < 0.95 ? `${tenths(amount)} in` : `${Math.round(amount)} in`;
}
const tenths = (amount: number) => String(Number(Math.max(0.1, amount).toFixed(1)));
/** Less snow than this is a few flakes. */
export const SNOW_COUNTS = 0.1;
/** An inch of water makes seven inches of snow, as Open-Meteo counts. */
const SNOW_PER_WATER = 7;
/** The rain alone, without the melted snow. */
export const rainOnly = ({ rain, snow }: { rain: number; snow: number }): number => {
  const left = rain - snow / SNOW_PER_WATER;
  return left < 0.005 ? 0 : left;
};

/** Under this many miles an hour it is calm, and where the wind comes from means nothing. */
const CALM = 4;
export const isCalm = ({ wind }: { wind: number }): boolean => wind < CALM;
/**
 * Where the wind comes from over some hours, in degrees. It adds the hours up as arrows, so 350°
 * and 10° make north. Null when it is calm, or when it blows from everywhere.
 */
export function windFrom(
  hours: ReadonlyArray<{ wind: number; from?: number | null | undefined }>,
): number | null {
  let [east, north, all] = [0, 0, 0];
  for (const { wind, from } of hours) {
    if (from == null || wind < CALM) continue;
    const angle = (from * Math.PI) / 180;
    east += Math.sin(angle) * wind;
    north += Math.cos(angle) * wind;
    all += wind;
  }
  if (all === 0 || Math.hypot(east, north) < all * 0.4) return null;
  return Math.round((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
}
const POINTS = [
  "north",
  "northeast",
  "east",
  "southeast",
  "south",
  "southwest",
  "west",
  "northwest",
] as const;
/** "southwest", for where the wind comes from. */
export const pointOf = (from: number): string => POINTS[Math.round(from / 45) % 8] as string;

export const feet = (height: number): string => `${Math.round(height).toLocaleString("en-US")} ft`;

/** What each service asks for, near its numbers. */
export const SOURCES = {
  air: {
    text: "Copernicus Atmosphere Monitoring Service",
    url: "https://atmosphere.copernicus.eu/",
  },
  smoke: { text: "AirNow's fire and smoke map", url: "https://fire.airnow.gov/" },
  warnings: { text: "National Weather Service", url: "https://www.weather.gov/" },
  past: {
    text: "ERA5, Copernicus Climate Change Service",
    url: "https://climate.copernicus.eu/",
  },
  map: { text: "Natural Earth", url: "https://www.naturalearthdata.com/" },
  tides: { text: "NOAA Tides and Currents", url: "https://tidesandcurrents.noaa.gov/" },
} as const;
