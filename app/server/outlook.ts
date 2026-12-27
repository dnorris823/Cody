// Everything on the weather page (docs/DECISIONS.md, 2026-12-25): the forecast, official
// warnings, the air, mountains and tides. server/weather.ts has the weather now and the town.
//
// The same rules hold for every service here. Only the server asks. A service gets a place
// rounded to 0.02 degrees and a client name that says nothing. Answers stay in memory, and
// Cody asks again only when somebody looks and the last one is old. Each part fails alone.

import { z } from "zod";
import { addDays } from "../shared/calendarDates.ts";
import {
  type Air,
  dayOf,
  FORECAST_DAYS,
  type Forecast,
  forecastInTime,
  HOUR_MS,
  inTime,
  type MountainDay,
  type PlaceAhead,
  type PlaceFound,
  QUARTER_MS,
  type QuarterAhead,
  type Tide,
  type Warning,
  type Warnings,
  type WeatherPage,
} from "../shared/forecast.ts";
import type { Radar } from "../shared/radar.ts";
import type { RainSoFar } from "../shared/rainSoFar.ts";
import { briefWeather, restOfDay } from "../shared/skyWords.ts";
import {
  type DeviceAt,
  deviceInUse,
  kindOf,
  rounded,
  type Town,
  type WeatherAnswer,
} from "../shared/weather.ts";
import type { Db } from "./db.ts";
import { pastRain } from "./pastRain.ts";
import { type RadarSource, radarSource } from "./radar.ts";
import { nearestTown } from "./towns.ts";
import {
  HEADERS,
  keeper,
  keyOf,
  openMeteo,
  readTown,
  TIMEOUT_MS,
  townInFull,
  type Weather,
  WeatherError,
} from "./weather.ts";
import { listPlaces, type SavedPlace } from "./weatherPlaces.ts";

const FORECAST = "https://api.open-meteo.com/v1/forecast";
const AIR = "https://air-quality-api.open-meteo.com/v1/air-quality";
const ALERTS = "https://api.weather.gov/alerts/active";
const STATIONS =
  "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions";
const TIDES = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter";

const MINUTE = 60_000;
/** How long each answer counts before Cody asks again. */
export const KEEP = {
  forecast: 30 * MINUTE,
  warnings: 3 * MINUTE,
  air: HOUR_MS,
  mountain: HOUR_MS,
  tides: 12 * HOUR_MS,
  stations: 7 * 24 * HOUR_MS,
};
/** After no answer, the next question waits this long. */
export const RETRY = 2 * MINUTE;

type Place = Pick<Town, "latitude" | "longitude">;
export interface Outlook {
  forecast: (town: Place, zone: string, at?: number) => Promise<Forecast | null>;
  warnings: (town: Place, at?: number) => Promise<Warnings>;
  air: (town: Place, at?: number) => Promise<Air | null>;
  mountain: (place: SavedPlace, at?: number) => Promise<{ at: string; days: MountainDay[] } | null>;
  tides: (place: SavedPlace, at?: number) => Promise<Tide[] | null>;
  /** Mountains, passes and ski areas with this name. */
  findMountains: (text: string) => Promise<PlaceFound[]>;
  /** Tide stations with this name, or the nearest ones when `text` is empty. */
  findStations: (text: string, near: Place | null, at?: number) => Promise<PlaceFound[]>;
  /** One station, and the timezone it is in. */
  station: (id: string, at?: number) => Promise<PlaceFound>;
  /** How much rain fell since October 1, next to what is normal. */
  rain: (town: Place, zone: string, at?: number) => Promise<RainSoFar | null>;
  /** Drops what Cody knows about this place. */
  forget: (place: Place) => void;
}
export type WeatherSources = Weather & Outlook & RadarSource;

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();
const percent = (n: number) => Math.min(1, Math.max(0, n / 100));

const list = (item: z.ZodType<number>) => z.array(item.nullable());
const nums = list(z.number());
const forecastAnswer = z.object({
  hourly: z.object({
    time: z.array(z.number()),
    temperature_2m: nums,
    apparent_temperature: nums,
    weather_code: nums,
    cloud_cover: nums,
    wind_speed_10m: nums,
    wind_gusts_10m: nums,
    precipitation_probability: nums,
    precipitation: nums,
    snowfall: nums,
    is_day: nums,
    wind_direction_10m: nums.optional(),
  }),
  minutely_15: z
    .object({ time: z.array(z.number()), precipitation: nums, snowfall: nums })
    .optional(),
  daily: z.object({
    time: z.array(z.number()),
    weather_code: nums,
    temperature_2m_max: nums,
    temperature_2m_min: nums,
    precipitation_probability_max: nums,
    precipitation_sum: nums,
    snowfall_sum: nums,
    wind_speed_10m_max: nums,
    wind_gusts_10m_max: nums,
    sunrise: nums,
    sunset: nums,
    wind_direction_10m_dominant: nums.optional(),
  }),
});
const airAnswer = z.object({
  hourly: z.object({ time: z.array(z.number()), us_aqi: nums, pm2_5: nums }),
});
const mountainAnswer = z.object({
  hourly: z.object({ time: z.array(z.number()), freezing_level_height: nums }),
  daily: z.object({
    time: z.array(z.number()),
    weather_code: nums,
    temperature_2m_max: nums,
    temperature_2m_min: nums,
    snowfall_sum: nums,
    wind_gusts_10m_max: nums,
  }),
});
const time = z.string().refine((s) => !Number.isNaN(Date.parse(s)));
const alertsAnswer = z.object({
  features: z.array(
    z.object({
      properties: z.object({
        id: z.string(),
        status: z.string(),
        messageType: z.string(),
        event: z.string(),
        severity: z.string(),
        headline: z.string().nullish(),
        description: z.string().nullish(),
        instruction: z.string().nullish(),
        effective: time,
        onset: time.nullish(),
        ends: time.nullish(),
        expires: time,
        parameters: z.record(z.string(), z.array(z.string())).nullish(),
      }),
    }),
  ),
});
const stationsAnswer = z.object({
  stations: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      state: z.string().nullish(),
      lat: z.number(),
      lng: z.number(),
    }),
  ),
});
const tidesAnswer = z.object({
  predictions: z.array(z.object({ t: z.string(), v: z.string(), type: z.string() })),
});
const mountainsFound = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        elevation: z.number().optional(),
        timezone: z.string(),
        country_code: z.string().optional(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        admin2: z.string().optional(),
      }),
    )
    .default([]),
});

const FEET = 3.28084;
/** Snow falls on for about this far under the height where it freezes. */
const UNDER_FREEZING = 1000;
const hundreds = (height: number) => Math.max(0, Math.round(height / 100) * 100);
const SEVERITIES = ["Extreme", "Severe", "Moderate", "Minor", "Unknown"] as const;

/** How many quarters of an hour to ask for. The page shows four hours of them. */
const QUARTERS = 28;
/**
 * What falls in each quarter of an hour. Null when the service has only hours there. Then it
 * cuts each hour into four that are the same, and so finer steps would be made up.
 */
export function quarters(
  time: readonly number[],
  rain: ReadonlyArray<number | null>,
  snow: ReadonlyArray<number | null>,
): QuarterAhead[] | undefined {
  // Each number is about the quarter before its time.
  const steps = time.map((seconds, n) => ({
    at: iso(seconds - QUARTER_MS / 1000),
    rain: rain[n] ?? 0,
    snow: snow[n] ?? 0,
  }));
  const wet = steps.some((s) => s.rain > 0 || s.snow > 0);
  const real = steps.some((s, n) => {
    const next = steps[n + 1];
    const same = Math.floor(Date.parse(s.at) / HOUR_MS);
    return (
      next &&
      Math.floor(Date.parse(next.at) / HOUR_MS) === same &&
      (Math.abs(next.rain - s.rain) > 0.0005 || Math.abs(next.snow - s.snow) > 0.0005)
    );
  });
  return !wet || real ? steps : undefined;
}

/** The place is outside of what this service covers. */
class Elsewhere extends Error {
  override name = "Elsewhere";
}

export function outlook(fetchFn: typeof fetch = fetch): Outlook {
  const ask = async (url: string, query: Record<string, string> = {}): Promise<unknown> => {
    const params = new URLSearchParams(query).toString();
    const res = await fetchFn(params ? `${url}?${params}` : url, {
      headers: HEADERS,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      if (url === ALERTS && res.status === 400) throw new Elsewhere();
      throw new WeatherError(`The service answered ${res.status}`);
    }
    return res.json();
  };
  const at2 = (place: Place) => ({
    latitude: rounded(place.latitude).toFixed(2),
    longitude: rounded(place.longitude).toFixed(2),
  });
  const UNITS = {
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
    precipitation_unit: "inch",
    timeformat: "unixtime",
  };

  const past = pastRain(ask, RETRY);
  const keptForecast = keeper<Forecast>("forecast", KEEP.forecast, RETRY);
  const keptWarnings = keeper<Warning[] | "elsewhere">(
    "answer about warnings",
    KEEP.warnings,
    RETRY,
  );
  const keptAir = keeper<Air>("air quality", KEEP.air, RETRY);
  const keptMountain = keeper<MountainDay[]>("mountain weather", KEEP.mountain, RETRY);
  const keptTides = keeper<Tide[]>("tides", KEEP.tides, RETRY);
  const keptStations = keeper<z.infer<typeof stationsAnswer>["stations"]>(
    "list of tide stations",
    KEEP.stations,
    RETRY,
  );

  async function askForecast(place: Place, zone: string, at: number): Promise<Forecast> {
    const {
      hourly: h,
      daily: d,
      minutely_15: q,
    } = forecastAnswer.parse(
      await ask(FORECAST, {
        ...at2(place),
        ...UNITS,
        hourly: Object.keys(forecastAnswer.shape.hourly.shape).slice(1).join(),
        daily: Object.keys(forecastAnswer.shape.daily.shape).slice(1).join(),
        minutely_15: "precipitation,snowfall",
        forecast_minutely_15: String(QUARTERS),
        forecast_days: String(FORECAST_DAYS),
        timezone: zone,
      }),
    );
    const today = dayOf(at, zone);
    const hours = h.time.flatMap((seconds, n) => {
      const [temperature, code] = [h.temperature_2m[n], h.weather_code[n]];
      if (seconds * 1000 + HOUR_MS <= at || temperature == null || code == null) return [];
      return {
        at: iso(seconds),
        temperature: Math.round(temperature),
        feelsLike: Math.round(h.apparent_temperature[n] ?? temperature),
        ...kindOf(code),
        cloud: percent(h.cloud_cover[n] ?? 0),
        wind: Math.round(h.wind_speed_10m[n] ?? 0),
        gusts: Math.round(h.wind_gusts_10m[n] ?? 0),
        // These three are about the hour before their time, so the next one is about this hour.
        chance: h.precipitation_probability[n + 1] ?? h.precipitation_probability[n] ?? null,
        rain: h.precipitation[n + 1] ?? h.precipitation[n] ?? 0,
        snow: h.snowfall[n + 1] ?? h.snowfall[n] ?? 0,
        from: h.wind_direction_10m?.[n] ?? null,
        light: h.is_day[n] === 1,
      };
    });
    const days = d.time.flatMap((seconds, n) => {
      const date = dayOf(seconds * 1000, zone);
      const [code, high, low] = [
        d.weather_code[n],
        d.temperature_2m_max[n],
        d.temperature_2m_min[n],
      ];
      const [sunrise, sunset] = [d.sunrise[n], d.sunset[n]];
      if (date < today || code == null || high == null || low == null) return [];
      if (sunrise == null || sunset == null) return [];
      return {
        date,
        ...kindOf(code),
        high: Math.round(high),
        low: Math.round(low),
        chance: d.precipitation_probability_max[n] ?? null,
        rain: d.precipitation_sum[n] ?? 0,
        snow: d.snowfall_sum[n] ?? 0,
        wind: Math.round(d.wind_speed_10m_max[n] ?? 0),
        gusts: Math.round(d.wind_gusts_10m_max[n] ?? 0),
        from: d.wind_direction_10m_dominant?.[n] ?? null,
        sunrise: iso(sunrise),
        sunset: iso(sunset),
      };
    });
    if (!hours.length || !days.length) throw new WeatherError("The forecast is empty");
    return {
      at: new Date(at).toISOString(),
      hours,
      days,
      soon: q && quarters(q.time, q.precipitation, q.snowfall),
    };
  }

  async function askWarnings(place: Place): Promise<Warning[] | "elsewhere"> {
    const { latitude, longitude } = at2(place);
    let answer: z.infer<typeof alertsAnswer>;
    try {
      answer = alertsAnswer.parse(await ask(ALERTS, { point: `${latitude},${longitude}` }));
    } catch (error) {
      if (error instanceof Elsewhere) return "elsewhere";
      throw error;
    }
    return answer.features
      .map((f) => f.properties)
      .filter((p) => p.status === "Actual" && p.messageType !== "Cancel")
      .map((p) => {
        // "WSWPQR" is a product and the office that wrote it.
        const office = /^[A-Z0-9]{3}([A-Z]{3})$/.exec(
          p.parameters?.AWIPSidentifier?.[0]?.trim() ?? "",
        )?.[1];
        const page = "https://forecast.weather.gov/wwamap/wwatxtget.php";
        return {
          id: p.id,
          event: p.event,
          severity: SEVERITIES.find((s) => s === p.severity) ?? "Unknown",
          headline: p.headline ?? p.event,
          description: p.description ?? "",
          instruction: p.instruction ?? null,
          starts: p.onset ?? p.effective,
          ends: p.ends ?? p.expires,
          // The office's own page. It covers a large area, so it doesn't say where the town is.
          url: office
            ? `${page}?${new URLSearchParams({ cwa: office, wwa: p.event })}`
            : "https://www.weather.gov/",
        };
      })
      .sort(
        (a, b) =>
          SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) ||
          Date.parse(a.starts) - Date.parse(b.starts),
      );
  }

  async function askAir(place: Place, at: number): Promise<Air> {
    const { hourly: h } = airAnswer.parse(
      await ask(AIR, {
        ...at2(place),
        hourly: "us_aqi,pm2_5",
        forecast_days: "3",
        timeformat: "unixtime",
      }),
    );
    const hours = h.time.flatMap((seconds, n) => {
      const [aqi, fine] = [h.us_aqi[n], h.pm2_5[n]];
      if (seconds * 1000 + HOUR_MS <= at || aqi == null || fine == null) return [];
      return { at: iso(seconds), aqi: Math.round(aqi), fine: Math.round(fine * 10) / 10 };
    });
    if (!hours.length) throw new WeatherError("The air quality is empty");
    return { at: new Date(at).toISOString(), hours };
  }

  async function askMountain(place: SavedPlace): Promise<MountainDay[]> {
    const { hourly: h, daily: d } = mountainAnswer.parse(
      await ask(FORECAST, {
        ...at2(place),
        ...UNITS,
        ...(place.elevation !== null && { elevation: String(Math.round(place.elevation / FEET)) }),
        hourly: "freezing_level_height",
        daily: Object.keys(mountainAnswer.shape.daily.shape).slice(1).join(),
        forecast_days: "4",
        timezone: place.zone,
      }),
    );
    return d.time.flatMap((seconds, n) => {
      const date = dayOf(seconds * 1000, place.zone);
      const [code, high, low] = [
        d.weather_code[n],
        d.temperature_2m_max[n],
        d.temperature_2m_min[n],
      ];
      if (code == null || high == null || low == null) return [];
      const levels = h.time.flatMap((s, k) => {
        const level = h.freezing_level_height[k];
        return level != null && dayOf(s * 1000, place.zone) === date ? [level] : [];
      });
      return {
        date,
        ...kindOf(code),
        high: Math.round(high),
        low: Math.round(low),
        snow: d.snowfall_sum[n] ?? 0,
        gusts: Math.round(d.wind_gusts_10m_max[n] ?? 0),
        snowLevel: levels.length
          ? {
              low: hundreds(Math.min(...levels) - UNDER_FREEZING),
              high: hundreds(Math.max(...levels) - UNDER_FREEZING),
            }
          : null,
      };
    });
  }

  async function askTides(station: string, at: number): Promise<Tide[]> {
    const { predictions } = tidesAnswer.parse(
      await ask(TIDES, {
        product: "predictions",
        application: HEADERS["user-agent"],
        // A day back, because the first hours of today may be yesterday in Greenwich.
        begin_date: addDays(dayOf(at, "UTC"), -1).replaceAll("-", ""),
        range: "96",
        datum: "MLLW",
        station,
        time_zone: "gmt",
        units: "english",
        interval: "hilo",
        format: "json",
      }),
    );
    return predictions.map((p) => ({
      at: new Date(`${p.t.replace(" ", "T")}Z`).toISOString(),
      high: p.type.startsWith("H"),
      height: z.coerce.number().parse(p.v),
    }));
  }

  const stations = (at: number) =>
    keptStations("all", at, async () => stationsAnswer.parse(await ask(STATIONS)).stations);
  const asFound = (s: z.infer<typeof stationsAnswer>["stations"][number]): PlaceFound => ({
    kind: "water",
    name: s.name,
    region: s.state || null,
    latitude: rounded(s.lat),
    longitude: rounded(s.lng),
    elevation: null,
    station: s.id,
    zone: null,
  });
  const noStations = () =>
    new WeatherError("The list of tide stations isn't answering. Try again in a minute.");

  return {
    async forecast(town, zone, at = Date.now()) {
      const key = `${keyOf(town)} ${zone}`;
      return (await keptForecast(key, at, () => askForecast(town, zone, at)))?.value ?? null;
    },
    async warnings(town, at = Date.now()) {
      const kept = await keptWarnings(keyOf(town), at, () => askWarnings(town));
      if (!kept) return { state: "unknown", at: null, list: [] };
      const checked = new Date(kept.at).toISOString();
      if (kept.value === "elsewhere") return { state: "elsewhere", at: checked, list: [] };
      // When the last question failed, this is an older answer.
      const fresh = at - kept.at < KEEP.warnings;
      return { state: fresh ? "checked" : "unknown", at: checked, list: kept.value };
    },
    async air(town, at = Date.now()) {
      return (await keptAir(keyOf(town), at, () => askAir(town, at)))?.value ?? null;
    },
    async mountain(place, at = Date.now()) {
      const key = `${keyOf(place)} ${place.elevation} ${place.zone}`;
      const kept = await keptMountain(key, at, () => askMountain(place));
      return kept && { at: new Date(kept.at).toISOString(), days: kept.value };
    },
    async tides({ station }, at = Date.now()) {
      if (!station) return null;
      return (await keptTides(station, at, () => askTides(station, at)))?.value ?? null;
    },
    async findMountains(text) {
      try {
        const { results } = mountainsFound.parse(
          await ask("https://geocoding-api.open-meteo.com/v1/search", {
            name: text,
            count: "8",
            language: "en",
          }),
        );
        return results.map((r) => ({
          kind: "mountain",
          name: r.name,
          region:
            [r.admin2, r.country_code === "US" ? r.admin1 : (r.country ?? r.admin1)]
              .filter(Boolean)
              .join(", ") || null,
          latitude: rounded(r.latitude),
          longitude: rounded(r.longitude),
          elevation: r.elevation === undefined ? null : Math.round(r.elevation * FEET),
          station: null,
          zone: r.timezone,
        }));
      } catch (error) {
        console.error("The mountain search failed:", error instanceof Error ? error.name : "");
        throw new WeatherError("The search isn't answering. Try again in a minute.");
      }
    },
    async findStations(text, near, at = Date.now()) {
      const all = (await stations(at))?.value;
      if (!all) throw noStations();
      const words = text.toLowerCase().split(/\s+/).filter(Boolean);
      const away = (s: { lat: number; lng: number }) =>
        near
          ? (s.lat - near.latitude) ** 2 +
            ((s.lng - near.longitude) * Math.cos((near.latitude * Math.PI) / 180)) ** 2
          : 0;
      return all
        .filter((s) => words.every((w) => `${s.name} ${s.state ?? ""}`.toLowerCase().includes(w)))
        .sort((a, b) => away(a) - away(b))
        .slice(0, 8)
        .map(asFound);
    },
    async station(id, at = Date.now()) {
      const one = (await stations(at))?.value.find((s) => s.id === id);
      if (!one) throw noStations();
      const found = asFound(one);
      try {
        const { timezone } = z
          .object({ timezone: z.string() })
          .parse(await ask(FORECAST, { ...at2(found), timezone: "auto" }));
        return { ...found, zone: timezone };
      } catch {
        throw new WeatherError("Cody couldn't look that place up. Try again in a minute.");
      }
    },
    rain: past.rain,
    forget(place) {
      past.forget(keyOf(place));
      for (const kept of [keptForecast, keptWarnings, keptAir]) kept.forget(keyOf(place));
    },
  };
}

/** Every service the weather comes from. */
export function weatherSources(fetchFn: typeof fetch = fetch): WeatherSources {
  const [now, ahead, radar] = [openMeteo(fetchFn), outlook(fetchFn), radarSource(fetchFn)];
  const forget = (place: Place) => {
    now.forget(place);
    ahead.forget(place);
    radar.forgetRadar(place);
  };
  return { ...now, ...ahead, ...radar, forget };
}

/** Where a request wants the weather for: the device that sent it, or the family's town. */
function whereFor(db: Db, zone: string, device: DeviceAt | null) {
  const town = readTown(db);
  const inUse = device && deviceInUse(device) ? device : null;
  const near = inUse && nearestTown(inUse);
  return {
    town,
    at: inUse ?? town,
    zone: near?.zone ?? zone,
    said: {
      town: town && townInFull(town),
      device: near,
    },
  };
}

/** Tonight's hours too, for a page that stays open into the evening. */
const LINE_HOURS = 13;

/** The weather now and the seven days, for the pictures and for Today. */
export async function weatherNow(
  db: Db,
  sources: Pick<WeatherSources, "now" | "forecast">,
  zone: string,
  device: DeviceAt | null = null,
): Promise<WeatherAnswer> {
  const { town, at: place, zone: there, said } = whereFor(db, zone, device);
  const at = Date.now();
  // The days on Today are the family's, wherever the device is.
  const ahead = async (there: Place | null) => {
    const all = there && (await sources.forecast(there, zone, at));
    return all && forecastInTime(all, at, zone);
  };
  const daysOf = (f: Forecast | null) => f && { at: f.at, days: f.days };
  const [now, near, home] = await Promise.all([
    place && sources.now(place, at),
    ahead(place),
    said.device ? ahead(town) : null,
  ]);
  const days = near && {
    at: near.at,
    days: near.days,
    // The line under the date needs the rest of today and one hour more, by the clock there.
    hours: near.hours.slice(0, restOfDay(near.hours, there).hours.length + LINE_HOURS),
  };
  return { ...said, now, ahead: days, ...(said.device && { home: daysOf(home) }) };
}

/** How much rain fell where the page is for. Null without a place. */
export async function rainPage(
  db: Db,
  sources: Pick<WeatherSources, "rain">,
  familyZone: string,
  device: DeviceAt | null = null,
): Promise<RainSoFar | null> {
  const { at: place, zone } = whereFor(db, familyZone, device);
  return place && sources.rain(place, zone);
}

/** The radar around the place the page is for. */
export async function radarPage(
  db: Db,
  sources: Pick<WeatherSources, "radar">,
  familyZone: string,
  device: DeviceAt | null = null,
): Promise<Radar> {
  const { at: place } = whereFor(db, familyZone, device);
  return place ? sources.radar(place) : { state: "missing" };
}

/** The line about today's weather in a morning brief. Null when nobody knows it. */
export function weatherLine(forecast: Forecast | null, zone: string, now: Date): string | null {
  return forecast && briefWeather(forecast, now.getTime(), zone);
}

/** The forecast for the family's town, with what is over taken out. For the briefs. */
export async function townForecast(
  db: Db,
  sources: Pick<WeatherSources, "forecast">,
  zone: string,
  now: Date,
): Promise<Forecast | null> {
  const town = readTown(db);
  const forecast = town && (await sources.forecast(town, zone, now.getTime()));
  return forecast && forecastInTime(forecast, now.getTime(), zone);
}

/** The whole page. Every part is asked for at once, and none of them holds up another's answer. */
export async function weatherPage(
  db: Db,
  sources: WeatherSources,
  familyZone: string,
  at = Date.now(),
  device: DeviceAt | null = null,
): Promise<WeatherPage> {
  const { at: town, zone, said } = whereFor(db, familyZone, device);
  const places = Promise.all(
    listPlaces(db).map(async (place): Promise<PlaceAhead> => {
      const { id, name, region, elevation, zone } = place;
      const base = { id, name, region, zone };
      if (place.kind === "water") {
        return { ...base, kind: "water", tides: await sources.tides(place, at) };
      }
      const ahead = await sources.mountain(place, at);
      const { days = null, at: asked = null } = ahead ?? {};
      return { ...base, kind: "mountain", elevation, days, at: asked };
    }),
  );
  const [now, forecast, warnings, air] = await Promise.all([
    town && sources.now(town, at),
    town && sources.forecast(town, zone, at),
    town ? sources.warnings(town, at) : { state: "unknown" as const, at: null, list: [] },
    town && sources.air(town, at),
  ]);
  return inTime({ ...said, now, forecast, warnings, air, places: await places }, at, zone);
}
