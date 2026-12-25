import { FlagPole, HeaderFlag } from "./Flag.tsx";
import type { HolidayArt } from "./holidays.ts";
import { COVE, POINT, Stand, Thing, VALLEY } from "./things.tsx";

// A quiet day: the flag at the top of its pole, and a laurel wreath at its foot.

export const art: HolidayArt = {
  Front: ({ theme, wide }) => {
    if (theme === "orcas-island") return null;
    const x = !wide ? 55 : theme === "rainier" ? 42 : 47;
    return (
      <>
        <HeaderFlag x={x} high={wide ? 62 : 52} />
        <Stand art="h-laurel" w={wide ? 24 : 22} x={x - (wide ? 0.8 : 2.6)} />
      </>
    );
  },
  over: {
    "r-low": {
      box: VALLEY,
      draw: () => (
        <>
          <FlagPole x={820} y={540} high={350} box={VALLEY} />
          <Thing art="h-laurel" x={821} y={544} w={112} box={VALLEY} />
        </>
      ),
    },
    "o-point": {
      box: POINT,
      draw: () => (
        <>
          <FlagPole x={868} y={338} high={250} box={POINT} />
          <Thing art="h-laurel" x={868} y={354} w={66} box={POINT} />
        </>
      ),
    },
    "b-low": {
      box: COVE,
      draw: () => (
        <>
          <FlagPole x={392} y={312} high={250} box={COVE} />
          <Thing art="h-laurel" x={393} y={322} w={92} box={COVE} />
        </>
      ),
    },
  },
  prints: ["h-laurel"],
};
