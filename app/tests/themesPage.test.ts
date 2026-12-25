// The Themes page: the weather a person picks for the picture, and what lives where.

import { existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ResolvedSetting, SETTING_GROUPS, SETTINGS } from "../shared/settings.ts";
import type { HistoryEntry } from "../shared/types.ts";
import {
  isPictureWeather,
  OUTSIDE,
  PICTURE_WEATHER,
  pictureLike,
  type SkyNow,
  type WeatherNow,
} from "../shared/weather.ts";
import { pages } from "../src/pages/registry.tsx";
import { builtThemes } from "../src/themes/registry.ts";
import { makeApp } from "./helpers.ts";

const RAIN: WeatherNow = {
  at: new Date().toISOString(),
  temperature: 44,
  feelsLike: 40,
  kind: "rain",
  strength: 0.7,
  cloud: 1,
  wind: 5,
  gusts: 8,
};

/** Says what a picture would draw. */
const Picture = ({ read }: { read: () => SkyNow | null }) => read()?.kind ?? "none";

/** The browser's side, opened fresh with what the last visit kept. */
async function opened(kept: Record<string, string>) {
  vi.resetModules();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept[key] ?? null,
    setItem: (key: string, value: string) => {
      kept[key] = value;
    },
    removeItem: (key: string) => {
      delete kept[key];
    },
  });
  const scene = await import("../src/themes/sceneWeather.ts");
  const { WeatherWords } = await import("../src/themes/WeatherWords.tsx");
  const { MemoryRouter } = await import("react-router");
  return {
    holdWeather: scene.pickedWeather.hold,
    tryWeather: scene.pickedWeather.tryOut,
    kept,
    picture: () => renderToStaticMarkup(createElement(Picture, { read: scene.useSceneWeather })),
    words: () =>
      renderToStaticMarkup(createElement(MemoryRouter, null, createElement(WeatherWords))),
  };
}
afterEach(() => vi.unstubAllGlobals());

describe("the weather in the picture", () => {
  it("is the weather outside until somebody picks another", async () => {
    const { picture, words } = await opened({ "cody.weather": JSON.stringify(RAIN) });
    expect(picture()).toBe("rain");
    expect(words()).toContain("44° and raining");
  });

  it("changes the picture and never the words", async () => {
    const t = await opened({ "cody.weather": JSON.stringify(RAIN) });
    t.holdWeather("snow");
    expect(t.picture()).toBe("snow");
    expect(t.words()).toContain("44° and raining");
    expect(t.words()).not.toContain("snow");
    t.holdWeather(OUTSIDE);
    expect(t.picture()).toBe("rain");
  });

  it("needs no town, and then there are no words", async () => {
    const t = await opened({});
    expect(t.picture()).toBe("none");
    t.holdWeather("thunder");
    expect(t.picture()).toBe("thunder");
    expect(t.words()).toBe("");
  });

  it("is there in the first picture of the next visit", async () => {
    const { kept, holdWeather } = await opened({});
    holdWeather("fog");
    expect((await opened(kept)).picture()).toBe("fog");
    expect((await opened({ "cody.sky": "lava" })).picture()).toBe("none");
  });

  it("shows a tap at once, and goes back when it couldn't be saved", async () => {
    const t = await opened({});
    t.tryWeather("snow");
    expect(t.picture()).toBe("snow");
    // The save of an earlier tap comes back. The later one counts.
    t.holdWeather("rain");
    expect(t.picture()).toBe("snow");
    t.tryWeather(null);
    expect(t.picture()).toBe("rain");
  });

  it("starts from what is outside", () => {
    expect(pictureLike(null)).toBe("rain");
    expect(pictureLike(RAIN)).toBe("rain");
    expect(pictureLike({ ...RAIN, strength: 1 })).toBe("hard-rain");
    expect(pictureLike({ ...RAIN, kind: "clear", strength: 0, wind: 30 })).toBe("wind");
    // Each choice looks most like itself.
    for (const [key, { sky }] of Object.entries(PICTURE_WEATHER)) {
      expect(isPictureWeather(key)).toBe(true);
      expect(pictureLike(sky), key).toBe(key);
      expect(sky, "a picked weather has no temperature").not.toHaveProperty("temperature");
    }
  });
});

describe("the setting for it", () => {
  const put = (t: ReturnType<typeof makeApp>, value: unknown, scope = "mine") =>
    t.request(t.sam, "/api/settings/pictureWeather", "PUT", { scope, value });

  it("is for one person, and is in the history", async () => {
    const t = makeApp();
    const now = (all: ResolvedSetting[]) => all.find((s) => s.key === "pictureWeather")?.effective;
    expect(now(await t.json(put(t, "hard-snow")))).toBe("hard-snow");
    expect(now(await t.json(t.request(t.alex, "/api/settings")))).toBe(OUTSIDE);
    const [last] = await t.json<HistoryEntry[]>(t.request(t.sam, "/api/history"));
    expect(last?.summary).toBe("Weather in the picture for Sam: Hard snow");
  });

  it("refuses anything else, and a family default", async () => {
    const t = makeApp();
    for (const value of ["lava", "", 3]) expect((await put(t, value)).status).toBe(400);
    expect((await put(t, "snow", "family")).status).toBe(400);
  });
});

describe("Themes and Settings", () => {
  it("are next to each other in the menu", () => {
    const you = pages.filter((p) => p.nav === "you").map((p) => p.path);
    expect(you.indexOf("/settings") - you.indexOf("/themes")).toBe(1);
  });

  it("have each setting in one place", () => {
    const groups = new Set(SETTING_GROUPS.map((g) => g.group));
    expect(groups.has("look")).toBe(false);
    for (const [key, { group }] of Object.entries(SETTINGS)) {
      expect(group === "look" || groups.has(group), key).toBe(true);
    }
  });

  it("have a picture of every theme, in light and in dark", () => {
    for (const { id } of builtThemes()) {
      for (const mode of ["light", "dark"]) {
        const file = new URL(`../src/themes/covers/${id}-${mode}.webp`, import.meta.url);
        expect(existsSync(file), `${id}, ${mode}`).toBe(true);
      }
    }
  });
});
