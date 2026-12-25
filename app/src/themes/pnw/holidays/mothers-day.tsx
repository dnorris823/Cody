import type { HolidayArt } from "./holidays.ts";
import { COVE, KELP, POINT, Stand, Thing, VALLEY } from "./things.tsx";

// Mothers with their young: a doe and a fawn, an orca and a calf, two seals. And flowers.

const InHeader: HolidayArt["Near"] = ({ theme, wide }) => {
  if (theme === "rainier") return <Stand art="h-fawn" w={wide ? 60 : 48} x={wide ? 38 : 50} />;
  if (theme === "bainbridge")
    return <Stand art="h-bouquet" w={wide ? 48 : 40} x={wide ? 47 : 51} />;
  return wide ? null : <Stand art="h-bouquet" w={40} x={62} y={80} />;
};

export const art: HolidayArt = {
  Near: InHeader,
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
      wide: true,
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
