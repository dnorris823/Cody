// The weather for the family's town, from Open-Meteo (docs/DECISIONS.md, 2026-12-24).
//
// The server asks, never a phone, so the service sees one address and not where anybody is.
// It gets the town rounded to 0.02 degrees, which is within a mile, and a client name that
// says nothing. The answer stays in memory. It is never written to the database.
//
// Everything here may fail without anybody noticing. No town, no answer or an old answer all
// mean the same: `now` is null, and the app looks the way it does without weather.

import { z } from "zod";
import { guardWrite } from "../shared/neverStore.ts";
import {
  isFresh,
  kindOf,
  type Town,
  type WeatherAnswer,
  type WeatherNow,
} from "../shared/weather.ts";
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

/** The nearest 0.02 degrees. */
export const rounded = (degrees: number): number => Math.round(degrees * 50) / 50;

const forecast = z.object({
  current: z.object({
    time: z.number(),
    temperature_2m: z.number(),
    apparent_temperature: z.number(),
    weather_code: z.number(),
    cloud_cover: z.number(),
    wind_speed_10m: z.number(),
    wind_gusts_10m: z.number(),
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
}

/** Asks Open-Meteo, and keeps the last answer for everybody. */
export function openMeteo(fetchFn: typeof fetch = fetch): Weather {
  const ask = async (url: string, query: Record<string, string>): Promise<unknown> => {
    const res = await fetchFn(`${url}?${new URLSearchParams(query)}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new WeatherError(`The weather service answered ${res.status}`);
    return res.json();
  };

  let kept: { place: string; until: number; now: WeatherNow | null } | null = null;
  let asking: { place: string; answer: Promise<WeatherNow | null> } | null = null;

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
      const [latitude, longitude] = [rounded(town.latitude), rounded(town.longitude)].map((d) =>
        d.toFixed(2),
      ) as [string, string];
      const place = `${latitude},${longitude}`;
      const old = kept?.place === place ? kept : null;
      const last = old?.now && isFresh(old.now, at) ? old.now : null;
      if (old && at < old.until) return last;
      if (asking?.place !== place) {
        const keep = (now: WeatherNow | null, ms: number) => {
          kept = { place, until: at + ms, now };
          asking = null;
          return now;
        };
        const answer = fetchNow(latitude, longitude).then(
          (now) => keep(now, KEEP_MS),
          (error) => {
            console.error("No weather this time:", error instanceof Error ? error.name : "");
            // The last answer still counts until it is too old.
            return keep(last, RETRY_MS);
          },
        );
        asking = { place, answer };
      }
      return asking.answer;
    },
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

export async function weatherNow(db: Db, weather: Weather): Promise<WeatherAnswer> {
  const town = readTown(db);
  return { town: town && townInFull(town), now: town && (await weather.now(town)) };
}
