// The light over Puget Sound, and the inks it gives the pictures.

import { readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { WeatherNow } from "../shared/weather.ts";
import { airOf } from "../src/themes/pnw/air.ts";
import {
  contrast,
  hazeOn,
  inkOn,
  lightAt,
  type Mix,
  NIGHT_PAGE,
  PHASES,
  type PnwTheme,
  skyOf,
  sunAt,
} from "../src/themes/pnw/light.ts";
import { recolor, table } from "../src/themes/pnw/print.ts";
import { emptyPrint, headPrint, placeOf } from "../src/themes/pnw/prints.ts";
import { THEME_REGISTRY } from "../src/themes/registry.ts";

const ART = join(dirname(fileURLToPath(import.meta.url)), "../src/themes/pnw/art");
const themes = ["rainier", "orcas-island", "bainbridge"] as const satisfies readonly PnwTheme[];
const only = (phase: keyof Mix): Mix => ({ dawn: 0, day: 0, dusk: 0, night: 0, [phase]: 1 });
/** The phase there is most of. */
const most = (mix: Mix) => PHASES.reduce((a, b) => (mix[b] > mix[a] ? b : a));

describe("the sun over Puget Sound", () => {
  // Noon by the sun is near 13:10 in June and 12:10 in December. The sun stands
  // at 90 - 47.6 degrees, plus or minus the 23.4 degrees the earth leans.
  it("stands high in June and low in December", () => {
    expect(sunAt(new Date("2027-06-21T13:11:00-07:00")).height).toBeCloseTo(65.8, 0);
    expect(sunAt(new Date("2027-12-21T12:08:00-08:00")).height).toBeCloseTo(19, 0);
  });

  it("comes up in the east and goes down in the west", () => {
    expect(sunAt(new Date("2027-06-21T07:00:00-07:00")).hour).toBeLessThan(0);
    expect(sunAt(new Date("2027-06-21T19:00:00-07:00")).hour).toBeGreaterThan(0);
  });
});

describe("the light of an hour", () => {
  it.each([
    ["2027-06-21T05:15:00-07:00", "dawn"],
    ["2027-06-21T12:00:00-07:00", "day"],
    ["2027-06-21T21:10:00-07:00", "dusk"],
    ["2027-06-21T01:00:00-07:00", "night"],
    ["2027-12-21T12:00:00-08:00", "day"],
    ["2027-12-21T18:30:00-08:00", "night"],
  ])("%s is %s", (when, phase) => {
    expect(most(lightAt(new Date(when)).mix)).toBe(phase);
  });

  it("always adds up to one, and moves in small steps", () => {
    const start = Date.parse("2027-03-20T00:00:00-07:00");
    let before = lightAt(new Date(start));
    for (let minutes = 5; minutes <= 24 * 60; minutes += 5) {
      const now = lightAt(new Date(start + minutes * 60_000));
      expect(PHASES.reduce((sum, p) => sum + now.mix[p], 0)).toBeCloseTo(1, 6);
      for (const p of PHASES) expect(Math.abs(now.mix[p] - before.mix[p])).toBeLessThan(0.25);
      expect(now.disc.x).toBeGreaterThanOrEqual(0);
      expect(now.disc.x).toBeLessThanOrEqual(1);
      before = now;
    }
  });

  it("reads the date and the clock, not the phone's time zone", () => {
    const here = lightAt(new Date("2027-06-21T12:00:00-07:00"));
    const same = lightAt(new Date("2027-06-21T19:00:00Z"));
    expect(same).toEqual(here);
  });
});

describe.each(themes)("the inks of %s", (theme) => {
  /** The lightness of one gray after it is printed. */
  const gray = (value: number, mode: "light" | "dark", mix: Mix) => {
    const pixel = new Uint8ClampedArray([value, value, value, 255]);
    recolor(pixel, table(theme, mode, mix));
    return (pixel[0] ?? 0) + (pixel[1] ?? 0) + (pixel[2] ?? 0);
  };

  it("keep light above dark at every hour", () => {
    for (const mode of ["light", "dark"] as const) {
      for (const phase of PHASES) {
        const steps = [40, 90, 140, 190, 235].map((v) => gray(v, mode, only(phase)));
        expect([...steps].sort((a, b) => a - b)).toEqual(steps);
      }
    }
  });

  it("are darker at night, and leave clear pixels alone", () => {
    expect(gray(190, "light", only("night"))).toBeLessThan(gray(190, "light", only("day")));
    const clear = new Uint8ClampedArray([10, 20, 30, 0]);
    recolor(clear, table(theme, "light", only("dusk")));
    expect([...clear]).toEqual([10, 20, 30, 0]);
  });

  it("give a sky of hex colors, and the dark page is the theme's own", () => {
    for (const mode of ["light", "dark"] as const)
      for (const phase of PHASES)
        for (const color of skyOf(theme, mode, only(phase)))
          expect(color).toMatch(/^#[0-9a-f]{6}$/);
    expect(THEME_REGISTRY[theme]?.themeColor.dark).toBe(NIGHT_PAGE[theme]);
  });
});

describe.each(themes)("the weather in %s", (theme) => {
  const kinds: Array<[WeatherNow["kind"], number]> = [
    ["clear", 0],
    ["partly", 0],
    ["cloudy", 0],
    ["fog", 0],
    ["drizzle", 0.25],
    ["rain", 1],
    ["snow", 1],
    ["thunder", 1],
  ];
  const now = (kind: WeatherNow["kind"], strength: number): WeatherNow => ({
    at: "2027-04-13T20:00:00Z",
    temperature: 44,
    feelsLike: 40,
    kind,
    strength,
    cloud: 1,
    wind: 5,
    gusts: 9,
  });
  const looks = (["light", "dark"] as const).flatMap((mode) =>
    PHASES.flatMap((phase) => kinds.map(([k, s]) => ({ mode, phase, air: airOf(now(k, s)), k }))),
  );

  it("keeps small words readable on the haze behind them", () => {
    for (const { mode, phase, air, k } of looks) {
      const sky = skyOf(theme, mode, only(phase), air)[0];
      const words = contrast(hazeOn(sky), inkOn(sky));
      expect(words, `${mode} ${phase} ${k}`).toBeGreaterThan(6);
    }
  });

  it("keeps light above dark, so the land still reads as land", () => {
    for (const { mode, phase, air, k } of looks) {
      const inks = table(theme, mode, only(phase), { air });
      const steps = [40, 90, 140, 190, 235].map((v) => {
        const pixel = new Uint8ClampedArray([v, v, v, 255]);
        recolor(pixel, inks);
        return (pixel[0] ?? 0) + (pixel[1] ?? 0) + (pixel[2] ?? 0);
      });
      expect(
        [...steps].sort((a, b) => a - b),
        `${mode} ${phase} ${k}`,
      ).toEqual(steps);
    }
  });

  it("changes nothing without weather, or on a clear day", () => {
    expect(airOf(null)).toBe(airOf(now("clear", 0)));
    expect(skyOf(theme, "light", only("day"), airOf(null))).toEqual(
      skyOf(theme, "light", only("day")),
    );
  });

  it("is grayer and darker in a storm", () => {
    const [clear, storm] = [null, now("thunder", 1)].map((w) =>
      skyOf(theme, "light", only("day"), airOf(w)),
    );
    const parts = (hex = "#000000") =>
      [1, 3, 5].map((n) => Number.parseInt(hex.slice(n, n + 2), 16));
    const color = (hex?: string) => Math.max(...parts(hex)) - Math.min(...parts(hex));
    const light = (hex?: string) => parts(hex).reduce((a, b) => a + b);
    expect(color(storm?.[0])).toBeLessThan(color(clear?.[0]));
    expect(light(storm?.[0])).toBeLessThan(light(clear?.[0]));
  });
});

describe("the pictures", () => {
  it("has a small print for every page and every empty list", () => {
    const files = readdirSync(ART);
    for (const theme of themes) {
      for (const path of [
        "/list",
        "/calendar",
        "/plans/4",
        "/areas",
        "/chores/areas/2",
        "/check",
        "/costs",
        "/weather",
      ]) {
        const place = placeOf(path);
        if (!place) throw new Error(`${path} has no print`);
        const [head, empty] = [headPrint(theme, place), emptyPrint(theme, place)];
        expect(files).toEqual(expect.arrayContaining([`${head}.webp`, `${empty}.webp`]));
        expect(empty).not.toBe(head);
      }
      for (const n of [0, 1, 5]) expect(files).toContain(`${emptyPrint(theme, "day", n)}.webp`);
    }
    // Today has the whole scene, and no print.
    expect(placeOf("/")).toBeUndefined();
    for (const file of files.filter((f) => /^[rob]p-/.test(f)))
      expect(statSync(join(ART, file)).size, file).toBeLessThan(20 * 1024);
  });

  it("of the weather are small, because they load when it rains", () => {
    const files = readdirSync(ART).filter((f) => f.startsWith("w-"));
    const bytes = files.reduce((sum, f) => sum + statSync(join(ART, f)).size, 0);
    expect(bytes).toBeLessThan(150 * 1024);
  });

  it.each([
    ["rainier", "r-"],
    ["orcas-island", "o-"],
    ["bainbridge", "b-"],
  ])("of %s are under 680 KB, so they load away from home", (_, letter) => {
    const shared = ["gull.webp", "isles.webp", "sun.webp", "fade.webp"];
    const files = readdirSync(ART).filter((f) => f.startsWith(letter) || shared.includes(f));
    expect(files.length).toBeGreaterThan(12);
    const bytes = files.reduce((sum, f) => sum + statSync(join(ART, f)).size, 0);
    expect(bytes).toBeLessThan(680 * 1024);
  });
});
