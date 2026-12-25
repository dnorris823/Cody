import type { HolidayArt } from "./holidays.ts";
import { COVE, Corner, KELP, POINT, Smoke, Thing, VALLEY } from "./things.tsx";

// Fall color, pumpkins, a wild turkey out for a walk, and smoke from the cabin.

export const art: HolidayArt = {
  Front: ({ wide }) => <Corner art="h-maple" w={wide ? 126 : 104} t={-5} />,
  bubble: {
    d: "M5 .5l1.1 2 1.7-.7-.5 2.1 2.2.3-1.7 1.4.8 1.2-2.9.3-.4 2.5h-.6l-.4-2.5-2.9-.3.8-1.2L.5 4.2l2.2-.3-.5-2.1 1.7.7z",
    colors: ["#d9573a", "#e9a24a", "#c8803a", "#e7c15c"],
  },
  over: {
    "r-low": {
      box: VALLEY,
      draw: () => (
        <>
          <Thing art="h-pumpkins" x={560} y={584} w={240} box={VALLEY} />
          <Thing art="h-turkey" x={856} y={568} w={200} box={VALLEY} />
          <Thing art="h-pumpkins" x={1170} y={584} w={180} box={VALLEY} flip />
        </>
      ),
    },
    "o-point": {
      box: POINT,
      draw: () => <Thing art="h-turkey" x={822} y={364} w={92} box={POINT} />,
    },
    "o-low": {
      box: KELP,
      draw: () => (
        <>
          <Thing art="h-pumpkins" x={660} y={682} w={220} box={KELP} />
          <Thing art="h-pumpkins" x={930} y={692} w={160} box={KELP} flip />
        </>
      ),
    },
    "b-low": {
      box: COVE,
      draw: () => (
        <>
          <Smoke x={1530} y={148} high={110} box={COVE} />
          <Thing art="h-pumpkins" x={262} y={326} w={104} box={COVE} />
          <Thing art="h-pumpkins" x={740} y={512} w={210} box={COVE} />
          <Thing art="h-turkey" x={1210} y={500} w={170} box={COVE} flip />
        </>
      ),
    },
  },
  prints: ["h-turkey", "h-acorn", "h-pumpkins"],
};
