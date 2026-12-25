import type { HolidayArt, Over } from "./holidays.ts";
import { COVE, KELP, Lit, POINT, Stand, Thing, VALLEY } from "./things.tsx";

// The last days of summer: a campfire and a picnic. Under water, two seals take the day off.

const Campfire = (props: { x: number; y: number; w: number; box: Over["box"] }) => (
  <Thing art="h-campfire" {...props}>
    <Lit art="h-campfire" x={46} y={52} w={210} />
  </Thing>
);

export const art: HolidayArt = {
  Near: ({ theme, wide }) =>
    wide && theme === "orcas-island" ? null : (
      <Stand
        art="h-campfire"
        {...(wide
          ? { w: 58, x: 47 }
          : theme === "orcas-island"
            ? { w: 46, x: 62, y: 79 }
            : { w: 46, x: 51 })}
      >
        <Lit art="h-campfire" x={46} y={52} w={210} />
      </Stand>
    ),
  over: {
    "r-low": {
      box: VALLEY,
      draw: () => (
        <>
          <Campfire x={720} y={572} w={210} box={VALLEY} />
          <Thing art="h-picnic" x={1030} y={580} w={240} box={VALLEY} />
        </>
      ),
    },
    "o-point": {
      wide: true,
      box: POINT,
      draw: () => <Campfire x={826} y={360} w={88} box={POINT} />,
    },
    "o-low": {
      box: KELP,
      draw: () => (
        <>
          <Thing art="op-seal" x={640} y={676} w={210} box={KELP} />
          <Thing art="op-seal" x={900} y={692} w={170} box={KELP} flip />
        </>
      ),
    },
    "b-low": {
      box: COVE,
      draw: () => (
        <>
          <Campfire x={740} y={508} w={180} box={COVE} />
          <Thing art="h-picnic" x={1230} y={506} w={230} box={COVE} />
        </>
      ),
    },
  },
  prints: ["h-picnic", "h-campfire"],
};
