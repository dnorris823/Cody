// The weather where a device is: whose it is, what stays at home, and that the place is never
// written down. The town here is at the far end of the world on purpose. The family's is invented.

import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QueryFn } from "../server/agent/chat.ts";
import { codyTools } from "../server/agent/tools.ts";
import { createApp } from "../server/app.ts";
import { openDb } from "../server/db.ts";
import { type WeatherSources, weatherPage, weatherSources } from "../server/outlook.ts";
import * as repo from "../server/repo.ts";
import { nearestTown } from "../server/towns.ts";
import { setTown } from "../server/weather.ts";
import type { WeatherPage } from "../shared/forecast.ts";
import { DEVICE_GONE_MS, DEVICE_OLD_MS, type WeatherAnswer } from "../shared/weather.ts";
import { makeApp, testConfig } from "./helpers.ts";

const TOWN = { name: "Fernhollow", region: "Oregon", latitude: 12.3456, longitude: -65.4321 };
const HERE = { latitude: -54.80731, longitude: -68.30417, age: 0 };
/** Anything that says where the device is. */
const PLACE = /Ushuaia|54\.8|68\.3|-54|Tierra/;

/** Answers for the weather now and says no to the rest. It writes down where each one was for. */
function service() {
  const asked: URL[] = [];
  const fetchFn = (async (address: string) => {
    const url = new URL(address);
    asked.push(url);
    if (!url.searchParams.has("current")) return new Response("busy", { status: 503 });
    const far = Number(url.searchParams.get("latitude")) < 0;
    return Response.json({
      current: {
        time: Math.floor(Date.now() / 1000),
        temperature_2m: far ? 33 : 71,
        apparent_temperature: 30,
        weather_code: 3,
        cloud_cover: 90,
        wind_speed_10m: 4,
        wind_gusts_10m: 9,
      },
    });
  }) as unknown as typeof fetch;
  return { asked, weather: weatherSources(fetchFn) };
}

const said: string[] = [];
beforeEach(() => {
  said.length = 0;
  for (const level of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...words) => void said.push(words.join(" ")));
  }
});
afterEach(() => vi.restoreAllMocks());

function family(weather: WeatherSources, t = makeApp(), queryFn?: QueryFn) {
  setTown(t.db, { userId: t.sam.id, via: "app" }, TOWN);
  const config = { ...testConfig, anthropicApiKey: queryFn ? "test" : null };
  const app = createApp(t.db, config, t.notifier, undefined, queryFn, null, weather);
  const call = (who: { tailscaleLogin: string | null }, path: string, body?: unknown) =>
    app.request(`/api${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        "tailscale-user-login": who.tailscaleLogin ?? "",
        "content-type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return { ...t, call };
}

describe("the weather where a device is", () => {
  it("is for the device that asks, and everybody else keeps the town", async () => {
    const { asked, weather } = service();
    const t = family(weather);
    const phone = await t.json<WeatherAnswer>(t.call(t.sam, "/weather", { device: HERE }));
    expect(phone).toMatchObject({
      town: "Fernhollow, Oregon",
      device: { name: "Ushuaia", region: "Argentina" },
      now: { temperature: 33 },
    });
    // Sam's computer, and Alex.
    for (const who of [t.sam, t.alex]) {
      const other = await t.json<WeatherAnswer>(t.call(who, "/weather"));
      expect(other).toMatchObject({ device: null, now: { temperature: 71 } });
      expect(JSON.stringify(other)).not.toMatch(PLACE);
      expect(other).not.toHaveProperty("home");
    }
    const page = await t.json<WeatherPage>(t.call(t.sam, "/weather/page", { device: HERE }));
    expect(page).toMatchObject({ device: { name: "Ushuaia" }, now: { temperature: 33 } });
    // The services get the rounded place, and nobody gets numbers back.
    expect(JSON.stringify([phone, page])).not.toMatch(/54\.8|68\.3|latitude/);
    expect(asked.map((u) => u.searchParams.get("latitude")).filter(Boolean)).toContain("-54.80");
    expect(asked.join()).not.toMatch(/54\.807|68\.304/);
  });

  it("works for a family with no town, and says so when no town is near", async () => {
    const { weather } = service();
    const t = family(weather);
    setTown(t.db, { userId: t.sam.id, via: "app" }, null);
    const sea = { latitude: -48, longitude: -123, age: 0 };
    const answer = await t.json<WeatherAnswer>(t.call(t.sam, "/weather", { device: sea }));
    expect(answer).toMatchObject({ town: null, device: { name: null }, now: {} });
    expect(await t.json(t.call(t.sam, "/weather"))).toMatchObject({ town: null, now: null });
  });

  it("goes back to the town after a day", async () => {
    const { weather } = service();
    const t = family(weather);
    const old = { ...HERE, age: DEVICE_GONE_MS };
    const answer = await t.json<WeatherAnswer>(t.call(t.sam, "/weather", { device: old }));
    expect(answer).toMatchObject({ device: null, now: { temperature: 71 } });
  });

  it("sends the days at home too, for the chores", async () => {
    const asked: number[] = [];
    const t = family({
      ...service().weather,
      forecast: async ({ latitude }) => {
        asked.push(latitude);
        return null;
      },
    });
    const answer = await t.json<WeatherAnswer>(t.call(t.sam, "/weather", { device: HERE }));
    expect(answer).toHaveProperty("home");
    expect(asked).toEqual([-54.8, 12.34]);
  });

  it("asks again after the device turned it off", async () => {
    const { asked, weather } = service();
    const t = family(weather);
    await t.call(t.sam, "/weather", { device: HERE });
    const before = asked.length;
    expect((await t.call(t.sam, "/weather/forget", { device: HERE })).status).toBe(204);
    await t.call(t.sam, "/weather", { device: HERE });
    expect(asked.length).toBeGreaterThan(before);
  });

  it("refuses a place that isn't on the map", async () => {
    const t = family(service().weather);
    for (const device of [{ ...HERE, latitude: 91 }, { ...HERE, age: -1 }, null]) {
      expect((await t.call(t.sam, "/weather", { device })).status).toBe(400);
    }
  });
});

describe("the chat on a device with its own weather", () => {
  const tool = (age = 0) => {
    const t = family(service().weather);
    const one = codyTools({
      db: t.db,
      timezone: testConfig.timezone,
      notifier: t.notifier,
      calendar: {} as never,
      weather: service().weather,
      device: { ...HERE, age },
      user: t.sam,
    }).find((o) => o.name === "read_weather");
    return async (args: object) => {
      const result = await one?.handler(args as never, {});
      const [part] = result?.content ?? [];
      return part?.type === "text" ? part.text : "";
    };
  };
  it("names the place only when the person asks for it", async () => {
    const ask = tool();
    expect(await ask({})).toMatch(/33°/);
    expect(await ask({})).not.toMatch(PLACE);
    expect(await ask({ with_town: true })).toMatch(/Ushuaia/);
    expect(await ask({ at_home: true })).toMatch(/household's town.*71°/s);
  });
  it("says when the device was there, once that is long ago", async () => {
    expect(await tool(3 * DEVICE_OLD_MS)({})).toMatch(/3 hours ago/);
    expect(await tool(DEVICE_OLD_MS - 1)({})).not.toMatch(/hours ago/);
  });
  it("leaves out the headline of a warning, because it names a town", async () => {
    const weather: WeatherSources = {
      ...service().weather,
      warnings: async () => ({
        state: "checked",
        at: new Date().toISOString(),
        list: [
          {
            id: "one",
            event: "Wind Advisory",
            severity: "Moderate",
            headline: "Wind Advisory issued by NWS Ushuaia",
            description: "",
            instruction: null,
            starts: new Date().toISOString(),
            ends: new Date(Date.now() + 3_600_000).toISOString(),
            url: "https://www.weather.gov/",
          },
        ],
      }),
    };
    const t = family(weather);
    const page = await weatherPage(t.db, weather, "UTC", Date.now(), HERE);
    expect(page.warnings.list).toHaveLength(1);
    const one = codyTools({
      db: t.db,
      timezone: "UTC",
      notifier: t.notifier,
      calendar: {} as never,
      weather,
      device: HERE,
      user: t.sam,
    }).find((o) => o.name === "read_weather");
    const text = JSON.stringify(await one?.handler({} as never, {}));
    expect(text).toMatch(/Wind Advisory/);
    expect(text).not.toMatch(PLACE);
  });
});

describe("where a device is", () => {
  it("is in no table, no history and no log", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cody-place-"));
    try {
      const db = openDb(join(dir, "cody.db"));
      const system: repo.Actor = { userId: null, via: "system" };
      const sam = repo.createUser(db, system, { name: "Sam", tailscaleLogin: "sam@example.com" });
      const prompts: string[] = [];
      // A run that reads the weather the way the model does, and answers without the place.
      const queryFn = ((run: { prompt: unknown; options: { systemPrompt: string } }) => {
        prompts.push(JSON.stringify([run.prompt, run.options.systemPrompt]));
        return (async function* () {
          yield {
            type: "assistant",
            message: { content: [{ type: "text", text: "It is 33° and cloudy." }] },
          };
          yield {
            type: "result",
            subtype: "success",
            num_turns: 1,
            total_cost_usd: 0.01,
            usage: {
              input_tokens: 1,
              output_tokens: 1,
              cache_read_input_tokens: 0,
              cache_creation_input_tokens: 0,
            },
          };
        })();
      }) as unknown as QueryFn;
      const { weather } = service();
      const t = family(weather, { ...makeApp(), db, sam }, queryFn);
      await t.call(sam, "/weather", { device: HERE });
      await t.call(sam, "/weather/page", { device: HERE });
      await (await t.call(sam, "/chat", { text: "Do I need a coat?", device: HERE })).text();
      await t.call(sam, "/weather/forget", { device: HERE });
      await t.call(sam, "/weather", { device: { ...HERE, latitude: "-54.80731" } });
      expect(db.prepare("SELECT count(*) AS n FROM chat_messages").get()).toMatchObject({ n: 2 });
      expect(prompts.join()).not.toMatch(PLACE);
      db.close();
      const files = readdirSync(dir).map((name) => readFileSync(join(dir, name), "latin1"));
      expect(files.join()).toContain("Fernhollow");
      expect(files.join()).not.toMatch(/Ushuaia|54\.80|68\.30/);
      expect(said.join()).toMatch(/No forecast this time/);
      expect(said.join()).not.toMatch(PLACE);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the list of towns", () => {
  it("finds the nearest one, also across the date line", () => {
    expect(nearestTown(HERE)).toEqual({
      name: "Ushuaia",
      region: "Argentina",
      zone: "America/Argentina/Ushuaia",
    });
    expect(nearestTown({ latitude: 71.28, longitude: -156.78 }).region).toBe("Alaska");
    const near = nearestTown({ latitude: -17, longitude: -179.99 });
    expect(near.zone).toBe("Pacific/Fiji");
  });
  it("is small enough to ship", () => {
    expect(readFileSync("server/towns.tsv.br").length).toBeLessThan(400_000);
  });
});
