// The radar: what the service hears, what Cody hands on, and what an answer gives away. The
// places are cities far from any family here, because the radar only covers real ones.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app.ts";
import { weatherSources } from "../server/outlook.ts";
import { areaFor, isPicture, KEEP_RADAR, pick, radarSource, timesIn } from "../server/radar.ts";
import { RADAR_GONE_MS, RADAR_SIZE, type Radar, radarInTime } from "../shared/radar.ts";
import { makeApp, testConfig } from "./helpers.ts";

const OMAHA = { latitude: 41.26, longitude: -95.94 };
const LINCOLN = { latitude: 40.81, longitude: -96.68 };
const BERGEN = { latitude: 60.4, longitude: 5.32 };
const VANCOUVER = { latitude: 49.25, longitude: -123.1 };
const MINUTE = 60_000;

const said: string[] = [];
beforeEach(() => {
  said.length = 0;
  vi.spyOn(console, "error").mockImplementation((...words) => void said.push(words.join(" ")));
});
afterEach(() => vi.restoreAllMocks());

/** The outside of a PNG picture, which is all Cody looks at. */
function png(size = RADAR_SIZE): Buffer {
  const bytes = Buffer.alloc(80);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  bytes.write("IHDR", 12, "latin1");
  bytes.writeUInt32BE(size, 16);
  bytes.writeUInt32BE(size, 20);
  bytes.write("IEND", 72, "latin1");
  return bytes;
}
function service(now = Date.now()) {
  const asked: Array<{ url: URL; headers: Headers }> = [];
  const state = {
    now,
    list: null as Response | null,
    picture: () =>
      new Response(new Uint8Array(png()), { headers: { "content-type": "image/png; mode=8bit" } }),
  };
  const fetchFn = (async (address: string, init: RequestInit) => {
    const url = new URL(address);
    asked.push({ url, headers: new Headers(init.headers) });
    if (url.searchParams.get("request") !== "GetCapabilities") return state.picture();
    if (state.list) return state.list;
    const times = Array.from({ length: 60 }, (_, n) =>
      new Date(state.now - (59 - n) * 2 * MINUTE).toISOString(),
    );
    return new Response(`<Dimension name="time" units="ISO8601">${times.join()}</Dimension>`, {
      headers: { "content-type": "text/xml" },
    });
  }) as unknown as typeof fetch;
  return { asked, state, fetchFn, source: radarSource(fetchFn) };
}
const here = (radar: Radar) => {
  if (radar.state !== "here") throw new Error(radar.state);
  return radar;
};

describe("what the radar service hears", () => {
  it("is a square on a fixed grid, the same for towns all around", async () => {
    const { asked, source } = service();
    const [a, b] = [here(await source.radar(OMAHA)), here(await source.radar(LINCOLN))];
    // One list and one area for both.
    expect(asked).toHaveLength(1);
    expect(a.pictures).toEqual(b.pictures);
    await source.radarPicture(a.pictures[0]?.id ?? "");
    const { url, headers } = asked[1] as (typeof asked)[number];
    expect(url.host).toBe("opengeo.ncep.noaa.gov");
    const box = url.searchParams.get("bbox")?.split(",").map(Number) as number[];
    // Ten degrees wide, and the middle is a multiple of four.
    expect(((box[0] ?? 0) + (box[2] ?? 0)) / 2 / 111_319.4908).toBeCloseTo(-96, 3);
    expect(((box[2] ?? 0) - (box[0] ?? 0)) / 111_319.4908).toBeCloseTo(10, 3);
    expect(url.href).not.toMatch(/41\.2|95\.9|omaha|cody|norris|@/i);
    expect(headers.get("user-agent")).toBe("weather-client");
  });

  it("knows where there is none, without asking", async () => {
    const { asked, source } = service();
    expect(await source.radar(BERGEN)).toEqual({ state: "elsewhere" });
    expect(await source.radar(VANCOUVER)).toEqual({ state: "elsewhere" });
    expect(asked).toEqual([]);
    expect(areaFor({ latitude: 21.3, longitude: -157.9 })?.mosaic).toBe("hawaii");
    expect(areaFor({ latitude: 61.2, longitude: -149.9 })?.mosaic).toBe("alaska");
    expect(areaFor({ latitude: 18.4, longitude: -66.1 })?.mosaic).toBe("carib");
  });

  it("asks for each picture once, however many look", async () => {
    const { asked, source } = service();
    const { pictures } = here(await source.radar(OMAHA));
    const id = pictures.at(-1)?.id ?? "";
    await Promise.all([source.radarPicture(id), source.radarPicture(id)]);
    await source.radarPicture(id);
    expect(asked).toHaveLength(2);
  });
});

describe("what Cody hands on", () => {
  it("has no coordinates, and the dot only to about five miles", async () => {
    const { source } = service();
    const radar = here(await source.radar(OMAHA));
    expect(radar.dot).toEqual({ x: 51, y: expect.any(Number) });
    expect(Number.isInteger(radar.dot.y)).toBe(true);
    expect(JSON.stringify({ ...radar, map: null })).not.toMatch(/latitude|longitude|41\.|95\./);
    expect(radar.map.borders).toMatch(/^M/);
    expect(radar.map.land.length).toBeGreaterThan(20);
  });

  it("takes only a whole picture of the size it asked for", async () => {
    expect(isPicture(png())).toBe(true);
    expect(isPicture(png(100))).toBe(false);
    expect(isPicture(Buffer.from("<ServiceException>no</ServiceException>".repeat(3)))).toBe(false);
    const answers = [
      () => new Response("<html>", { headers: { "content-type": "text/html" } }),
      () => new Response("<svg>".repeat(30), { headers: { "content-type": "image/png" } }),
      () => new Response(new Uint8Array(2_000_000), { headers: { "content-type": "image/png" } }),
      () => new Response("busy", { status: 503 }),
    ];
    for (const answer of answers) {
      const { state, source } = service();
      const { pictures } = here(await source.radar(OMAHA));
      state.picture = answer;
      expect(await source.radarPicture(pictures[0]?.id ?? "")).toBeNull();
    }
    expect(said.join()).not.toMatch(/http|bbox|-96/);
  });

  it("says when the radar is missing, and drops pictures that are too old", async () => {
    const { state, source } = service();
    state.list = new Response("gone", { status: 500 });
    expect(await source.radar(OMAHA)).toEqual({ state: "missing" });
    state.list = null;
    const at = Date.now() + KEEP_RADAR;
    const radar = here(await source.radar(OMAHA, at));
    state.list = new Response("gone", { status: 500 });
    // The last ones still count for a while.
    expect((await source.radar(OMAHA, at + 30 * MINUTE)).state).toBe("here");
    expect(radarInTime(radar, at + RADAR_GONE_MS)).toEqual({ state: "missing" });
    expect(await source.radar(OMAHA, at + RADAR_GONE_MS)).toEqual({ state: "missing" });
  });

  it("picks one picture for every ten minutes", () => {
    const start = Date.parse("2027-01-13T10:00:00Z");
    const times = Array.from({ length: 60 }, (_, n) =>
      new Date(start + n * 2 * MINUTE).toISOString(),
    );
    const picked = pick(times, start + 118 * MINUTE);
    expect(picked).toHaveLength(12);
    expect(picked[1]).toBe("2027-01-13T10:10:00.000Z");
    expect(
      timesIn('<Dimension name="time">2027-01-13T10:00:00Z, junk,2027-99-13T10:00:00Z</Dimension>'),
    ).toEqual(["2027-01-13T10:00:00Z"]);
  });
});

describe("the radar in the API", () => {
  it("takes a device's place in the body, and forgets it", async () => {
    const t = makeApp();
    const { fetchFn } = service();
    const app = createApp(
      t.db,
      testConfig,
      t.notifier,
      undefined,
      undefined,
      null,
      weatherSources(fetchFn),
    );
    const ask = (path: string, body?: unknown) =>
      app.request(`/api${path}`, {
        method: body ? "POST" : "GET",
        headers: { "tailscale-user-login": "sam@example.com", "content-type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    // No town and no device.
    expect(await (await ask("/weather/radar")).json()).toEqual({ state: "missing" });
    const device = { ...OMAHA, age: 0 };
    const radar = here((await (await ask("/weather/radar", { device })).json()) as Radar);
    const address = `/weather/radar/${radar.pictures[0]?.id}`;
    const picture = await ask(address);
    expect(picture.headers.get("content-type")).toBe("image/png");
    expect(picture.headers.get("cache-control")).toContain("no-store");
    expect((await app.request(`/api${address}`)).status).toBe(401);
    await ask("/weather/forget", { device });
    expect((await ask(address)).status).toBe(404);
    expect((await ask("/weather/radar/41.26,-95.94")).status).toBe(400);
  });
});
