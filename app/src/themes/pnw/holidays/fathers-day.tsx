import type { HolidayArt } from "./holidays.ts";
import { COVE, KELP, POINT, Stand, Thing, VALLEY } from "./things.tsx";

// A canoe pulled up on the shore, with a fishing rod in it. Under water, the trout it is after.

export const art: HolidayArt = {
  Front: ({ theme, wide }) =>
    theme === "orcas-island" ? null : (
      <Stand art="h-canoe" w={wide ? 104 : 66} x={wide ? 44 : 50} />
    ),
  over: {
    "r-low": {
      box: VALLEY,
      draw: () => <Thing art="h-canoe" x={800} y={552} w={360} box={VALLEY} />,
    },
    "o-point": {
      box: POINT,
      draw: () => <Thing art="h-canoe" x={690} y={424} w={230} box={POINT} />,
    },
    "o-low": {
      box: KELP,
      draw: () => (
        <>
          <Thing art="h-trout" x={690} y={600} w={230} box={KELP} />
          <Thing art="h-trout" x={960} y={280} w={180} box={KELP} flip />
        </>
      ),
    },
    "b-low": {
      box: COVE,
      draw: () => <Thing art="h-canoe" x={800} y={500} w={330} box={COVE} />,
    },
  },
  prints: ["h-trout", "h-canoe"],
};
