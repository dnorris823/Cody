import * as bulbs from "./bulbs.ts";
import type { HolidayArt } from "./holidays.ts";
import { Lights } from "./Lights.tsx";
import { COVE, FERRY, FIRS, FIRST, Fireworks, KELP, MADRONA, POINT } from "./things.tsx";

// Fireworks over the mountain and the water, and gold lights on the ferry, the dock, the
// lighthouse and the kelp. Under water, gold bubbles go up.

const GOLD = ["#f4c452", "#fbf0cd", "#e9a94a"];
const ROSE = ["#e58a6a", "#fbf0cd"] as const;
const SUN = ["#f4c452", "#fbe6b0"] as const;
const SEA = ["#8fc0d8", "#f4c452"] as const;

export const art: HolidayArt = {
  Sky: ({ wide }) => (
    <Fireworks
      bursts={
        wide
          ? [
              { x: 40, y: 34, size: 62, colors: SUN, at: 0, seed: 3 },
              { x: 52, y: 26, size: 50, colors: SEA, at: 0.36, seed: 8 },
              { x: 74, y: 30, size: 66, colors: ROSE, at: 0.62, seed: 5 },
              { x: 90, y: 24, size: 46, colors: SUN, at: 0.2, seed: 13 },
            ]
          : [
              { x: 81, y: 22, size: 50, colors: ROSE, at: 0.5, seed: 5 },
              { x: 94, y: 46, size: 40, colors: SEA, at: 0.7, seed: 8 },
            ]
      }
    />
  ),
  Near: ({ theme, wide }) =>
    wide ? null : <Fireworks bursts={[{ ...FIRST[theme], colors: SUN, at: 0, seed: 3 }]} />,
  Air: ({ wide }) => (
    <Fireworks
      bursts={
        wide
          ? [
              { x: 20, y: 62, size: 44, colors: ROSE, at: 0.12, seed: 21 },
              { x: 37, y: 44, size: 60, colors: SUN, at: 0.45, seed: 22 },
              { x: 55, y: 64, size: 46, colors: SEA, at: 0.75, seed: 23 },
              { x: 70, y: 42, size: 56, colors: ROSE, at: 0.28, seed: 24 },
              { x: 86, y: 60, size: 40, colors: SUN, at: 0.6, seed: 25 },
            ]
          : [
              { x: 26, y: 50, size: 48, colors: SUN, at: 0.1, seed: 21 },
              { x: 74, y: 40, size: 54, colors: ROSE, at: 0.45, seed: 22 },
              { x: 50, y: 74, size: 40, colors: SEA, at: 0.75, seed: 23 },
            ]
      }
    />
  ),
  bubble: { d: "M5 .6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8z", colors: GOLD },
  over: {
    "r-firs": {
      box: FIRS,
      draw: ([, to]) => to > 0.8 && <Lights at={bulbs.firs} r={4.4} box={FIRS} colors={GOLD} />,
    },
    "b-madrona": {
      box: MADRONA,
      draw: () => <Lights at={bulbs.madrona} r={6.4} box={MADRONA} colors={GOLD} />,
    },
    "b-ferry": {
      box: FERRY,
      draw: () => <Lights at={bulbs.ferry} r={2.6} box={FERRY} colors={GOLD} />,
    },
    "b-low": {
      box: COVE,
      draw: () => <Lights at={bulbs.dock} r={2.8} box={COVE} colors={GOLD} />,
    },
    "o-low": {
      box: KELP,
      draw: () => <Lights at={bulbs.kelp} r={4.2} box={KELP} colors={GOLD} />,
    },
    "o-point": {
      box: POINT,
      draw: () => (
        <>
          <Lights at={bulbs.point} r={4} box={POINT} colors={GOLD} />
          <Lights at={bulbs.house} r={3} box={POINT} colors={GOLD} still />
        </>
      ),
    },
  },
  prints: ["h-sparkler", "bp-bell", "h-partyhat"],
};
