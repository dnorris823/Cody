import { Art } from "../Scene.tsx";
import * as bulbs from "./bulbs.ts";
import type { HolidayArt, Over } from "./holidays.ts";
import { Lights } from "./Lights.tsx";

// Lights on the firs, the lighthouse, the ferry and the dock, and even on the kelp. A
// decorated tree in the meadow and at the end of the dock.

const FIRS: Over["box"] = [1240, 407];
const POINT: Over["box"] = [1240, 506];
const FERRY: Over["box"] = [640, 147];
const VALLEY: Over["box"] = [1700, 580];
const KELP: Over["box"] = [1600, 707];
const COVE: Over["box"] = [1700, 511];

const FIR: Over["box"] = [380, 589];
/** A tree with its foot at x, y in the picture's pixels. */
const Tree = ({ x, y, w, box }: { x: number; y: number; w: number; box: Over["box"] }) => (
  <div
    className="pnw-thing"
    style={{
      left: `${((x - w / 2) / box[0]) * 100}%`,
      bottom: `${(1 - y / box[1]) * 100}%`,
      width: `${(w / box[0]) * 100}%`,
    }}
  >
    <Art name="h-tree" />
    <Lights at={bulbs.fir} r={5.4} box={FIR} />
  </div>
);

export const art: HolidayArt = {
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
