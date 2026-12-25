import { FlagPole, HeaderFlag } from "./Flag.tsx";
import type { HolidayArt } from "./holidays.ts";
import { COVE, POINT, Stand, Thing, VALLEY } from "./things.tsx";

// A quiet day: the flag at the top of its pole, and a laurel wreath at its foot.

export const art: HolidayArt = {
  Near: ({ theme, wide }) => (
    <>
      <HeaderFlag theme={theme} wide={wide} />
      {!wide && (
        <Stand
          art="h-laurel"
          w={22}
          x={theme === "rainier" ? 50.4 : theme === "bainbridge" ? 48.4 : 62.4}
          y={theme === "orcas-island" ? 77 : 81}
        />
      )}
    </>
  ),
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
      wide: true,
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
