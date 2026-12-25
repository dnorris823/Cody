// The weather page: what the server asks each service, what it does when one is away, and what
// the page says. Every place is invented, and nothing here calls a service.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app.ts";
import { KEEP, outlook, RETRY, type WeatherSources, weatherSources } from "../server/outlook.ts";
import { setTown } from "../server/weather.ts";
import { listPlaces } from "../server/weatherPlaces.ts";
import {
  aqiName,
  CHECK_GONE_MS,
  clockOf,
  FORECAST_GONE_MS,
  type Forecast,
  type HourAhead,
  inches,
  inTime,
  MOST_PLACES,
  type PlaceFound,
  type WeatherPage,
  wetWords,
} from "../shared/forecast.ts";
import { moonAt, nextMoon } from "../shared/moon.ts";
import type { Town, WeatherKind } from "../shared/weather.ts";
import { makeApp, testConfig } from "./helpers.ts";

const ZONE = "America/Los_Angeles";
/** A Tuesday at 1:40 in the afternoon. */
const NOW = Date.parse("2027-04-13T13:40:00-07:00");
const HOUR = 3_600_000;
const TOWN: Town = { name: "Fernhollow", region: "Oregon", latitude: 12.3456, longitude: -65.4321 };

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const alert = (more: object = {}) => ({
  properties: {
    id: "one",
    status: "Actual",
    messageType: "Alert",
    event: "Wind Advisory",
    severity: "Moderate",
    headline: "Wind Advisory until nine",
    description: "* WHAT...Wind.",
    instruction: null,
    effective: new Date(NOW - HOUR).toISOString(),
    onset: new Date(NOW + HOUR).toISOString(),
    ends: new Date(NOW + 5 * HOUR).toISOString(),
    expires: new Date(NOW + 2 * HOUR).toISOString(),
    parameters: { AWIPSidentifier: ["NPWXYZ"] },
    ...more,
  },
});

/** Stand-ins for all of the services. `off` holds the ones that are away. */
function services() {
  const asked: Array<{ url: URL; headers: Headers }> = [];
  const state = {
    off: new Set<string>(),
    alerts: [alert()] as unknown[],
    alertStatus: 200,
    code: 63,
  };
  const midnight = Date.parse("2027-04-13T00:00:00-07:00") / 1000;
  const fetchFn = (async (address: string, init: RequestInit) => {
    const url = new URL(address);
    asked.push({ url, headers: new Headers(init.headers) });
    const q = url.searchParams;
    const [name, answer] = ((): [string, () => unknown] => {
      if (url.host.startsWith("air-quality")) {
        const time = Array.from({ length: 72 }, (_, n) => midnight + n * 3600);
        const hourly = { time, us_aqi: time.map((_, n) => 20 + n), pm2_5: time.map(() => 4.24) };
        return ["air", () => ({ hourly })];
      }
      if (url.host === "api.weather.gov") return ["warnings", () => ({ features: state.alerts })];
      if (url.pathname.endsWith("stations.json")) {
        const at = (id: string, name: string, lat: number) => ({
          id,
          name,
          state: "OR",
          lat,
          lng: -65,
        });
        const stations = [at("9", "Moss Point", 40), at("8", "Otter Bay", 12.2)];
        return ["stations", () => ({ stations })];
      }
      if (url.host.includes("tidesandcurrents")) {
        const predictions = [
          { t: "2027-04-13 14:00", v: "9.512", type: "H" },
          { t: "2027-04-13 21:10", v: "-0.873", type: "L" },
          { t: "2027-04-14 03:20", v: "8.1", type: "H" },
        ];
        return ["tides", () => ({ predictions })];
      }
      if (q.get("timezone") === "auto") return ["zone", () => ({ timezone: "America/New_York" })];
      const past = Number(q.get("past_days") ?? 0);
      const days = Array.from(
        { length: past + Number(q.get("forecast_days")) },
        (_, n) => midnight + (n - past) * 86_400,
      );
      const time = Array.from({ length: days.length * 24 }, (_, n) => (days[0] ?? 0) + n * 3600);
      const all = (list: unknown[], value: number) => list.map(() => value);
      return [
        q.has("elevation") ? "mountain" : "forecast",
        () => ({
          hourly: {
            time,
            temperature_2m: all(time, 50.4),
            apparent_temperature: all(time, 47.6),
            weather_code: all(time, state.code),
            cloud_cover: all(time, 80),
            wind_speed_10m: all(time, 6),
            wind_gusts_10m: all(time, 11),
            // Each is about the hour before, so the hour from 1 PM has the numbers of 2 PM.
            precipitation_probability: time.map((t) => (t * 1000 - NOW > 0 ? 70 : 5)),
            precipitation: time.map((t) => (t * 1000 - NOW > 0 ? 0.1 : 0)),
            is_day: all(time, 1),
            freezing_level_height: time.map((_, n) => (n % 24 < 12 ? 4210 : 6890)),
          },
          daily: {
            time: days,
            weather_code: all(days, 63),
            temperature_2m_max: all(days, 55.2),
            temperature_2m_min: all(days, 40.8),
            precipitation_probability_max: all(days, 90),
            precipitation_sum: days.map((d) => (d < midnight ? 0.1 : 0.5)),
            snowfall_sum: all(days, 2),
            wind_speed_10m_max: all(days, 9),
            wind_gusts_10m_max: all(days, 20),
            sunrise: days.map((d) => d + 6 * 3600),
            sunset: days.map((d) => d + 19 * 3600),
          },
        }),
      ];
    })();
    if (state.off.has(name)) return new Response("busy", { status: 503 });
    if (name === "warnings" && state.alertStatus !== 200) {
      return new Response("no", { status: state.alertStatus });
    }
    return Response.json(answer());
  }) as typeof fetch;
  return { asked, state, fetchFn, out: outlook(fetchFn) };
}

describe("asking the services", () => {
  it("sends every place rounded, and nothing about the family", async () => {
    const { asked, out } = services();
    await Promise.all([out.forecast(TOWN, ZONE, NOW), out.warnings(TOWN, NOW), out.air(TOWN, NOW)]);
    await out.findStations("", TOWN, NOW);
    expect(asked).toHaveLength(4);
    for (const { url, headers } of asked) {
      expect(url.href).not.toMatch(/12\.345|65\.432|fernhollow|cody|norris|@/i);
      expect(headers.get("user-agent")).toBe("weather-client");
    }
    expect(asked[1]?.url.searchParams.get("point")).toBe("12.34,-65.44");
    // The whole list, so NOAA can't tell which town asks.
    expect(asked[3]?.url.search).toBe("?type=tidepredictions");
  });

  it("asks once for everybody, and again when the answer is old", async () => {
    const { asked, out } = services();
    await Promise.all([out.forecast(TOWN, ZONE, NOW), out.forecast(TOWN, ZONE, NOW)]);
    await out.forecast(TOWN, ZONE, NOW + KEEP.forecast - 1);
    expect(asked).toHaveLength(1);
    await out.forecast(TOWN, ZONE, NOW + KEEP.forecast);
    expect(asked).toHaveLength(2);
  });

  it("waits a little after a failure, and keeps the last answer", async () => {
    const { asked, state, out } = services();
    const first = await out.air(TOWN, NOW);
    state.off.add("air");
    const later = NOW + KEEP.air;
    expect(await out.air(TOWN, later)).toEqual(first);
    await out.air(TOWN, later + RETRY - 1);
    expect(asked).toHaveLength(2);
    await out.air(TOWN, later + RETRY);
    expect(asked).toHaveLength(3);
  });

  it("reads the forecast from this hour on, in the family's days", async () => {
    const f = (await services().out.forecast(TOWN, ZONE, NOW)) as Forecast;
    expect(clockOf(f.hours[0]?.at ?? "", ZONE)).toBe("1 PM");
    expect(f.hours[0]).toMatchObject({ temperature: 50, feelsLike: 48, kind: "rain", chance: 70 });
    expect(f.hours[0]?.rain).toBe(0.1);
    expect(f.days.map((d) => d.date)).toEqual(
      [13, 14, 15, 16, 17, 18, 19].map((d) => `2027-04-${d}`),
    );
    expect(f.rainBefore).toBeCloseTo(0.7);
  });

  it("reads tides in feet, with the time they are at", async () => {
    const { asked, out } = services();
    const place = { station: "8", zone: ZONE } as never;
    expect((await out.tides(place, NOW))?.[1]).toEqual({
      at: "2027-04-13T21:10:00.000Z",
      high: false,
      height: -0.873,
    });
    expect(asked[0]?.url.searchParams.get("begin_date")).toBe("20270412");
  });
});

describe("official warnings", () => {
  it("shows them word for word, with a link to the office that wrote them", async () => {
    const { list, state } = await services().out.warnings(TOWN, NOW);
    expect(state).toBe("checked");
    expect(list[0]).toMatchObject({
      event: "Wind Advisory",
      description: "* WHAT...Wind.",
      ends: new Date(NOW + 5 * HOUR).toISOString(),
      url: "https://forecast.weather.gov/wwamap/wwatxtget.php?cwa=XYZ&wwa=Wind+Advisory",
    });
  });

  it("puts the gravest first, and leaves out tests and cancelled ones", async () => {
    const { state, out } = services();
    state.alerts = [
      alert(),
      alert({ id: "two", severity: "Extreme", event: "Tornado Warning", ends: null }),
      alert({ id: "three", status: "Test" }),
      alert({ id: "four", messageType: "Cancel" }),
    ];
    const { list } = await out.warnings(TOWN, NOW);
    expect(list.map((w) => w.id)).toEqual(["two", "one"]);
    // With no end of its own, a warning counts until its text runs out.
    expect(list[0]?.ends).toBe(new Date(NOW + 2 * HOUR).toISOString());
  });

  it("says that it couldn't check, which isn't the same as no warning", async () => {
    const { state, out } = services();
    state.off.add("warnings");
    expect(await out.warnings(TOWN, NOW)).toEqual({ state: "unknown", at: null, list: [] });
    state.off.clear();
    const next = NOW + RETRY;
    expect((await out.warnings(TOWN, next)).state).toBe("checked");
    // It knew one, and then the service went away.
    state.off.add("warnings");
    const last = await out.warnings(TOWN, next + KEEP.warnings);
    expect(last.state).toBe("unknown");
    expect(last.list).toHaveLength(1);
  });

  it("knows that it has none outside the United States", async () => {
    const { state, out } = services();
    state.alertStatus = 400;
    expect((await out.warnings(TOWN, NOW)).state).toBe("elsewhere");
  });
});

describe("what still counts", () => {
  const full = async (): Promise<WeatherPage> => {
    const { out } = services();
    const mountain = { latitude: 1, longitude: 1, elevation: 9000, zone: ZONE } as never;
    const ahead = await out.mountain(mountain, NOW);
    return {
      town: "Fernhollow, Oregon",
      now: null,
      forecast: await out.forecast(TOWN, ZONE, NOW),
      warnings: await out.warnings(TOWN, NOW),
      air: await out.air(TOWN, NOW),
      places: [
        {
          id: 1,
          kind: "water",
          name: "Otter Bay",
          region: null,
          zone: ZONE,
          tides: await out.tides({ station: "8", zone: ZONE } as never, NOW),
        },
        {
          id: 2,
          kind: "mountain",
          name: "Mount Moss",
          region: null,
          zone: ZONE,
          elevation: 9000,
          days: ahead?.days ?? null,
          at: ahead?.at ?? null,
        },
      ],
    };
  };

  it("drops the hours, the tides and the warnings that are over", async () => {
    const page = inTime(await full(), NOW + 5 * HOUR, ZONE);
    expect(clockOf(page.forecast?.hours[0]?.at ?? "", ZONE)).toBe("6 PM");
    expect(page.warnings.list).toEqual([]);
    expect(page.places[0]).toMatchObject({ tides: [{ height: 8.1 }] });
  });

  it("doesn't count an old check as a check", async () => {
    const page = await full();
    expect(inTime(page, NOW + CHECK_GONE_MS - 1, ZONE).warnings.state).toBe("checked");
    expect(inTime(page, NOW + CHECK_GONE_MS, ZONE).warnings.state).toBe("unknown");
  });

  it("has no forecast, air or mountain once they are too old", async () => {
    const page = inTime(await full(), NOW + FORECAST_GONE_MS, ZONE);
    expect([page.forecast, page.air]).toEqual([null, null]);
    expect(page.places[1]).toMatchObject({ days: null });
  });

  it("puts the snow level a thousand feet under the freezing level", async () => {
    const [, mountain] = (await full()).places;
    expect(mountain).toMatchObject({
      days: [{ snowLevel: { low: 3200, high: 5900 } }, {}, {}, {}],
    });
  });
});

describe("the page and its places", () => {
  const app = (sources?: WeatherSources) => {
    const s = services();
    const t = makeApp();
    const app = createApp(
      t.db,
      testConfig,
      t.notifier,
      undefined,
      undefined,
      null,
      sources ?? weatherSources(s.fetchFn),
    );
    const call = (path: string, method = "GET", body?: unknown) =>
      app.request(`/api/weather${path}`, {
        method,
        headers: {
          "tailscale-user-login": t.sam.tailscaleLogin ?? "",
          "content-type": "application/json",
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    return { ...t, ...s, call };
  };
  const peak = (name = "Mount Moss", latitude = 40.123): Omit<PlaceFound, "station"> => ({
    kind: "mountain",
    name,
    region: "Moss, Oregon",
    latitude,
    longitude: -120,
    elevation: 9000,
    zone: ZONE,
  });

  it("asks nobody before there is a town", async () => {
    const t = app();
    const page = await t.json<WeatherPage>(t.call("/page"));
    expect(page).toMatchObject({ town: null, forecast: null, places: [] });
    expect(t.asked).toHaveLength(0);
  });

  it("lets each part fail alone, and never sends where the town is", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    try {
      for (const off of ["forecast", "warnings", "air", "tides", "mountain"]) {
        const t = app();
        setTown(t.db, { userId: t.sam.id, via: "app" }, TOWN);
        await t.call("/places", "POST", peak());
        await t.call("/places", "POST", { kind: "water", station: "8" });
        const s = services();
        s.state.off.add(off);
        const fresh = createApp(
          t.db,
          testConfig,
          t.notifier,
          undefined,
          undefined,
          null,
          weatherSources(s.fetchFn),
        );
        const res = await fresh.request("/api/weather/page", {
          headers: { "tailscale-user-login": t.sam.tailscaleLogin ?? "" },
        });
        const text = await res.text();
        expect(text).not.toMatch(/latitude|12\.34/);
        const page = JSON.parse(text) as WeatherPage;
        const [mountain, water] = page.places;
        expect({
          forecast: page.forecast !== null,
          warnings: page.warnings.state === "checked",
          air: page.air !== null,
          tides: water?.kind === "water" && water.tides !== null,
          mountain: mountain?.kind === "mountain" && mountain.days !== null,
        }).toEqual({
          forecast: off !== "forecast",
          warnings: off !== "warnings",
          air: off !== "air",
          tides: off !== "tides",
          mountain: off !== "mountain",
        });
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("adds and removes places, rounded, with a line in the history", async () => {
    const t = app();
    expect((await t.call("/places", "POST", peak())).status).toBe(200);
    // NOAA's own list says where a station is, and not whoever asks for it.
    await t.call("/places", "POST", { kind: "water", station: "8", name: "Elsewhere" });
    expect(listPlaces(t.db)).toMatchObject([
      { kind: "mountain", latitude: 40.12, elevation: 9000 },
      { kind: "water", name: "Otter Bay", latitude: 12.2, zone: "America/New_York" },
    ]);
    expect((await t.call("/places", "POST", peak())).status).toBe(409);
    expect((await t.call("/places/1", "DELETE")).status).toBe(200);
    expect((await t.call("/places/1", "DELETE")).status).toBe(404);
    const lines = t.db.prepare("SELECT summary FROM history ORDER BY id DESC LIMIT 3").all();
    expect(lines.map((l) => l.summary)).toEqual([
      "Taken off the weather page: Mount Moss",
      "Added to the weather page: Otter Bay",
      "Added to the weather page: Mount Moss",
    ]);
  });

  it("has room for a few places, and never keeps a secret", async () => {
    const t = app();
    const secret = "sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789";
    expect((await t.call("/places", "POST", peak(secret))).status).toBe(422);
    const find = await t.call("/places/find", "POST", { kind: "mountain", text: secret });
    expect(find.status).toBe(422);
    expect(t.asked).toHaveLength(0);
    for (let n = 0; n < MOST_PLACES; n++) {
      expect((await t.call("/places", "POST", peak(`Peak ${n}`, n))).status).toBe(200);
    }
    expect((await t.call("/places", "POST", peak("One more", 60))).status).toBe(409);
    expect((await t.call("/places", "POST", { ...peak(), zone: "Moon/Base" })).status).toBe(400);
  });

  it("finds the nearest tides first, and any by name", async () => {
    const t = app();
    setTown(t.db, { userId: t.sam.id, via: "app" }, TOWN);
    const find = (text: string) =>
      t.json<PlaceFound[]>(t.call("/places/find", "POST", { kind: "water", text }));
    expect((await find("")).map((p) => p.name)).toEqual(["Otter Bay", "Moss Point"]);
    expect((await find("point moss")).map((p) => p.name)).toEqual(["Moss Point"]);
  });

  it("says nothing about a place in the log", async () => {
    const t = app();
    setTown(t.db, { userId: t.sam.id, via: "app" }, TOWN);
    for (const part of ["forecast", "warnings", "air"]) t.state.off.add(part);
    await t.call("/page");
    expect(vi.mocked(console.error)).toHaveBeenCalled();
    expect(vi.mocked(console.error).mock.calls.flat().join(" ")).not.toMatch(/Fernhollow|12\.3|65/);
  });
});

describe("the rest of the day in one sentence", () => {
  /** One letter for each hour: r rain, d drizzle, s snow, t thunder, and a dot for dry. */
  const from = (clock: string, letters: string): HourAhead[] => {
    const start = Date.parse(`2027-04-13T${clock}:00-07:00`);
    const kinds: Record<string, WeatherKind> = {
      r: "rain",
      d: "drizzle",
      s: "snow",
      t: "thunder",
    };
    return [...letters.padEnd(40, ".")].map((letter, n) => ({
      at: new Date(start + n * HOUR).toISOString(),
      temperature: 40,
      feelsLike: 40,
      kind: kinds[letter] ?? "cloudy",
      strength: 0.5,
      cloud: 1,
      wind: 5,
      gusts: 8,
      chance: 50,
      rain: 0,
      light: true,
    }));
  };
  it.each([
    ["08:00", "", "Dry for the rest of the day."],
    ["03:00", "", "Dry all day."],
    ["21:00", "", "Dry tonight."],
    ["08:00", "rrrrrrr", "Rain until 3 PM, then dry."],
    ["08:00", "rrr.rrr", "Rain until 3 PM, then dry."],
    ["08:00", "r".repeat(16), "Rain for the rest of the day."],
    ["08:00", "...sssssssssssss", "Dry until 11 AM, then snow."],
    ["08:00", "...ddd", "Drizzle from 11 AM to 2 PM. Dry before and after."],
    ["08:00", "rr...rr", "Rain on and off until 3 PM, then dry."],
    ["08:00", "rr......rrrrrrrr", "Rain on and off for the rest of the day."],
    ["08:00", "rrtt", "Thunder and rain until 12 PM, then dry."],
    ["08:00", "ssrr", "Snow and rain until 12 PM, then dry."],
    // Rain tomorrow isn't about today.
    ["20:00", "..........rr", "Dry tonight."],
    ["19:00", ".....rrr", "Dry for the rest of the day."],
  ])("from %s with %j", (clock, letters, words) => {
    expect(wetWords(from(clock, letters), ZONE)).toBe(words);
  });
  it("has nothing to say without hours", () => expect(wetWords([], ZONE)).toBeNull());
});

describe("small words", () => {
  it("names the air as the index does", () => {
    expect([50, 51, 101, 151, 201, 301].map(aqiName)).toEqual([
      "Good",
      "Moderate",
      "Unhealthy for sensitive groups",
      "Unhealthy",
      "Very unhealthy",
      "Hazardous",
    ]);
  });
  it("says little rain as little", () => {
    expect([0, 0.02, 0.4, 0.25, 1.26].map(inches)).toEqual([
      null,
      "under 0.05 in",
      "0.4 in",
      "0.25 in",
      "1.3 in",
    ]);
  });
});

describe("the moon", () => {
  // An eclipse is a new or a full moon, so its time is known to the minute.
  it.each([
    ["new", "2024-04-08T18:21:00Z", "New moon"],
    ["full", "2025-03-14T06:55:00Z", "Full moon"],
    ["new", "2026-08-12T17:37:00Z", "New moon"],
  ] as const)("is %s at %s", (kind, when, name) => {
    const at = Date.parse(when);
    expect(Math.abs(nextMoon(kind, at - 10 * 24 * HOUR) - at)).toBeLessThan(3 * HOUR);
    expect(moonAt(at).name).toBe(name);
    expect(moonAt(at).lit).toBeCloseTo(kind === "full" ? 1 : 0, 1);
    expect(moonAt(at + 4 * 24 * HOUR).waxing).toBe(kind === "new");
  });
});
