// How much rain has fallen, for the weather page (docs/DECISIONS.md, 2026-12-26). Three questions
// to Open-Meteo, each kept for as long as its answer stays true:
//
// - thirty years of days, for what is normal. Once a month while somebody looks every day. A
//   place nobody asks about for a day is dropped, as everywhere.
// - the days since October 1, which are about six days late. Twice a day.
// - the last days up to this hour, from the forecast. Once an hour.
//
// The first two come from one model, ERA5, so the total and the normal can be compared. Nothing
// is asked until somebody opens the totals, and answers stay in memory.

import { z } from "zod";
import { addDays } from "../shared/calendarDates.ts";
import { dayOf, HOUR_MS } from "../shared/forecast.ts";
import {
  firstDay,
  NORMAL_YEARS,
  normalDays,
  PAST_DAYS,
  type RainDay,
  type RainSoFar,
  rainSoFar,
} from "../shared/rainSoFar.ts";
import { type Keeper, keeper, keyOf, WeatherError } from "./weather.ts";

const PAST = "https://archive-api.open-meteo.com/v1/archive";
const RECENT = "https://api.open-meteo.com/v1/forecast";
export const KEEP_PAST = {
  normal: 30 * 24 * HOUR_MS,
  season: 12 * HOUR_MS,
  recent: HOUR_MS,
};

const nums = z.array(z.number().nullable());
const daysAnswer = z.object({
  daily: z.object({ time: z.array(z.string()), precipitation_sum: nums }),
});
const hoursAnswer = z.object({
  hourly: z.object({ time: z.array(z.number()), precipitation: nums }),
});

interface Place {
  latitude: number;
  longitude: number;
}
type Ask = (url: string, query: Record<string, string>) => Promise<unknown>;

export function pastRain(ask: Ask, retryMs: number) {
  const keptNormal: Keeper<Map<string, number>> = keeper(
    "normal rain",
    KEEP_PAST.normal,
    retryMs,
    KEEP_PAST.normal * 2,
  );
  const keptSeason: Keeper<RainDay[]> = keeper("rain since October", KEEP_PAST.season, retryMs);
  const keptRecent: Keeper<{ days: Map<string, number>; today: string; gone: number }> = keeper(
    "rain of the last days",
    KEEP_PAST.recent,
    retryMs,
  );

  async function askDays(place: Place, zone: string, from: string, to: string): Promise<RainDay[]> {
    const [latitude = "", longitude = ""] = keyOf(place).split(",");
    const { daily } = daysAnswer.parse(
      await ask(PAST, {
        latitude,
        longitude,
        start_date: from,
        end_date: to,
        daily: "precipitation_sum",
        // One model for all of it. The newest one would make this year look wetter or drier.
        models: "era5",
        precipitation_unit: "inch",
        timezone: zone,
      }),
    );
    return daily.time.flatMap((date, n) => {
      const rain = daily.precipitation_sum[n];
      return rain == null ? [] : { date, rain };
    });
  }

  async function askRecent(place: Place, zone: string, at: number) {
    const [latitude = "", longitude = ""] = keyOf(place).split(",");
    const { hourly } = hoursAnswer.parse(
      await ask(RECENT, {
        latitude,
        longitude,
        hourly: "precipitation",
        past_days: String(PAST_DAYS),
        forecast_days: "1",
        precipitation_unit: "inch",
        timeformat: "unixtime",
        timezone: zone,
      }),
    );
    const today = dayOf(at, zone);
    const days = new Map<string, number>();
    const missing = new Set<string>();
    let [hours, over] = [0, 0];
    hourly.time.forEach((seconds, n) => {
      // Each number is about the hour before its time.
      const date = dayOf(seconds * 1000 - HOUR_MS, zone);
      const rain = hourly.precipitation[n];
      const past = seconds * 1000 <= at;
      if (date === today) {
        hours++;
        if (past) over++;
      }
      if (!past) return;
      if (rain == null) missing.add(date);
      else days.set(date, (days.get(date) ?? 0) + rain);
    });
    for (const date of missing) days.delete(date);
    // The first day has no first hour. Just after midnight nothing of today is over.
    days.delete(dayOf((hourly.time[0] ?? 0) * 1000 - HOUR_MS, zone));
    if (!missing.has(today)) days.set(today, days.get(today) ?? 0);
    if (!hours) throw new WeatherError("The last days are empty");
    return { days, today, gone: over / 24 };
  }

  return {
    async rain(place: Place, zone: string, at = Date.now()): Promise<RainSoFar | null> {
      const key = `${keyOf(place)} ${zone}`;
      const today = dayOf(at, zone);
      const [recent, season, normal] = await Promise.all([
        keptRecent(`${key} ${today}`, at, () => askRecent(place, zone, at)),
        keptSeason(key, at, () => askDays(place, zone, firstDay(today), addDays(today, -1))),
        keptNormal(key, at, async () => {
          const days = await askDays(
            place,
            zone,
            `${NORMAL_YEARS.from}-01-01`,
            `${NORMAL_YEARS.to}-12-31`,
          );
          if (days.length < 9000) throw new WeatherError("Too few years for a normal");
          return normalDays(days);
        }),
      ]);
      if (recent?.value.today !== today) return null;
      const fell = new Map(recent.value.days);
      for (const { date, rain } of season?.value ?? []) fell.set(date, rain);
      const asked = new Date(recent.at).toISOString();
      return rainSoFar(asked, today, recent.value.gone, fell, normal?.value ?? null);
    },
    forget(place: string) {
      for (const kept of [keptNormal, keptSeason, keptRecent]) kept.forget(place);
    },
  };
}
