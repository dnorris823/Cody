// The weather for the family's town, from Open-Meteo (docs/DECISIONS.md, 2026-12-24).
//
// The server asks, never a phone, so the service sees one address and not who asks.
// It gets the place rounded to 0.02 degrees, which is within a mile, and a client name that
// says nothing. The answer stays in memory. It is never written to the database.
//
// A device that shares its place gets the weather there instead (2026-12-25). Its place comes in
// the body of each request and is in no table, no history and no log.
//
// Everything here may fail without anybody noticing. No town, no answer or an old answer all
// mean the same: `now` is null, and the app looks the way it does without weather.

import { z } from "zod";
import { guardWrite } from "../shared/neverStore.ts";
import { isFresh, kindOf, rounded, type Town, type WeatherNow } from "../shared/weather.ts";
import { type Db, transaction } from "./db.ts";
import { type Actor, recordChange } from "./repo.ts";

const FORECAST = "https://api.open-meteo.com/v1/forecast";
const SEARCH = "https://geocoding-api.open-meteo.com/v1/search";
/** The forecast changes every 15 minutes. */
export const KEEP_MS = 15 * 60_000;
/** After no answer, the next question waits this long. */
export const RETRY_MS = 3 * 60_000;
export const TIMEOUT_MS = 8000;
export const HEADERS = { "user-agent": "weather-client" };

/** The search service can't be reached. */
export class WeatherError extends Error {
  override name = "WeatherError";
}

const forecast = z.object({
  current: z.object({
    time: z.number(),
    temperature_2m: z.number(),
    apparent_temperature: z.number(),
    weather_code: z.number(),
    cloud_cover: z.number(),
    wind_speed_10m: z.number(),
    wind_gusts_10m: z.number(),
    wind_direction_10m: z.number().nullish(),
  }),
});
const FIELDS = Object.keys(forecast.shape.current.shape).filter((k) => k !== "time");

const found = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country_code: z.string().optional(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        admin2: z.string().optional(),
      }),
    )
    .default([]),
});

export interface Weather {
  /** Towns with this name or ZIP code. Throws `WeatherError` when the service is away. */
  search: (text: string) => Promise<Town[]>;
  /** The weather there now, or null. It never throws. */
  now: (town: Pick<Town, "latitude" | "longitude">, at?: number) => Promise<WeatherNow | null>;
  /** Drops what Cody knows about this place. */
  forget: (place: Pick<Town, "latitude" | "longitude">) => void;
}

/** How long an old answer can stand in for a new one. `inTime` is stricter where it matters. */
const GONE = 24 * 60 * 60_000;
/** The most places one keeper holds: the family's town, and each device that is somewhere else. */
export const MOST_KEPT = 24;

export interface Kept<T> {
  at: number;
  value: T;
}
export interface Keeper<T> {
  (key: string, at: number, ask: () => Promise<T>): Promise<Kept<T> | null>;
  /** Drops every answer for this place, also one that is still on its way. */
  forget: (place: string) => void;
}
/** Where an answer is for. Every key of a keeper starts with this. */
export const keyOf = (place: Pick<Town, "latitude" | "longitude">): string =>
  `${rounded(place.latitude).toFixed(2)},${rounded(place.longitude).toFixed(2)}`;

/**
 * The last answer for each place, so everybody who looks shares one question, and two people in
 * two places don't push each other's answer out. It holds places, so it holds few of them, in
 * memory alone, and drops one a day after somebody last asked about it.
 */
export function keeper<T>(
  what: string,
  keepMs: number,
  retryMs: number,
  /** How old an answer can get. Nobody asks for a day, and it is gone anyway. */
  goneMs = GONE,
): Keeper<T> {
  const kept = new Map<string, { last: Kept<T> | null; until: number; used: number }>();
  const asking = new Map<string, Promise<Kept<T> | null>>();
  const keep = async (key: string, at: number, ask: () => Promise<T>) => {
    for (const [other, { used }] of kept) if (at - used >= GONE) kept.delete(other);
    const old = kept.get(key);
    const last = old?.last && at - old.last.at < goneMs ? old.last : null;
    if (old) old.used = at;
    if (old && at < old.until) return last;
    const already = asking.get(key);
    if (already) return already;
    const put = (value: Kept<T> | null, ms: number) => {
      // Somebody turned this place off while the question was out.
      if (asking.get(key) !== answer) return value;
      asking.delete(key);
      kept.delete(key);
      kept.set(key, { last: value, until: at + ms, used: at });
      const oldest = kept.keys().next().value;
      if (kept.size > MOST_KEPT && oldest !== undefined) kept.delete(oldest);
      return value;
    };
    const answer: Promise<Kept<T> | null> = ask().then(
      (value) => put({ at, value }, keepMs),
      (error) => {
        // Only the kind of error. Its words can have the address in them, and that has the place.
        console.error(`No ${what} this time:`, error instanceof Error ? error.name : "");
        return put(last, retryMs);
      },
    );
    asking.set(key, answer);
    return answer;
  };
  const forget = (place: string) => {
    for (const map of [kept, asking]) {
      for (const key of map.keys()) if (key.split(" ")[0] === place) map.delete(key);
    }
  };
  return Object.assign(keep, { forget });
}

/** Asks Open-Meteo, and keeps the last answer for each place. */
export function openMeteo(fetchFn: typeof fetch = fetch): Weather {
  const ask = async (url: string, query: Record<string, string>): Promise<unknown> => {
    const res = await fetchFn(`${url}?${new URLSearchParams(query)}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new WeatherError(`The weather service answered ${res.status}`);
    return res.json();
  };

  const kept = keeper<WeatherNow>("weather", KEEP_MS, RETRY_MS);

  async function fetchNow(latitude: string, longitude: string): Promise<WeatherNow> {
    const { current: c } = forecast.parse(
      await ask(FORECAST, {
        latitude,
        longitude,
        current: FIELDS.join(),
        temperature_unit: "fahrenheit",
        wind_speed_unit: "mph",
        timeformat: "unixtime",
      }),
    );
    return {
      at: new Date(c.time * 1000).toISOString(),
      temperature: Math.round(c.temperature_2m),
      feelsLike: Math.round(c.apparent_temperature),
      ...kindOf(c.weather_code),
      cloud: Math.min(1, Math.max(0, c.cloud_cover / 100)),
      wind: Math.round(c.wind_speed_10m),
      gusts: Math.round(c.wind_gusts_10m),
      from: c.wind_direction_10m ?? null,
    };
  }

  return {
    async search(text) {
      const zip = /^\d{5}(-\d{4})?$/.test(text.trim());
      try {
        const { results } = found.parse(
          await ask(SEARCH, {
            name: zip ? text.trim().slice(0, 5) : text.trim(),
            count: "6",
            language: "en",
            ...(zip ? { countryCode: "US" } : {}),
          }),
        );
        const region = (r: (typeof results)[number]) =>
          r.country_code === "US" ? r.admin1 : (r.country ?? r.admin1);
        return results.map((r) => {
          const twin = results.some((o) => o !== r && o.name === r.name && region(o) === region(r));
          return {
            name: r.name,
            region: [twin && r.admin2, region(r)].filter(Boolean).join(", ") || null,
            latitude: rounded(r.latitude),
            longitude: rounded(r.longitude),
          };
        });
      } catch (error) {
        // What was typed says where the family lives, so it stays out of the log.
        console.error("The town search failed:", error instanceof Error ? error.name : "");
        throw new WeatherError("The town search isn't answering. Try again in a minute.");
      }
    },

    async now(town, at = Date.now()) {
      const key = keyOf(town);
      const [latitude, longitude] = key.split(",") as [string, string];
      const last = await kept(key, at, () => fetchNow(latitude, longitude));
      // The last answer still counts until it is too old.
      return last && isFresh(last.value, at) ? last.value : null;
    },
    forget: (place) => kept.forget(keyOf(place)),
  };
}

// ---------------------------------------------------------------- the town

export function readTown(db: Db): Town | null {
  const row = db.prepare("SELECT name, region, latitude, longitude FROM weather_town").get() as
    | Town
    | undefined;
  return row ? { ...row } : null;
}

export const townInFull = (town: Town) => [town.name, town.region].filter(Boolean).join(", ");

/** Sets the family's town, or takes it away with null. */
export function setTown(db: Db, actor: Actor, town: Town | null): void {
  if (town) guardWrite(town.name, town.region ?? "");
  transaction(db, () => {
    db.prepare("DELETE FROM weather_town").run();
    if (town) {
      db.prepare(
        "INSERT INTO weather_town (id, name, region, latitude, longitude) VALUES (1, ?, ?, ?, ?)",
      ).run(town.name, town.region, rounded(town.latitude), rounded(town.longitude));
    }
    recordChange(db, actor, {
      entity: "setting",
      entityId: null,
      action: "update",
      summary: town ? `Town for the weather: ${townInFull(town)}` : "Town for the weather: none",
    });
  });
}
