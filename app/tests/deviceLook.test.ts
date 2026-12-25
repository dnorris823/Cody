// The browser's half of a device's own weather: when it asks, what it keeps, and what it says.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Device } from "../src/lib/devicePlace.ts";
import {
  placeWords,
  settingWords,
  shortPlace,
  troubleWords,
  wasThere,
} from "../src/weather/deviceWords.ts";

const KEY = "cody.device-place";
const MINUTE = 60_000;
const NOW = new Date(2027, 3, 13, 14, 10).getTime();

let kept: Map<string, string>;
let sent: Array<{ path: string; body: string }>;
let spot: { latitude: number; longitude: number } | number | null;
let state: PermissionState;
let looks: number;
let back: () => void;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: NOW });
  kept = new Map();
  sent = [];
  spot = { latitude: -54.80731, longitude: -68.30417 };
  state = "granted";
  looks = 0;
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => kept.set(k, v),
    removeItem: (k: string) => kept.delete(k),
  });
  vi.stubGlobal("window", { isSecureContext: true });
  vi.stubGlobal("document", {
    visibilityState: "visible",
    addEventListener: (_: string, fn: () => void) => {
      back = fn;
    },
    removeEventListener: () => {},
  });
  vi.stubGlobal("navigator", {
    permissions: { query: async () => ({ state }) },
    geolocation: {
      getCurrentPosition: (ok: (p: object) => void, no: (e: object) => void) => {
        looks++;
        if (typeof spot === "number") no({ code: spot });
        else if (spot) ok({ coords: spot });
      },
    },
  });
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    sent.push({ path, body: String(init.body) });
    return new Response(null, { status: 204 });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const open = () => import("../src/lib/devicePlace.ts");
const flush = () => vi.advanceTimersByTimeAsync(0);
const keep = (age: number) =>
  kept.set(KEY, JSON.stringify({ place: { latitude: 10, longitude: 20, at: NOW - age } }));

describe("a device's own place", () => {
  it("never looks before somebody turns it on", async () => {
    const it = await open();
    const stop = it.startDevicePlace();
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(looks).toBe(0);
    expect(it.deviceAt()).toBeNull();
    stop();
  });

  it("keeps one rounded place, and tells the server to forget the last one", async () => {
    const it = await open();
    it.turnOn();
    await flush();
    expect(it.deviceAt()).toEqual({ latitude: -54.8, longitude: -68.3, age: 0 });
    spot = { latitude: 1.011, longitude: 2 };
    await it.look(true);
    expect(JSON.parse(kept.get(KEY) ?? "")).toEqual({
      place: { latitude: 1.02, longitude: 2, at: NOW },
    });
    expect(sent).toEqual([
      {
        path: "/api/weather/forget",
        body: JSON.stringify({ device: { latitude: -54.8, longitude: -68.3, age: 0 } }),
      },
    ]);
    it.turnOff();
    expect(kept.size).toBe(0);
    expect(it.deviceAt()).toBeNull();
    expect(sent).toHaveLength(2);
  });

  it("looks when it opens, every 15 minutes, and after 10 minutes away", async () => {
    keep(0);
    const it = await open();
    const stop = it.startDevicePlace();
    await flush();
    expect(looks).toBe(1);
    await vi.advanceTimersByTimeAsync(14 * MINUTE);
    expect(looks).toBe(1);
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(looks).toBe(2);
    await vi.advanceTimersByTimeAsync(9 * MINUTE);
    back();
    expect(looks).toBe(2);
    await vi.advanceTimersByTimeAsync(MINUTE);
    back();
    await flush();
    expect(looks).toBe(3);
    stop();
  });

  it("doesn't make the browser ask without a tap", async () => {
    keep(5 * MINUTE);
    state = "prompt";
    const it = await open();
    await it.look();
    expect(looks).toBe(0);
    // The last place counts for now.
    expect(it.deviceAt()).toMatchObject({ latitude: 10 });
    await it.look(true);
    expect(looks).toBe(1);
  });

  it("forgets the place when the permission is gone, and stays off after a first no", async () => {
    keep(5 * MINUTE);
    state = "denied";
    const it = await open();
    await it.look();
    expect(it.deviceAt()).toBeNull();
    expect(kept.get(KEY)).toBe('{"place":null}');
    it.turnOff();
    spot = 1;
    it.turnOn();
    await flush();
    expect(kept.size).toBe(0);
  });

  it("gives up on a silent phone, and drops an answer that comes after turning it off", async () => {
    spot = null;
    const it = await open();
    it.turnOn();
    let done = false;
    void it.look().then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(11_000);
    expect(done).toBe(true);
    expect(it.deviceAt()).toBeNull();
    spot = { latitude: 1, longitude: 2 };
    const late = it.look(true);
    it.turnOff();
    await late;
    expect(kept.size).toBe(0);
  });

  it("goes back to the town after a day, and waits for a look when the place is old", async () => {
    keep(24 * 60 * MINUTE);
    expect((await open()).deviceAt()).toBeNull();
    vi.resetModules();
    keep(2 * 60 * MINUTE);
    const it = await open();
    await it.settled();
    expect(it.deviceAt()).toMatchObject({ latitude: -54.8, age: 0 });
  });
});

describe("the words", () => {
  const device: Device = { on: true, looking: false, trouble: null, at: NOW, old: false };
  const near = { name: "Ushuaia", region: "Argentina", zone: "UTC" };
  const place = { town: "Fernhollow, Oregon", device: near };
  it("says where, and when that was long ago", () => {
    expect(placeWords(place, device)).toBe("In Ushuaia, Argentina, where this device is");
    const old = { ...device, old: true };
    expect(placeWords(place, old)).toBe("In Ushuaia, Argentina, where this device was at 2:10 PM");
    expect(wasThere(place, device)).toBe("");
    expect(wasThere(place, old)).toBe("You were there at 2:10 PM.");
    expect(settingWords(place, old)).toBe("In Ushuaia, Argentina, at 2:10 PM");
    expect(shortPlace(place, old)).toBe(" in Ushuaia");
    vi.setSystemTime(NOW + 12 * 60 * MINUTE);
    expect(wasThere(place, old)).toBe("You were there at 2:10 PM yesterday.");
    const none = { ...place, device: { ...near, name: null } };
    expect(placeWords(none, device)).toBe("Near this device");
    expect(shortPlace({ ...place, device: null }, device)).toBe(" in Fernhollow");
    expect(shortPlace(place, { ...device, on: false })).toBe("");
  });
  it("says what to do about each problem", () => {
    for (const one of ["denied", "ask", "slow", "lost"] as const) {
      expect(troubleWords(one, "Look again")).toMatch(/tap "Look again"\.$/);
    }
  });
});
