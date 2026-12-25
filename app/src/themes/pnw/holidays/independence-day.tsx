import * as bulbs from "./bulbs.ts";
import { FlagPole, HeaderFlag } from "./Flag.tsx";
import type { HolidayArt } from "./holidays.ts";
import { Lights } from "./Lights.tsx";
import { COVE, FERRY, FIRST, Fireworks, KELP, POINT, VALLEY } from "./things.tsx";

// Fireworks, and flags on the cabin, the dock, the ferry and the lighthouse.

const RED = ["#e2705a", "#fbf0cd"] as const;
const CREAM = ["#fbf0cd", "#f4c452"] as const;
const BLUE = ["#8fb8dc", "#fbf0cd"] as const;
const COLORS = ["#d95b47", "#fbf0cd", "#6f9ccb"];

export const art: HolidayArt = {
  Sky: ({ wide }) => (
    <Fireworks
      bursts={
        wide
          ? [
              { x: 38, y: 32, size: 58, colors: RED, at: 0, seed: 31 },
              { x: 50, y: 24, size: 48, colors: CREAM, at: 0.4, seed: 32 },
              { x: 63, y: 34, size: 60, colors: BLUE, at: 0.2, seed: 33 },
              { x: 76, y: 24, size: 54, colors: RED, at: 0.7, seed: 34 },
              { x: 91, y: 30, size: 50, colors: CREAM, at: 0.55, seed: 35 },
            ]
          : [
              { x: 81, y: 22, size: 50, colors: BLUE, at: 0.5, seed: 33 },
              { x: 95, y: 40, size: 42, colors: CREAM, at: 0.7, seed: 35 },
            ]
      }
    />
  ),
  Near: ({ theme, wide }) => (
    <>
      {!wide && (
        <Fireworks
          bursts={[{ ...FIRST[theme], colors: theme === "rainier" ? RED : CREAM, at: 0, seed: 31 }]}
        />
      )}
      <HeaderFlag theme={theme} wide={wide} />
    </>
  ),
  Air: ({ wide }) => (
    <Fireworks
      bursts={
        wide
          ? [
              { x: 16, y: 58, size: 46, colors: BLUE, at: 0.12, seed: 41 },
              { x: 32, y: 40, size: 60, colors: RED, at: 0.5, seed: 42 },
              { x: 48, y: 62, size: 48, colors: CREAM, at: 0.78, seed: 43 },
              { x: 63, y: 38, size: 58, colors: BLUE, at: 0.3, seed: 44 },
              { x: 78, y: 58, size: 48, colors: RED, at: 0.64, seed: 45 },
              { x: 91, y: 40, size: 40, colors: CREAM, at: 0, seed: 46 },
            ]
          : [
              { x: 25, y: 46, size: 50, colors: RED, at: 0.1, seed: 41 },
              { x: 74, y: 38, size: 54, colors: BLUE, at: 0.45, seed: 42 },
              { x: 50, y: 72, size: 42, colors: CREAM, at: 0.75, seed: 43 },
            ]
      }
    />
  ),
  bubble: {
    d: "M5 .6l1.3 2.9 3.1.3-2.3 2.1.7 3.1L5 7.4 2.2 9l.7-3.1L.6 3.8l3.1-.3z",
    colors: COLORS,
  },
  over: {
    "r-low": { box: VALLEY, draw: () => <FlagPole x={760} y={566} high={300} box={VALLEY} /> },
    "o-point": {
      wide: true,
      box: POINT,
      draw: () => <FlagPole x={868} y={338} high={250} box={POINT} />,
    },
    "o-low": {
      box: KELP,
      draw: () => <Lights at={bulbs.kelp} r={4.2} box={KELP} colors={COLORS} />,
    },
    // The ferry is small, so its flag is large for its pole.
    "b-ferry": {
      box: FERRY,
      draw: () => <FlagPole x={26} y={96} high={78} size={34} box={FERRY} />,
    },
    "b-low": {
      box: COVE,
      draw: () => (
        <>
          <FlagPole x={392} y={312} high={200} box={COVE} />
          <FlagPole x={1552} y={196} high={110} size={32} box={COVE} />
        </>
      ),
    },
  },
  prints: ["h-pie", "h-sparkler", "h-bunting"],
};
