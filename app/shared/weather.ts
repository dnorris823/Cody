// The weather where the family lives, in words both sides use. server/weather.ts asks for it.
// Nothing here draws. A theme reads `kind` and the numbers and makes its own picture, and a
// page about the weather can read the same answer.

import type { DayAhead, HourAhead } from "./forecast.ts";

export type WeatherKind =
  | "clear"
  | "partly"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "thunder";

export interface WeatherNow {
  /** When this was true, as an ISO time. See `isFresh`. */
  at: string;
  /** Degrees Fahrenheit, whole. */
  temperature: number;
  feelsLike: number;
  kind: WeatherKind;
  /** How hard it comes down, 0 to 1. Zero for a dry kind. */
  strength: number;
  /** How much of the sky is covered, 0 to 1. */
  cloud: number;
  /** Miles an hour. */
  wind: number;
  gusts: number;
  /** Where the wind comes from, in degrees. 0 is north and 90 is east. */
  from?: number | null;
}

/**
 * What a picture needs of the weather. It has no temperature, because a person can pick the
 * weather in a picture, and then nobody may read it out as the real one.
 */
export type SkyNow = Pick<WeatherNow, "kind" | "strength" | "cloud" | "wind" | "gusts">;

/** The picture has the weather outside. Any other value is a key of `PICTURE_WEATHER`. */
export const OUTSIDE = "outside";
const sky = (kind: WeatherKind, cloud: number, strength = 0, wind = 5): SkyNow => ({
  kind,
  cloud,
  strength,
  wind,
  gusts: Math.round(wind * 1.5),
});
/** The weather a person can pick for the picture. Each one looks different. */
export const PICTURE_WEATHER = {
  clear: { label: "Clear", sky: sky("clear", 0) },
  partly: { label: "Partly cloudy", sky: sky("partly", 0.45) },
  cloudy: { label: "Cloudy", sky: sky("cloudy", 1) },
  wind: { label: "Wind", sky: sky("clear", 0.3, 0, 26) },
  fog: { label: "Fog", sky: sky("fog", 0.8) },
  drizzle: { label: "Drizzle", sky: sky("drizzle", 1, 0.25) },
  rain: { label: "Rain", sky: sky("rain", 1, 0.7) },
  "hard-rain": { label: "Hard rain", sky: sky("rain", 1, 1, 18) },
  thunder: { label: "Thunder", sky: sky("thunder", 1, 0.7, 14) },
  snow: { label: "Snow", sky: sky("snow", 1, 0.7) },
  "hard-snow": { label: "Hard snow", sky: sky("snow", 1, 1, 16) },
} as const satisfies Record<string, { label: string; sky: SkyNow }>;
export type PictureWeather = keyof typeof PICTURE_WEATHER;

export const isPictureWeather = (value: unknown): value is PictureWeather =>
  typeof value === "string" && Object.hasOwn(PICTURE_WEATHER, value);

/** The choice that looks most like the weather outside. Rain when nobody knows it. */
export function pictureLike(now: SkyNow | null): PictureWeather {
  if (!now) return "rain";
  if (now.kind === "rain") return now.strength >= 1 ? "hard-rain" : "rain";
  if (now.kind === "snow") return now.strength >= 1 ? "hard-snow" : "snow";
  if (["clear", "partly", "cloudy"].includes(now.kind) && isWindy(now)) return "wind";
  return now.kind;
}

/** A place somebody can pick. The search finds several with one name. */
export interface Town {
  name: string;
  /** The state, or the country outside the United States. */
  region: string | null;
  latitude: number;
  longitude: number;
}

/**
 * Where a device is. It lives in that browser and in the body of a request, and nowhere else.
 * An answer never has it.
 */
export interface DeviceAt {
  latitude: number;
  longitude: number;
  /** How long ago the device was there, in milliseconds. Its clock may be wrong. */
  age: number;
}
/** From this age on, everything says when the device was there. */
export const DEVICE_OLD_MS = 60 * 60_000;
/** After this, a device goes back to the family's town. */
export const DEVICE_GONE_MS = 24 * 60 * 60_000;
export const deviceInUse = ({ age }: Pick<DeviceAt, "age">): boolean => age < DEVICE_GONE_MS;
/** The nearest 0.02 degrees, which is within a mile. The browser and the server both do it. */
export const rounded = (degrees: number): number => Math.round(degrees * 50) / 50;

/** The place a device's weather is for, in an answer. */
export interface NearDevice {
  /** The nearest town, or null when none is near. */
  name: string | null;
  region: string | null;
  /** The timezone there. */
  zone: string;
}
/** "in Fernhollow", or "near this device" when no town is near. */
export const nearWords = (device: NearDevice): string =>
  device.name ? `in ${device.name}` : "near this device";

export interface WeatherAnswer {
  /** The family's town, or null when nobody has picked one. */
  town: string | null;
  /** Set when this weather is for the place of the device that asked, and not for the town. */
  device: NearDevice | null;
  /** Null when there is no place, or the forecast service didn't answer. */
  now: WeatherNow | null;
  /** The seven days, for the marks on Today and the hint on an outdoor chore. */
  ahead: DaysAhead | null;
  /** The same days in the family's town. Only here when `device` is set. The chores are there. */
  home?: DaysAhead | null;
}
export interface DaysAhead {
  at: string;
  days: DayAhead[];
  /** The rest of today and the night, for the line under the date. */
  hours?: HourAhead[] | undefined;
}

/** Older weather than this is a guess, so nobody sees it. */
export const FRESH_MS = 90 * 60_000;
export const isFresh = (now: WeatherNow, when = Date.now()): boolean =>
  when - Date.parse(now.at) < FRESH_MS;

/** Wind that a person notices from indoors. */
export const WINDY = { wind: 20, gusts: 32 };
export const isWindy = (now: Pick<WeatherNow, "wind" | "gusts">): boolean =>
  now.wind >= WINDY.wind || now.gusts >= WINDY.gusts;

/** What a weather code from the World Meteorological Organization means here. */
export function kindOf(code: number): { kind: WeatherKind; strength: number } {
  const is = (kind: WeatherKind, strength = 0) => ({ kind, strength });
  if (code === 0 || code === 1) return is("clear");
  if (code === 2) return is("partly");
  if (code === 45 || code === 48) return is("fog");
  if (code >= 51 && code <= 57) return is("drizzle", 0.25);
  if ([61, 66, 80].includes(code)) return is("rain", 0.45);
  if ([63, 81].includes(code)) return is("rain", 0.7);
  if ([65, 67, 82].includes(code)) return is("rain", 1);
  if ([71, 77, 85].includes(code)) return is("snow", 0.4);
  if (code === 73) return is("snow", 0.7);
  if (code === 75 || code === 86) return is("snow", 1);
  if (code >= 95 && code <= 99) return is("thunder", code === 95 ? 0.7 : 1);
  return is("cloudy");
}

/** "raining", to follow a temperature and "and". */
export function weatherWord(now: WeatherNow): string {
  const { kind, strength } = now;
  if (kind === "thunder") return "thundering";
  if (kind === "rain") return strength >= 1 ? "raining hard" : "raining";
  if (kind === "snow") return strength >= 1 ? "snowing hard" : "snowing";
  if (kind === "drizzle") return "drizzling";
  if (kind === "fog") return "foggy";
  if (isWindy(now)) return "windy";
  if (kind === "partly") return "partly cloudy";
  return kind;
}

/** "44° and raining". */
export const weatherWords = (now: WeatherNow): string =>
  `${now.temperature}° and ${weatherWord(now)}`;

/** Open-Meteo's terms ask for these two, near the weather and near the search. */
export const CREDITS = {
  weather: { text: "Weather data by Open-Meteo.com", url: "https://open-meteo.com/" },
  license: { text: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
  towns: { text: "GeoNames", url: "https://www.geonames.org/" },
} as const;
