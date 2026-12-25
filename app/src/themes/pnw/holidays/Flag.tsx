import { useSceneTime } from "../../hour.ts";
import type { PnwTheme } from "../light.ts";
import type { Over } from "./holidays.ts";

// The flag of the United States, by the numbers in Executive Order 10834. Its height is 1.
const FLY = 1.9;
const STRIPES = 13;
const UNION = { high: 7 / STRIPES, wide: 0.76 };
/** Nine rows of stars, six and five in turn. */
const STARS = Array.from({ length: 9 }, (_, row) =>
  Array.from({ length: row % 2 ? 5 : 6 }, (_, n) => ({
    x: (UNION.wide / 12) * (row % 2 ? 2 * n + 2 : 2 * n + 1),
    y: (UNION.high / 10) * (row + 1),
  })),
).flat();
const STAR_R = 0.0616 / 2;

/** A star with five points, one of them up. */
export function starPath(x: number, y: number, r: number): string {
  const at = Array.from({ length: 10 }, (_, k) => {
    const a = (k * Math.PI) / 5 - Math.PI / 2;
    const d = k % 2 ? r * 0.382 : r;
    return `${(x + Math.cos(a) * d).toFixed(4)} ${(y + Math.sin(a) * d).toFixed(4)}`;
  });
  return `M${at.join("L")}Z`;
}

const RED = "#b5362f";
const WHITE = "#f7efdc";
const BLUE = "#2c4468";

/** The flag alone, with its upper left corner at 0, 0 and one unit high. */
export const FlagShape = () => (
  <>
    <rect width={FLY} height={1} fill={WHITE} />
    {Array.from({ length: 7 }, (_, n) => (
      <rect
        // biome-ignore lint/suspicious/noArrayIndexKey: the stripes never reorder
        key={n}
        y={(n * 2) / STRIPES}
        width={FLY}
        height={1 / STRIPES}
        fill={RED}
      />
    ))}
    <rect width={UNION.wide} height={UNION.high} fill={BLUE} />
    <path d={STARS.map(({ x, y }) => starPath(x, y, STAR_R)).join("")} fill={WHITE} />
  </>
);

/**
 * A flag on a pole. The pole's foot is at x, y in the picture's own pixels, and `high` is how
 * tall it is. `half` puts the middle of the flag halfway up the pole.
 */
export function FlagPole({
  x,
  y,
  high,
  box: [width, height],
  half,
  size = high * 0.24,
}: {
  x: number;
  y: number;
  high: number;
  /** How high the flag itself is. */
  size?: number;
  box: Over["box"];
  half?: boolean;
}) {
  const top = half ? y - high / 2 - size / 2 : y - high + high * 0.03;
  const thick = high * 0.018;
  const pole = `M${x} ${y}V${y - high}`;
  return (
    <svg className="pnw-flag" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={pole} stroke="#3c3a32" strokeOpacity={0.45} strokeWidth={thick * 1.9} />
      <path d={pole} stroke="#d9d2c0" strokeWidth={thick} />
      <circle cx={x} cy={y - high - thick} r={thick * 1.3} fill="#c9a24b" />
      <g transform={`translate(${x + thick / 2} ${top}) scale(${size})`}>
        <FlagShape />
      </g>
    </svg>
  );
}

/** Where the flag stands in the header. Its foot, `y`, and its height are in hundredths of it. */
const PLACES = {
  rainier: { wide: { x: 42, y: 82, high: 62 }, phone: { x: 53, y: 82, high: 51 } },
  bainbridge: { wide: { x: 47, y: 82, high: 62 }, phone: { x: 51, y: 82, high: 51 } },
  // On a wide screen it stands on the point, by the lighthouse.
  "orcas-island": { wide: null, phone: { x: 65, y: 75, high: 50 } },
};
/** A flag that stands in the header, for `Near`. Nothing may lie over a flag and fade it. */
export function HeaderFlag({
  theme,
  wide,
  half = false,
}: {
  theme: PnwTheme;
  wide: boolean;
  half?: boolean;
}) {
  const place = PLACES[theme][wide ? "wide" : "phone"];
  if (!place) return null;
  return (
    <div className="pnw-layer">
      <div className="pnw-stand" style={{ left: `${place.x}cqw` }}>
        <FlagPole x={3} y={place.y} high={place.high} box={[100, 100]} half={half} />
      </div>
    </div>
  );
}

const NOON = 12 * 60;
/** On Memorial Day the flag is at half-staff until noon, and at the top for the rest of the day. */
export const inMourning = (minutes: number): boolean => minutes < NOON;
export const useMourning = (): boolean => inMourning(useSceneTime().minutes);
