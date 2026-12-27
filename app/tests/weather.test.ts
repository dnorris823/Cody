// The weather in the pictures: what the server asks, what it keeps, and what it says.
// The town is invented, and so is its place on the map. Nothing here calls the service.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app.ts";
import { type WeatherSources, weatherSources } from "../server/outlook.ts";
import { KEEP_MS, MOST_KEPT, RETRY_MS, readTown, setTown } from "../server/weather.ts";
import {
  FRESH_MS,
  isFresh,
  kindOf,
  type Town,
  type WeatherAnswer,
  type WeatherNow,
  weatherWords,
} from "../shared/weather.ts";
import { makeApp, testConfig } from "./helpers.ts";

const NOW = Date.parse("2027-04-13T17:40:00-07:00");
const TOWN: Town = { name: "Fernhollow", region: "Oregon", latitude: 12.3456, longitude: -65.4321 };
const RAIN: WeatherNow = {
  at: new Date(NOW).toISOString(),
  temperature: 44,
  feelsLike: 39,
  kind: "rain",
  strength: 0.7,
  cloud: 1,
  wind: 8,
  gusts: 15,
  from: 225,
};

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** A stand-in for the service. `fail` makes it answer with an error. */
function service(current: object = {}) {
  const asked: Array<{ url: URL; headers: Headers }> = [];
  const state = { fail: false, at: NOW };
  const fetchFn = (async (url: string, init: RequestInit) => {
    asked.push({ url: new URL(url), headers: new Headers(init.headers) });
    if (state.fail) return new Response("busy", { status: 503 });
    if (url.includes("geocoding")) {
      return Response.json({
        results: [
          { ...TOWN, admin1: "Oregon", admin2: "Moss", country_code: "US" },
          { ...TOWN, admin1: "Oregon", admin2: "Fen", country_code: "US", latitude: 13 },
          { name: "Fernhollow", latitude: 50.018, longitude: 1, country: "France" },
        ],
      });
    }
    return Response.json({
      current: {
        time: state.at / 1000,
        temperature_2m: 43.6,
        apparent_temperature: 39.2,
        weather_code: 63,
        cloud_cover: 100,
        wind_speed_10m: 8.2,
        wind_gusts_10m: 14.9,
        wind_direction_10m: 225,
        ...current,
      },
    });
  }) as typeof fetch;
  return { asked, state, weather: weatherSources(fetchFn) };
}

describe("asking for the weather", () => {
  it("sends the town to the nearest 0.02 degrees, and nothing about the family", async () => {
    const { asked, weather } = service();
    expect(await weather.now(TOWN, NOW)).toEqual(RAIN);
    const [ask] = asked;
    expect(ask?.url.searchParams.get("latitude")).toBe("12.34");
    expect(ask?.url.searchParams.get("longitude")).toBe("-65.44");
    expect(ask?.url.searchParams.get("temperature_unit")).toBe("fahrenheit");
    expect(ask?.headers.get("user-agent")).toBe("weather-client");
    expect(ask?.url.href).not.toMatch(/fernhollow|cody|norris|@/i);
  });

  it("asks once for everybody, and again after a quarter of an hour", async () => {
    const { asked, weather } = service();
    await Promise.all([weather.now(TOWN, NOW), weather.now(TOWN, NOW)]);
    await weather.now(TOWN, NOW + KEEP_MS - 1);
    expect(asked).toHaveLength(1);
    await weather.now(TOWN, NOW + KEEP_MS);
    expect(asked).toHaveLength(2);
    // A new town doesn't get the old one's weather.
    await weather.now({ latitude: 1, longitude: 1 }, NOW + KEEP_MS);
    expect(asked).toHaveLength(3);
    // And the two don't push each other's answer out.
    await weather.now(TOWN, NOW + KEEP_MS);
    await weather.now({ latitude: 1, longitude: 1 }, NOW + KEEP_MS);
    expect(asked).toHaveLength(3);
    // Until somebody's device leaves.
    weather.forget({ latitude: 1, longitude: 1 });
    await weather.now(TOWN, NOW + KEEP_MS);
    expect(asked).toHaveLength(3);
    await weather.now({ latitude: 1, longitude: 1 }, NOW + KEEP_MS);
    expect(asked).toHaveLength(4);
  });

  it("holds few places, and none for longer than a day", async () => {
    const { asked, weather } = service();
    const at = (n: number) => ({ latitude: n, longitude: 0 });
    for (let n = 0; n <= MOST_KEPT; n++) await weather.now(at(n), NOW);
    expect(asked).toHaveLength(MOST_KEPT + 1);
    await weather.now(at(MOST_KEPT), NOW);
    expect(asked).toHaveLength(MOST_KEPT + 1);
    await weather.now(at(0), NOW);
    expect(asked).toHaveLength(MOST_KEPT + 2);
  });

  it("keeps nothing that comes after the device left", async () => {
    const { asked, weather } = service();
    const first = weather.now(TOWN, NOW);
    weather.forget(TOWN);
    await first;
    await weather.now(TOWN, NOW);
    expect(asked).toHaveLength(2);
  });

  it("keeps the last answer when the service is away, until it is too old", async () => {
    const { asked, state, weather } = service();
    await weather.now(TOWN, NOW);
    state.fail = true;
    expect(await weather.now(TOWN, NOW + KEEP_MS)).toEqual(RAIN);
    expect(await weather.now(TOWN, NOW + KEEP_MS + RETRY_MS - 1)).toEqual(RAIN);
    expect(asked).toHaveLength(2);
    expect(await weather.now(TOWN, NOW + FRESH_MS)).toBeNull();
    state.fail = false;
    state.at = NOW + FRESH_MS + RETRY_MS;
    expect((await weather.now(TOWN, state.at))?.temperature).toBe(44);
  });

  it("is null when the answer makes no sense", async () => {
    const { weather } = service({ temperature_2m: "warm" });
    expect(await weather.now(TOWN, NOW)).toBeNull();
  });

  it("finds towns, says which one each is, and looks for a ZIP code in one country", async () => {
    const { asked, weather } = service();
    const towns = await weather.search("Fernhollow");
    expect(towns.map((t) => [t.name, t.region])).toEqual([
      // Two in one state, so each says its county.
      ["Fernhollow", "Moss, Oregon"],
      ["Fernhollow", "Fen, Oregon"],
      ["Fernhollow", "France"],
    ]);
    expect(towns[0]).toMatchObject({ latitude: 12.34, longitude: -65.44 });
    await weather.search(" 00000-1234 ");
    expect(asked[1]?.url.searchParams.get("name")).toBe("00000");
    expect(asked[1]?.url.searchParams.get("countryCode")).toBe("US");
  });
});

describe("the family's town", () => {
  const fake = {
    ...weatherSources(),
    search: async () => [TOWN],
    now: async () => RAIN,
    forecast: async () => null,
  };
  const withWeather = (weather: WeatherSources) => {
    const t = makeApp();
    const app = createApp(t.db, testConfig, t.notifier, undefined, undefined, null, weather);
    const call = (path: string, method = "GET", body?: unknown) =>
      app.request(`/api${path}`, {
        method,
        headers: {
          "tailscale-user-login": t.sam.tailscaleLogin ?? "",
          "content-type": "application/json",
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    return { ...t, call };
  };

  it("has no weather until somebody picks one", async () => {
    const t = withWeather(fake);
    expect(await t.json(t.call("/weather"))).toEqual({
      town: null,
      device: null,
      now: null,
      ahead: null,
    });
    const answer = await t.json<WeatherAnswer>(t.call("/weather/town", "PUT", TOWN));
    expect(answer).toEqual({
      town: "Fernhollow, Oregon",
      device: null,
      now: RAIN,
      ahead: null,
    });
    expect(readTown(t.db)).toMatchObject({ latitude: 12.34, longitude: -65.44 });
    await t.call("/weather/town", "PUT", null);
    expect(await t.json(t.call("/weather"))).toEqual({
      town: null,
      device: null,
      now: null,
      ahead: null,
    });
  });

  it("writes every change in the history", async () => {
    const t = withWeather(fake);
    await t.call("/weather/town", "PUT", TOWN);
    await t.call("/weather/town", "PUT", null);
    const lines = t.db
      .prepare("SELECT summary, actor_id FROM history ORDER BY id DESC LIMIT 2")
      .all();
    expect(lines.map((l) => ({ ...l }))).toEqual([
      { summary: "Town for the weather: none", actor_id: t.sam.id },
      { summary: "Town for the weather: Fernhollow, Oregon", actor_id: t.sam.id },
    ]);
  });

  it("never stores or sends something that looks like a secret", async () => {
    const search = vi.fn(async () => []);
    const t = withWeather({ ...fake, search });
    const secret = "sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789";
    expect((await t.call("/weather/towns", "POST", { text: secret })).status).toBe(422);
    expect(search).not.toHaveBeenCalled();
    expect((await t.call("/weather/town", "PUT", { ...TOWN, name: secret })).status).toBe(422);
    expect(readTown(t.db)).toBeNull();
  });

  it("refuses a place that isn't on the map", async () => {
    const t = withWeather(fake);
    expect((await t.call("/weather/town", "PUT", { ...TOWN, latitude: 91 })).status).toBe(400);
  });

  it("says so when the search is away, and Cody still counts as up", async () => {
    const { state, weather } = service();
    state.fail = true;
    const t = withWeather(weather);
    const res = await t.call("/weather/towns", "POST", { text: "Fernhollow" });
    expect(res.status).toBe(424);
    expect(vi.mocked(console.error).mock.calls.flat().join(" ")).not.toContain("Fernhollow");
  });
});

describe("the weather in words", () => {
  it.each([
    [0, {}, "44° and clear"],
    [2, {}, "44° and partly cloudy"],
    [3, {}, "44° and cloudy"],
    [45, {}, "44° and foggy"],
    [53, {}, "44° and drizzling"],
    [63, {}, "44° and raining"],
    [82, {}, "44° and raining hard"],
    [73, {}, "44° and snowing"],
    [75, {}, "44° and snowing hard"],
    [95, {}, "44° and thundering"],
    [1, { wind: 24 }, "44° and windy"],
    [63, { wind: 24 }, "44° and raining"],
  ])("code %i with %o is %s", (code, more, words) => {
    expect(weatherWords({ ...RAIN, ...kindOf(code), ...more })).toBe(words);
  });

  it("is old after an hour and a half", () => {
    expect(isFresh(RAIN, NOW + FRESH_MS - 1)).toBe(true);
    expect(isFresh(RAIN, NOW + FRESH_MS)).toBe(false);
  });
});

it("holds one town, the last one somebody picked", () => {
  const t = makeApp();
  const sam = { userId: t.sam.id, via: "app" } as const;
  setTown(t.db, sam, TOWN);
  setTown(t.db, sam, { ...TOWN, name: "Otterbank" });
  expect(readTown(t.db)?.name).toBe("Otterbank");
});
