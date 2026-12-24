// Where the sun is over Puget Sound, and what that does to the colors of a scene.
// It uses the date and the clock. It never asks the phone where it is.

export const PHASES = ["dawn", "day", "dusk", "night"] as const;
export type Phase = (typeof PHASES)[number];

export interface Light {
  /** How much of each phase there is now. They add up to 1. */
  mix: Record<Phase, number>;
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
  const up = moon ? 0.45 + 0.4 * Math.sin(Math.PI * Math.min(1, Math.max(0, along))) : ramp(-6, 50, height);
  return { mix, disc: { x: Math.min(1, Math.max(0, along)), y: up, moon } };
}

type Oklab = [number, number, number];
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const toLab = (hex: string): Oklab => {
  const [r, g, b] = [1, 3, 5].map((n) => linear(Number.parseInt(hex.slice(n, n + 2), 16) / 255)) as Oklab;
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
    .map((c) => Math.round(Math.min(1, Math.max(0, gamma(Math.min(1, Math.max(0, c))))) * 255).toString(16).padStart(2, "0"))
    .join("")}`;
};
/** Two inks mixed the way an eye expects. `t` is how much of the second. */
export function blend(a: string, b: string, t: number): string {
  const [x, y] = [toLab(a), toLab(b)];
  return toHex(x.map((v, n) => v + ((y[n] as number) - v) * t) as Oklab);
}
/** Between the last sun and the night the colors would pass through gray. They pass through plum. */
export const PLUM = { rainier: [0.022, -0.052], "orcas-island": [0.024, -0.05], bainbridge: [0.012, -0.014] } as const;
export const plumAt = (mix: Record<Phase, number>) => 4 * mix.night * (mix.dusk + mix.dawn * 0.5);
export function blendAll(parts: ReadonlyArray<readonly [hex: string, weight: number]>, a = 0, b = 0): string {
  const sum: Oklab = [0, a, b];
  for (const [hex, weight] of parts) if (weight) toLab(hex).forEach((v, n) => { sum[n as 0 | 1 | 2] += v * weight; });
  return toHex(sum);
}
