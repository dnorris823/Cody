import { Layer } from "../Scene.tsx";
import { Mist } from "../Weather.tsx";
import type { HolidayArt, Over } from "./holidays.ts";
import { COVE, KELP, Lit, POINT, Stand, Thing, VALLEY } from "./things.tsx";

// Jack-o'-lanterns that smile, small round bats, low fog and a crooked moon. Nothing scary.

const Lanterns = (props: { x: number; y: number; w: number; box: Over["box"]; flip?: boolean }) => (
  <Thing art="h-lanterns" {...props}>
    <Lit art="h-lanterns" x={50} y={60} w={130} />
  </Thing>
);

export const art: HolidayArt = {
  moon: "crooked",
  Sky: ({ wide }) =>
    wide ? (
      <>
        <Layer art="h-bat" w={30} l={43} t={16} move="drift b" />
        <Layer art="h-bat" w={20} l={56} t={34} move="drift a" />
        <Layer art="h-bat" w={24} l={84} t={14} move="drift c" />
      </>
    ) : (
      <>
        <Layer art="h-bat" w={24} l={58} t={8} move="drift b" />
        <Layer art="h-bat" w={17} l={74} t={26} move="drift a" />
      </>
    ),
  Front: ({ wide }) => <Mist wide={wide} thin={0.55} />,
  Near: ({ theme, wide }) =>
    wide && theme === "orcas-island" ? null : (
      <Stand
        art="h-lanterns"
        {...(wide
          ? { w: 74, x: 46 }
          : theme === "orcas-island"
            ? { w: 56, x: 57, y: 80 }
            : { w: 60, x: 49 })}
      >
        <Lit art="h-lanterns" x={50} y={60} w={130} />
      </Stand>
    ),
  bubble: {
    d: "M5 2.6C7.6 2 9.4 3.6 9.3 5.8 9.2 8 7.4 9.4 5 9.3 2.6 9.4.8 8 .7 5.8.6 3.6 2.4 2 5 2.6zM4.5 2.3V.6h1v1.7z",
    colors: ["#e8893f", "#f0a65a", "#d96f34"],
  },
  over: {
    "r-low": {
      box: VALLEY,
      draw: () => (
        <>
          <Thing art="h-bat" x={690} y={92} w={116} box={VALLEY} />
          <Thing art="h-bat" x={1010} y={136} w={84} box={VALLEY} />
          <Thing art="h-bat" x={850} y={42} w={66} box={VALLEY} />
          <div className="pnw-fogbank">
            <Thing art="w-mist" x={850} y={490} w={1700} box={VALLEY} />
          </div>
          <Lanterns x={620} y={582} w={250} box={VALLEY} />
          <Lanterns x={1060} y={582} w={190} box={VALLEY} flip />
        </>
      ),
    },
    "o-point": {
      wide: true,
      box: POINT,
      draw: () => <Lanterns x={824} y={362} w={112} box={POINT} />,
    },
    "o-low": {
      box: KELP,
      draw: () => (
        <>
          <Lanterns x={650} y={678} w={230} box={KELP} />
          <Lanterns x={940} y={690} w={170} box={KELP} flip />
        </>
      ),
    },
    "b-low": {
      box: COVE,
      draw: () => (
        <>
          <Thing art="h-bat" x={560} y={78} w={110} box={COVE} />
          <Thing art="h-bat" x={790} y={118} w={76} box={COVE} />
          <Thing art="h-bat" x={1180} y={70} w={92} box={COVE} />
          <div className="pnw-fogbank">
            <Thing art="w-mist" x={850} y={350} w={1700} box={COVE} />
          </div>
          <Lanterns x={262} y={326} w={116} box={COVE} />
          <Lanterns x={740} y={508} w={210} box={COVE} />
          <Lanterns x={1230} y={508} w={180} box={COVE} flip />
        </>
      ),
    },
  },
  prints: ["h-bat", "h-lanterns"],
};
