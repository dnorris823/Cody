import type { HolidayArt } from "./holidays.ts";
import { COVE, POINT, Rainbow, Stand, Thing, VALLEY } from "./things.tsx";

// Shamrocks in the meadow and on the beach, and a rainbow behind the mountains.

export const art: HolidayArt = {
  Sky: ({ wide }) => (wide ? <Rainbow x={62} w={46} top={4} /> : null),
  Near: ({ theme, wide }) => {
    if (wide) return theme === "orcas-island" ? null : <Stand art="h-shamrock" w={48} x={47} />;
    const orcas = theme === "orcas-island";
    return (
      <>
        <Rainbow x={60} w={66} top={orcas ? 40 : 34} clear />
        <Stand art="h-shamrock" w={38} x={orcas ? 63 : 52} y={orcas ? 79 : 82} />
      </>
    );
  },
  Air: ({ wide }) =>
    wide ? <Rainbow x={50} w={64} top={2} /> : <Rainbow x={50} w={104} top={20} />,
  over: {
    "r-low": {
      box: VALLEY,
      draw: () => (
        <>
          <Thing art="h-shamrock" x={500} y={582} w={170} box={VALLEY} />
          <Thing art="h-shamrock" x={742} y={584} w={136} box={VALLEY} flip />
          <Thing art="h-shamrock" x={1010} y={584} w={160} box={VALLEY} />
        </>
      ),
    },
    "o-point": {
      wide: true,
      box: POINT,
      draw: () => <Thing art="h-shamrock" x={838} y={354} w={72} box={POINT} />,
    },
    "b-low": {
      box: COVE,
      draw: () => (
        <>
          <Thing art="h-shamrock" x={700} y={512} w={150} box={COVE} />
          <Thing art="h-shamrock" x={1190} y={510} w={170} box={COVE} flip />
        </>
      ),
    },
  },
  bubble: {
    d: "M5 5C3.2 5.4 1.2 5 1 3.6.9 2.6 2 2 2.9 2.4 2.7 1.3 3.6.5 5 .5s2.3.8 2.1 1.9C8 2 9.1 2.6 9 3.6 8.8 5 6.8 5.4 5 5zm-.3.2c0 1.7-.4 3-1.2 4.2h.9c.6-1.2.9-2.6.9-4.2z",
    colors: ["#a3d68f", "#7fc27a", "#c4e3a6"],
  },
  prints: ["h-shamrock"],
};
