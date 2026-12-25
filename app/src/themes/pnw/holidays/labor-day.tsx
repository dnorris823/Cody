import { Art } from "../Scene.tsx";
import type { HolidayArt, Over } from "./holidays.ts";
import { COVE, Glow, KELP, POINT, Stand, Thing, VALLEY } from "./things.tsx";

// The last days of summer: a campfire and a picnic. Under water, two seals take the day off.

/** The fire keeps its own colors after dark, with its light on the ground behind it. */
const Fire = () => (
  <>
    <Art name="h-campfire" plain className="lit" />
    <Glow x={46} y={52} w={210} behind />
  </>
);
const Campfire = (props: { x: number; y: number; w: number; box: Over["box"] }) => (
  <Thing art="h-campfire" {...props}>
    <Fire />
  </Thing>
);

export const art: HolidayArt = {
  Front: ({ theme, wide }) =>
    theme === "orcas-island" ? null : (
      <Stand art="h-campfire" w={wide ? 58 : 44} x={wide ? 47 : 51}>
        <Fire />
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
