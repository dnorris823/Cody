// The time of day the pictures show: the clock, or an hour somebody holds.
// Invented people. No real family data in this repository.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResolvedSetting } from "../shared/settings.ts";
import {
  heldAt,
  holdHour,
  hourValue,
  minutesOf,
  type SceneTime,
  sceneTime,
  tryHour,
} from "../src/themes/hour.ts";
import { builtThemes } from "../src/themes/registry.ts";
import { makeApp } from "./helpers.ts";

const NOW = new Date(2026, 11, 24, 17, 5);
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});
afterEach(() => {
  tryHour(null);
  holdHour("clock");
  vi.useRealTimers();
});
const shown = () => hourValue(sceneTime().minutes);

describe("the time a picture shows", () => {
  it("is the real time until somebody holds it", () => {
    expect(sceneTime()).toEqual({ at: NOW, minutes: 17 * 60 + 5 });
    holdHour("06:40");
    expect(shown()).toBe("06:40");
    holdHour("clock");
    expect(sceneTime().at).toEqual(NOW);
  });

  it("shows where the thumb is before anything is saved, and lets go", () => {
    holdHour("06:40");
    tryHour(20 * 60);
    expect(shown()).toBe("20:00");
    tryHour(null);
    expect(shown()).toBe("06:40");
  });

  it("keeps the thumb's place when an older hour arrives", () => {
    tryHour(12 * 60);
    holdHour("11:00");
    expect(shown()).toBe("12:00");
    holdHour("12:00");
    tryHour(null);
    expect(shown()).toBe("12:00");
  });

  it("reads only real hours", () => {
    expect(["00:00", "23:55", "24:00", "7:00", "clock", null].map(minutesOf)).toEqual([
      0,
      1435,
      null,
      null,
      null,
      null,
    ]);
  });
});

describe("a held hour", () => {
  const themes = builtThemes().filter((t) => t.touches?.skyAt);
  const sky = (id: string, when: SceneTime) =>
    themes.find((t) => t.id === id)?.touches?.skyAt?.(id as never, "light", when);

  it("is offered by each theme whose picture follows the clock, and by no other", () => {
    expect(themes.map((t) => t.id)).toEqual([
      "rainier",
      "orcas-island",
      "bainbridge",
      "black-mesa-v2",
    ]);
  });

  it("looks the same in every season", () => {
    const before = sky("rainier", heldAt(19 * 60));
    vi.setSystemTime(new Date(2027, 5, 21, 12));
    expect(sky("rainier", heldAt(19 * 60))).toBe(before);
  });

  it("changes the sky between morning, midday and night", () => {
    const at = [1, 7, 13, 19].map((h) => sky("rainier", heldAt(h * 60)));
    expect(new Set(at).size).toBe(4);
    expect(sky("black-mesa-v2", heldAt(8 * 60))).not.toBe(sky("black-mesa-v2", heldAt(16 * 60)));
  });
});

describe("the time of day setting", () => {
  const put = (t: ReturnType<typeof makeApp>, value: unknown, scope = "mine") =>
    t.request(t.sam, "/api/settings/timeOfDay", "PUT", { scope, value });

  it("takes an hour or the clock, for one person", async () => {
    const t = makeApp();
    const hour = (all: ResolvedSetting[]) => all.find((s) => s.key === "timeOfDay");
    for (const value of ["clock", "19:10"]) {
      expect(hour(await t.json(put(t, value)))?.effective).toBe(value);
    }
    expect(hour(await t.json(t.request(t.alex, "/api/settings")))?.effective).toBe("clock");
  });

  it("refuses anything else, and a family default", async () => {
    const t = makeApp();
    for (const value of ["noon", "25:00", 12]) expect((await put(t, value)).status).toBe(400);
    expect((await put(t, "19:10", "family")).status).toBe(400);
  });
});
