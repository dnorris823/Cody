import * as bulbs from "./bulbs.ts";
import type { HolidayArt, Over } from "./holidays.ts";
import { Lights } from "./Lights.tsx";
import { COVE, FERRY, FIRS, KELP, MADRONA, POINT, Stand, Thing, VALLEY } from "./things.tsx";

// Lights on the firs, the lighthouse, the ferry and the dock, and even on the kelp. A
// decorated tree in the meadow and at the end of the dock.

const FIR: Over["box"] = [380, 589];
/** The decorated tree, and the lights on it. */
const Tree = (props: { x: number; y: number; w: number; box: Over["box"] }) => (
  <Thing art="h-tree" {...props}>
    <Lights at={bulbs.fir} r={5.4} box={FIR} />
  </Thing>
);

export const art: HolidayArt = {
  // The other two have a whole fir in the header, with lights on it.
  Near: ({ theme, wide }) =>
    theme === "bainbridge" && !wide ? (
      <Stand art="h-tree" w={34} x={52}>
        <Lights at={bulbs.fir} r={6.4} box={FIR} />
      </Stand>
    ) : null,
  over: {
    "r-firs": {
      box: FIRS,
      draw: ([from, to]) => (
        <>
          {from < 0.7 && <Lights at={bulbs.small} r={3.6} box={FIRS} still />}
          {to > 0.8 && <Lights at={bulbs.firs} r={4.4} box={FIRS} />}
        </>
      ),
    },
    "o-point": {
      box: POINT,
      draw: () => (
        <>
          <Lights at={bulbs.point} r={4} box={POINT} />
          <Lights at={bulbs.house} r={2.8} box={POINT} still />
        </>
      ),
    },
    "b-madrona": {
      box: MADRONA,
      draw: () => <Lights at={bulbs.madrona} r={6.4} box={MADRONA} />,
    },
    "b-ferry": { box: FERRY, draw: () => <Lights at={bulbs.ferry} r={2.6} box={FERRY} /> },
    "r-low": {
      box: VALLEY,
      draw: () => (
        <>
          <Lights at={bulbs.valley} r={3.6} box={VALLEY} />
          <Tree x={560} y={566} w={186} box={VALLEY} />
        </>
      ),
    },
    "o-low": { box: KELP, draw: () => <Lights at={bulbs.kelp} r={4.4} box={KELP} /> },
    "b-low": {
      box: COVE,
      draw: () => (
        <>
          <Lights at={bulbs.dock} r={2.8} box={COVE} />
          <Tree x={262} y={322} w={112} box={COVE} />
        </>
      ),
    },
  },
  prints: ["h-wreath", "h-ornament", "h-tree"],
};
