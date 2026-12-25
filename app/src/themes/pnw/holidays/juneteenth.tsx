import * as bulbs from "./bulbs.ts";
import type { HolidayArt } from "./holidays.ts";
import { COVE, FERRY, KELP, Pennants, POINT, Sunburst, VALLEY } from "./things.tsx";

// A new day: the sun comes up with a bursting star in it, over red, white and blue bunting.

// A string from tree to tree, and down to the lighthouse: x, y, x, y.
const ON_POINT = [
  1149, 66, 1128, 87, 1108, 100, 1087, 104, 1067, 100, 1046, 88, 1028, 114, 1011, 135, 994, 150,
  976, 159, 958, 162, 941, 160, 926, 192, 911, 215, 896, 231, 881, 237,
];

const PHONE = {
  rainier: { x: 71, y: 22, size: 118 },
  "orcas-island": { x: 60, y: 14, size: 92 },
  bainbridge: { x: 63, y: 24, size: 110 },
};

export const art: HolidayArt = {
  // On a phone the header is low, so the sun stands clear of the mountain and the clouds.
  Sky: ({ theme, wide }) =>
    wide ? <Sunburst x={66} y={76} size={150} /> : <Sunburst {...PHONE[theme]} />,
  Air: ({ theme, wide }) => (
    <Sunburst x={wide ? 48 : 50} y={theme === "bainbridge" ? 91 : 84} size={wide ? 92 : 96} />
  ),
  over: {
    "r-low": {
      box: VALLEY,
      draw: () => <Pennants at={bulbs.meadow} posts={bulbs.meadowPosts} size={15} box={VALLEY} />,
    },
    "o-low": { box: KELP, draw: () => <Pennants at={bulbs.kelp} size={15} box={KELP} /> },
    "o-point": {
      box: POINT,
      draw: () => <Pennants at={ON_POINT} size={17} box={POINT} />,
    },
    "b-ferry": { box: FERRY, draw: () => <Pennants at={bulbs.ferry} size={8} box={FERRY} /> },
    "b-low": { box: COVE, draw: () => <Pennants at={bulbs.dock} size={10} box={COVE} /> },
  },
  prints: ["h-bunting"],
};
