import type { HolidayArt } from "./holidays.ts";
import { COVE, KELP, POINT, Stand, Thing, VALLEY } from "./things.tsx";

// Mothers with their young: a doe and a fawn, an orca and a calf, two seals. And flowers.

const InHeader: HolidayArt["Front"] = ({ theme, wide }) => {
  if (theme === "orcas-island") return null;
  return theme === "rainier" ? (
    <Stand art="h-fawn" w={wide ? 60 : 44} x={wide ? 38 : 51} />
  ) : (
    <Stand art="h-bouquet" w={wide ? 48 : 36} x={wide ? 47 : 52} />
  );
};

export const art: HolidayArt = {
  Front: InHeader,
  over: {
    "r-low": {
      box: VALLEY,
      draw: () => (
        <>
          <Thing art="h-fawn" x={860} y={560} w={220} box={VALLEY} />
          <Thing art="h-bouquet" x={560} y={580} w={150} box={VALLEY} />
        </>
      ),
    },
    "o-point": {
      box: POINT,
      draw: () => <Thing art="h-bouquet" x={846} y={352} w={72} box={POINT} />,
    },
    "o-low": {
      box: KELP,
      draw: () => (
        <>
          <Thing art="o-leap" x={950} y={300} w={270} box={KELP} />
          <Thing art="o-leap" x={1090} y={392} w={128} box={KELP} />
        </>
      ),
    },
    "b-low": {
      box: COVE,
      draw: () => (
        <>
          <Thing art="h-bouquet" x={262} y={324} w={104} box={COVE} />
          <Thing art="op-seal" x={1180} y={496} w={170} box={COVE} flip />
          <Thing art="op-seal" x={1320} y={500} w={88} box={COVE} flip />
        </>
      ),
    },
  },
  prints: ["h-bouquet", "h-fawn"],
};
