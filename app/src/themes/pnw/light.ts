// Where the sun is over Puget Sound, and what that does to the colors of a scene.
// It uses the date and the clock. It never asks the phone where it is.

import type { Mode } from "../../../shared/themes.ts";
import { type Air, CLEAR, skyIn } from "./air.ts";

export const PHASES = ["dawn", "day", "dusk", "night"] as const;
export type Phase = (typeof PHASES)[number];
/** How much of each phase there is. They add up to 1. */
export type Mix = Record<Phase, number>;

export type PnwTheme = "rainier" | "orcas-island" | "bainbridge";

export interface Light {
  mix: Mix;
  /** The sun or the moon: 0 is the left edge and the horizon, 1 the right edge and the top. */
  disc: { x: number; y: number; moon: boolean };
}

const RAD = Math.PI / 180;
const LATITUDE = 47.6;
const LONGITUDE = -122.4;

/** The sun's height over the horizon in degrees, and its hour angle, west being positive. */
export function sunAt(when: Date): { height: number; hour: number } {
  const days = when.getTime() / 86_400_000 - 10957.5; // Days since noon on January 1, 2000.
  const anomaly = (357.528 + 0.9856003 * days) * RAD;
  const mean = 280.46 + 0.9856474 * days;
  const ecliptic = (mean + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
  const tilt = 23.439 * RAD;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(ecliptic));
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic)) / RAD;
  const sidereal = 280.4606 + 360.9856474 * days + LONGITUDE;
  const hour = ((((sidereal - ascension) % 360) + 540) % 360) - 180;
  const height =
    Math.asin(
      Math.sin(LATITUDE * RAD) * Math.sin(declination) +
        Math.cos(LATITUDE * RAD) * Math.cos(declination) * Math.cos(hour * RAD),
    ) / RAD;
  return { height, hour };
}

const ramp = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function lightAt(when: Date): Light {
  const { height, hour } = sunAt(when);
  const day = ramp(5, 13, height);
  const night = 1 - ramp(-9, -3, height);
  const low = Math.max(0, 1 - day - night);
  const morning = hour < 0;
  const mix = { dawn: morning ? low : 0, day, dusk: morning ? 0 : low, night };
  const moon = height < -5;
  // The moon takes the sun's path 12 hours later. It is a picture, not an almanac.
  const along = moon ? ((hour + 360) % 360) / 180 - 0.5 : hour / 180 + 0.5;
  const up = moon
    ? 0.45 + 0.4 * Math.sin(Math.PI * Math.min(1, Math.max(0, along)))
    : ramp(-6, 50, height);
  return { mix, disc: { x: Math.min(1, Math.max(0, along)), y: up, moon } };
}

type Oklab = [number, number, number];
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const toLab = (hex: string): Oklab => {
  const [r, g, b] = [1, 3, 5].map((n) =>
    linear(Number.parseInt(hex.slice(n, n + 2), 16) / 255),
  ) as Oklab;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
const toHex = ([L, a, b]: Oklab) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return `#${[
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
    .map((c) =>
      Math.round(Math.min(1, Math.max(0, gamma(Math.min(1, Math.max(0, c))))) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};
/** Between the last sun and the night the colors would pass through gray. They pass through plum. */
export const PLUM: Record<PnwTheme, readonly [a: number, b: number]> = {
  rainier: [0.022, -0.052],
  "orcas-island": [0.024, -0.05],
  bainbridge: [0.012, -0.014],
};
export const plumAt = (mix: Mix) => 4 * mix.night * (mix.dusk + mix.dawn * 0.5);
export function blendAll(
  parts: ReadonlyArray<readonly [hex: string, weight: number]>,
  a = 0,
  b = 0,
  air = CLEAR,
): string {
  const sum: Oklab = [0, a, b];
  for (const [hex, weight] of parts)
    if (weight)
      toLab(hex).forEach((v, n) => {
        sum[n as 0 | 1 | 2] += v * weight;
      });
  return toHex(skyIn(sum, air));
}

type Sky = readonly [top: string, horizon: string, disc: string];
/** The sky at the top, the sky at the horizon, and the sun or moon, for each phase. */
const SKIES: Record<PnwTheme, Record<Phase, Sky>> = {
  rainier: {
    dawn: ["#e2b9a0", "#f0d5b8", "#cf6238"],
    day: ["#d8bb92", "#e8d4b0", "#bd5527"],
    dusk: ["#c98d5f", "#e6b27c", "#a63c1b"],
    night: ["#22343a", "#33494c", "#eedfb8"],
  },
  "orcas-island": {
    dawn: ["#e4bfae", "#f5dfc4", "#fbe4c4"],
    day: ["#e8cc80", "#f5e5b3", "#fcf2cf"],
    dusk: ["#d6894a", "#f1bb6a", "#f8d88f"],
    night: ["#1a2e42", "#2a4459", "#eee7c8"],
  },
  bainbridge: {
    dawn: ["#8ba6a8", "#f5d8c0", "#fbe9cd"],
    day: ["#74999a", "#f1e1c3", "#f9eed4"],
    dusk: ["#2c565d", "#f1ca98", "#f7dcae"],
    night: ["#0b2731", "#1b4650", "#f0dfb8"],
  },
};
/** The dark page of each theme. In dark mode every picture moves a little toward it. */
export const NIGHT_PAGE: Record<PnwTheme, string> = {
  rainier: "#1f2a25",
  "orcas-island": "#1b3342",
  bainbridge: "#0f3439",
};
export function skyOf(theme: PnwTheme, mode: Mode, mix: Mix, air: Air = CLEAR): Sky {
  const [a, b] = PLUM[theme].map((v) => v * plumAt(mix)) as [number, number];
  const color = (n: 0 | 1 | 2) => {
    const hex = blendAll(
      PHASES.map((p) => [SKIES[theme][p][n], mix[p]] as const),
      a,
      b,
      // The sun and the moon keep their color. They go behind the clouds.
      // The dark is at the top, and the horizon stays light.
      n === 2 ? CLEAR : n === 1 ? { ...air, dark: air.dark * 0.4 } : air,
    );
    return mode === "dark"
      ? blendAll([
          [hex, 0.86],
          [NIGHT_PAGE[theme], 0.14],
        ])
      : hex;
  };
  return [color(0), color(1), color(2)];
}

/** What is behind the page under the sky: near the top, and at the foot. */
const GROUNDS: Record<PnwTheme, Record<Phase, readonly [near: string, deep: string]>> = {
  // Mist over the forest.
  rainier: {
    dawn: ["#ecd2b8", "#b9b3a0"],
    day: ["#e2d3ad", "#a9b48e"],
    dusk: ["#dcae80", "#7c7556"],
    night: ["#2e4346", "#1c2e2d"],
  },
  // Water, lit from above.
  "orcas-island": {
    dawn: ["#a9b0b2", "#56737f"],
    day: ["#8fb0b0", "#3d6b77"],
    dusk: ["#a08a72", "#3b525c"],
    night: ["#274155", "#122a3b"],
  },
  // Fog on the Sound.
  bainbridge: {
    dawn: ["#efd9c4", "#9db3b1"],
    day: ["#e6dcc4", "#86a7a2"],
    dusk: ["#dcab86", "#48696b"],
    night: ["#1c444d", "#0e2f38"],
  },
};
export function groundOf(
  theme: PnwTheme,
  mode: Mode,
  mix: Mix,
  air: Air = CLEAR,
): readonly [near: string, deep: string] {
  const color = (n: 0 | 1) => {
    const hex = blendAll(
      PHASES.map((p) => [GROUNDS[theme][p][n], mix[p]] as const),
      0,
      0,
      { ...air, dark: air.dark * 0.6 },
    );
    return mode === "dark"
      ? blendAll([
          [hex, 0.8],
          [NIGHT_PAGE[theme], 0.2],
        ])
      : hex;
  };
  return [color(0), color(1)];
}

/** The two inks for words on the sky. */
const INKS = ["#141e1a", "#fbf0da"] as const;
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((n) =>
    linear(Number.parseInt(hex.slice(n, n + 2), 16) / 255),
  ) as Oklab;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a) + 0.05, luminance(b) + 0.05];
  return Math.max(x, y) / Math.min(x, y);
}
/** The ink that reads best on this color, dark or pale. */
export const inkOn = (hex: string): string =>
  contrast(hex, INKS[0]) >= contrast(hex, INKS[1]) ? INKS[0] : INKS[1];

/** Small words need this much on the plain haze, so that some is left over the picture. */
const HAZE = 8.6;
/** The haze behind small words: the sky, moved away from the ink until the words are easy. */
export function hazeOn(sky: string): string {
  const ink = inkOn(sky);
  const away = ink === INKS[0] ? "#f6ead2" : "#101a1a";
  let haze = sky;
  for (let k = 1; k <= 10 && contrast(haze, ink) < HAZE; k++) {
    haze = blendAll([
      [sky, 1 - k / 10],
      [away, k / 10],
    ]);
  }
  return haze;
}
