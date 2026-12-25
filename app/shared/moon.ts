// Where the moon is in its month. It comes from the date alone, so no service is asked.
// Good to a few hours, which is enough for a name and a date.

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const sin = (degrees: number) => Math.sin(degrees * RAD);
const turn = (degrees: number) => ((degrees % 360) + 360) % 360;

/** How far the moon is ahead of the sun, in degrees. 0 is new and 180 is full. */
export function moonAngle(when: number): number {
  const d = when / DAY_MS - 10957.5; // Days since noon on January 1, 2000.
  const sunAnomaly = 357.528 + 0.9856003 * d;
  const sun = 280.46 + 0.9856474 * d + 1.915 * sin(sunAnomaly) + 0.02 * sin(2 * sunAnomaly);
  const mean = 218.316 + 13.176396 * d;
  const anomaly = 134.963 + 13.064993 * d;
  const ahead = mean - (280.46 + 0.9856474 * d);
  const moon =
    mean +
    6.289 * sin(anomaly) +
    1.274 * sin(2 * ahead - anomaly) +
    0.658 * sin(2 * ahead) -
    0.186 * sin(sunAnomaly) +
    0.214 * sin(2 * anomaly);
  return turn(moon - sun);
}

export interface Moon {
  /** "Full moon", "Waxing crescent". */
  name: string;
  /** How much of it is lit, 0 to 1. */
  lit: number;
  /** Whether it grows. North of the equator the light is on the right then. */
  waxing: boolean;
}

/** The day around new, full or half counts as that. The moon moves 12 degrees in a day. */
const NEAR = 7;
export function moonAt(when: number): Moon {
  const angle = moonAngle(when);
  const near = (at: number) => Math.abs(((angle - at + 540) % 360) - 180) < NEAR;
  const waxing = angle < 180;
  const name = near(0)
    ? "New moon"
    : near(90)
      ? "First quarter"
      : near(180)
        ? "Full moon"
        : near(270)
          ? "Last quarter"
          : `${waxing ? "Waxing" : "Waning"} ${angle < 90 || angle > 270 ? "crescent" : "gibbous"}`;
  return { name, lit: (1 - Math.cos(angle * RAD)) / 2, waxing };
}

/** The next time the moon is full, or new. */
export function nextMoon(kind: "full" | "new", from: number): number {
  const goal = kind === "full" ? 180 : 0;
  // Steps of the distance left, at the moon's mean speed. A few are enough.
  let at = from + (turn(goal - moonAngle(from)) / 12.190749) * DAY_MS;
  for (let k = 0; k < 6; k++) {
    const off = ((moonAngle(at) - goal + 540) % 360) - 180;
    at -= (off / 12.190749) * DAY_MS;
  }
  return at;
}
