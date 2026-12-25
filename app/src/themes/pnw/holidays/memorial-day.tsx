import { FlagPole, HeaderFlag, useMourning } from "./Flag.tsx";
import type { HolidayArt, Over } from "./holidays.ts";
import { COVE, POINT, Thing, VALLEY } from "./things.tsx";

// A quiet day: the flag and poppies. Nothing here moves.

const Flag = (props: { x: number; y: number; high: number; box: Over["box"] }) => (
  <FlagPole {...props} half={useMourning()} />
);

export const art: HolidayArt = {
  Near: (at) => <HeaderFlag {...at} half={useMourning()} />,
  over: {
    "r-low": {
      box: VALLEY,
      draw: () => (
        <>
          <Flag x={760} y={566} high={360} box={VALLEY} />
          <Thing art="h-poppies" x={640} y={582} w={120} box={VALLEY} />
          <Thing art="h-poppies" x={860} y={584} w={104} box={VALLEY} flip />
          <Thing art="h-poppies" x={1060} y={584} w={112} box={VALLEY} />
        </>
      ),
    },
    "o-point": {
      wide: true,
      box: POINT,
      draw: () => <Flag x={868} y={338} high={250} box={POINT} />,
    },
    "b-low": {
      box: COVE,
      draw: () => (
        <>
          <Flag x={392} y={312} high={250} box={COVE} />
          <Thing art="h-poppies" x={720} y={512} w={104} box={COVE} />
          <Thing art="h-poppies" x={1220} y={508} w={118} box={COVE} flip />
        </>
      ),
    },
  },
  prints: ["h-poppies"],
};
