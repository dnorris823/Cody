import { FlagPole, HeaderFlag, useMourning } from "./Flag.tsx";
import type { HolidayArt, Over } from "./holidays.ts";
import { COVE, POINT, Thing, VALLEY } from "./things.tsx";

// A quiet day: the flag and poppies. Nothing here moves.

const Flag = (props: { x: number; y: number; high: number; box: Over["box"] }) => (
  <FlagPole {...props} half={useMourning()} />
);

// Orcas Island flies its flag on the point, by the lighthouse. Everything else in a header
// stands clear of the shade behind the words.
const InHeader: HolidayArt["Front"] = ({ theme, wide }) => {
  const half = useMourning();
  if (theme === "orcas-island") return null;
  const x = !wide ? 55 : theme === "rainier" ? 42 : 47;
  return <HeaderFlag x={x} high={wide ? 62 : 52} half={half} />;
};

export const art: HolidayArt = {
  Front: InHeader,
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
    "o-point": { box: POINT, draw: () => <Flag x={868} y={338} high={250} box={POINT} /> },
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
