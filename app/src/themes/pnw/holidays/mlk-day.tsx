import type { HolidayArt, Over } from "./holidays.ts";
import { COVE, Glow, POINT, Stand, Thing, VALLEY } from "./things.tsx";

// A quiet day: candles at first light. Nothing here moves.

const Candles = (props: { x: number; y: number; w: number; box: Over["box"] }) => (
  <Thing art="h-candles" {...props}>
    <Glow x={50} y={9} w={150} />
  </Thing>
);

export const art: HolidayArt = {
  Sky: () => <div className="pnw-layer pnw-dawn" />,
  Front: ({ theme, wide }) =>
    theme === "orcas-island" ? null : (
      <Stand art="h-candles" w={wide ? 38 : 28} x={wide ? 47 : 52}>
        <Glow x={50} y={9} w={150} />
      </Stand>
    ),
  over: {
    "r-low": { box: VALLEY, draw: () => <Candles x={680} y={562} w={104} box={VALLEY} /> },
    "o-point": { box: POINT, draw: () => <Candles x={838} y={350} w={44} box={POINT} /> },
    "b-low": { box: COVE, draw: () => <Candles x={262} y={320} w={78} box={COVE} /> },
  },
  prints: ["h-candles"],
};
