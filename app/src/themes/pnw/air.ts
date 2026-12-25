// What the weather does to the light. The same inks serve every hour and every weather:
// this file only says how far they move. Weather.tsx draws the rain and the clouds.

import { isWindy, type WeatherNow } from "../../../shared/weather.ts";

export interface Air {
  /** How far the colors go toward gray, 0 to 1. The sun goes behind the clouds with it. */
  gray: number;
  /** How much darker it is, 0 to 1. */
  dark: number;
  /** How much the land fades into the sky, 0 to 1. */
  mist: number;
  /** How much snow lies on the land, 0 to 1. */
  snow: number;
}
export const CLEAR: Air = { gray: 0, dark: 0, mist: 0, snow: 0 };

export function airOf(now: WeatherNow | null): Air {
  if (!now) return CLEAR;
  const s = now.strength;
  switch (now.kind) {
    case "clear":
      return CLEAR;
    case "partly":
      return { ...CLEAR, gray: 0.12 };
    case "cloudy":
      return { gray: 0.62, dark: 0.15, mist: 0.08, snow: 0 };
    case "fog":
      return { gray: 0.62, dark: 0, mist: 0.75, snow: 0 };
    case "drizzle":
      return { gray: 0.7, dark: 0.25, mist: 0.4, snow: 0 };
    case "rain":
      return { gray: 0.78, dark: 0.3 + 0.3 * s, mist: 0.2, snow: 0 };
    case "snow":
      return { gray: 0.72, dark: 0.35, mist: 0.2, snow: 0.5 + 0.5 * s };
    case "thunder":
      return { gray: 0.8, dark: 0.85, mist: 0.1, snow: 0 };
  }
}

/** The classes a scene gets. pnw.css moves things faster on a windy day. */
export const airClass = (now: WeatherNow | null): string =>
  now && isWindy(now) ? "pnw-windy" : "";

type Lab = [number, number, number];
const ramp = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Moves one color of the sky into the weather. The clouds are indigo, as in the old prints. */
export function skyIn([l, a, b]: Lab, { gray, dark }: Air): Lab {
  const much = (1 - gray) ** 1.3;
  return [l * (1 - 0.3 * dark), a * much - 0.004 * gray, b * much - 0.02 * gray];
}

/**
 * Moves one ink of the land into the weather. `sky` is the color at the horizon, which is
 * where mist takes everything.
 */
export function landIn(color: Lab, air: Air, sky: Lab): Lab {
  const { snow, mist, dark } = air;
  // The land keeps more of its color than the sky does.
  let [l, a, b] = skyIn(color, { ...air, gray: air.gray * 0.62, dark: dark * 0.6 });
  if (snow) {
    // It lies where the light falls, so the darkest inks stay dark.
    const lies = snow * ramp(0.34, 0.62, color[0]);
    l += Math.max(0, 0.95 - l) * 0.62 * lies;
    a *= 1 - 0.6 * lies;
    b *= 1 - 0.6 * lies;
  }
  const far = 0.62 * mist;
  return [l + (sky[0] - l) * far, a + (sky[1] - a) * far, b + (sky[2] - b) * far];
}
