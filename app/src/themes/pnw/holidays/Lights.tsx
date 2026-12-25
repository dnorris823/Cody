import type { Over } from "./holidays.ts";

/** Gold, brick, cream, green and blue: the inks of the posters, a little brighter. */
const COLORS = ["#f4c452", "#dd4a2f", "#fbf0cd", "#6fb07e", "#74a6cc"];
/** The bulbs breathe in groups, each in its own time. */
const GROUPS = 3;

/** One dot is a line of no length with a round end, so a whole group is one path. */
const dots = (at: ReadonlyArray<readonly [number, number]>) =>
  at.map(([x, y]) => `M${x} ${y}h0`).join("");

/**
 * Strings of small bulbs. `at` is x, y, x, y in the picture's own pixels. By day they are
 * paint. After dark each one has a glow.
 */
export function Lights({
  at,
  r,
  box: [width, height],
  colors = COLORS,
  still,
}: {
  at: readonly number[];
  r: number;
  box: Over["box"];
  colors?: readonly string[];
  /** For the small ones far away. They don't change, and cost the phone nothing. */
  still?: boolean;
}) {
  const bulbs = Array.from({ length: at.length / 2 }, (_, n) => ({
    at: [at[n * 2], at[n * 2 + 1]] as [number, number],
    color: n % colors.length,
    group: still ? 0 : n % GROUPS,
  }));
  return Array.from({ length: still ? 1 : GROUPS }, (_, group) => (
    <svg
      // biome-ignore lint/suspicious/noArrayIndexKey: the groups never reorder
      key={group}
      className={still ? "pnw-lights" : `pnw-lights g${group}`}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {colors.map((color, c) => {
        const d = dots(bulbs.filter((b) => b.color === c && b.group === group).map((b) => b.at));
        return (
          d && (
            <g key={color} stroke={color}>
              <path className="glow" d={d} strokeWidth={r * 6.4} />
              <path className="glow" d={d} strokeWidth={r * 3.6} />
              <path d={d} strokeWidth={r * 2} />
            </g>
          )
        );
      })}
    </svg>
  ));
}
