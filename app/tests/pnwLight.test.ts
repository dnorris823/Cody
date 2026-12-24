// The light over Puget Sound, and the inks it gives the pictures.

import { readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  lightAt,
  type Mix,
  NIGHT_PAGE,
  PHASES,
  type PnwTheme,
  skyOf,
  sunAt,
} from "../src/themes/pnw/light.ts";
import { recolor, table } from "../src/themes/pnw/print.ts";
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

describe("the pictures", () => {
  it.each([
    ["rainier", "r-"],
    ["orcas-island", "o-"],
    ["bainbridge", "b-"],
  ])("of %s are under 600 KB, so they load away from home", (_, letter) => {
    const shared = ["gull.webp", "isles.webp", "sun.webp", "fade.webp"];
    const files = readdirSync(ART).filter((f) => f.startsWith(letter) || shared.includes(f));
    expect(files.length).toBeGreaterThan(12);
    const bytes = files.reduce((sum, f) => sum + statSync(join(ART, f)).size, 0);
    expect(bytes).toBeLessThan(600 * 1024);
  });
});
