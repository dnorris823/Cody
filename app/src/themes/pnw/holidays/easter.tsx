import type { HolidayArt } from "./holidays.ts";
import { COVE, Corner, KELP, Thing, VALLEY } from "./things.tsx";

// Cherry blossom in the corner of the sky, painted eggs in the grass, and rabbits.

export const art: HolidayArt = {
  Front: ({ wide }) => <Corner art="h-blossom" w={wide ? 150 : 128} t={-9} />,
  over: {
    "r-low": {
      box: VALLEY,
      draw: () => (
        <>
          <Thing art="h-eggs" x={520} y={582} w={196} box={VALLEY} />
          <Thing art="h-rabbit" x={742} y={574} w={128} box={VALLEY} />
          <Thing art="h-eggs" x={1040} y={584} w={164} box={VALLEY} flip />
          <Thing art="h-rabbit" x={1216} y={572} w={96} box={VALLEY} flip />
        </>
      ),
    },
    "o-low": {
      box: KELP,
      draw: () => (
        <>
          <Thing art="h-eggs" x={650} y={672} w={176} box={KELP} />
          <Thing art="h-eggs" x={880} y={684} w={150} box={KELP} flip />
        </>
      ),
    },
    "b-low": {
      box: COVE,
      draw: () => (
        <>
          <Thing art="h-rabbit" x={262} y={322} w={84} box={COVE} />
          <Thing art="h-eggs" x={690} y={514} w={176} box={COVE} />
          <Thing art="h-rabbit" x={1190} y={500} w={110} box={COVE} flip />
          <Thing art="h-eggs" x={1330} y={510} w={170} box={COVE} flip />
        </>
      ),
    },
  },
  bubble: {
    d: "M5 .5c2 0 3.6 3 3.6 5.2A3.6 3.6 0 0 1 5 9.5a3.6 3.6 0 0 1-3.6-3.8C1.4 3.5 3 .5 5 .5z",
    colors: ["#f0b6bd", "#bfe0ea", "#f6e3a1", "#cfc3e6"],
  },
  prints: ["h-eggs", "h-rabbit"],
};
