import type { HolidayArt } from "./holidays.ts";
import { COVE, KELP, POINT, Stand, Thing, VALLEY } from "./things.tsx";

// Two herons, and wild bleeding hearts in bloom around them. Under water, two seals.

export const art: HolidayArt = {
  Near: ({ theme, wide }) =>
    wide && theme === "orcas-island" ? null : (
      <Stand
        art="h-herons"
        {...(wide
          ? { w: 58, x: 47 }
          : theme === "orcas-island"
            ? { w: 46, x: 55, y: 80 }
            : { w: 46, x: 51 })}
      />
    ),
  over: {
    "r-low": {
      box: VALLEY,
      draw: () => (
        <>
          <Thing art="h-herons" x={742} y={536} w={150} box={VALLEY} />
          <Thing art="h-hearts" x={520} y={580} w={176} box={VALLEY} />
          <Thing art="h-hearts" x={940} y={584} w={150} box={VALLEY} flip />
          <Thing art="h-hearts" x={1190} y={582} w={128} box={VALLEY} />
        </>
      ),
    },
    "o-point": {
      wide: true,
      box: POINT,
      draw: () => <Thing art="h-herons" x={742} y={374} w={78} box={POINT} />,
    },
    "o-low": {
      box: KELP,
      draw: () => (
        <>
          <Thing art="op-seal" x={560} y={672} w={196} box={KELP} />
          <Thing art="op-seal" x={762} y={690} w={196} box={KELP} flip />
        </>
      ),
    },
    "b-low": {
      box: COVE,
      draw: () => (
        <>
          <Thing art="h-herons" x={262} y={324} w={128} box={COVE} />
          <Thing art="h-hearts" x={716} y={512} w={150} box={COVE} />
          <Thing art="h-hearts" x={1250} y={508} w={176} box={COVE} flip />
        </>
      ),
    },
  },
  bubble: {
    d: "M5 9.2C2 6.7.7 5.2.7 3.4.7 2 1.7 1 3 1c.8 0 1.6.4 2 1.2C5.4 1.4 6.2 1 7 1c1.3 0 2.3 1 2.3 2.4C9.3 5.2 8 6.7 5 9.2z",
    colors: ["#e08a92", "#cf4b45", "#f3c9c4"],
  },
  prints: ["h-hearts", "h-herons"],
};
