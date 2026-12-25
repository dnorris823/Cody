import type { CSSProperties, ReactNode } from "react";
import { random } from "../draw.ts";
import { Art } from "../Scene.tsx";
import { starPath } from "./Flag.tsx";
import type { Over } from "./holidays.ts";

// What several holidays share: a picture that stands in the scene, a glow, fireworks and a
// rainbow. The inks are the posters', a little brighter.

export const FIRS: Over["box"] = [1240, 407];
export const POINT: Over["box"] = [1240, 506];
export const FERRY: Over["box"] = [640, 147];
export const MADRONA: Over["box"] = [620, 488];
export const VALLEY: Over["box"] = [1700, 580];
export const KELP: Over["box"] = [1600, 707];
export const COVE: Over["box"] = [1700, 511];

/** A picture with its foot at x, y, and as wide as w, all in the pixels of the one it stands in. */
export function Thing({
  art,
  x,
  y,
  w,
  box,
  flip,
  children,
}: {
  art: string;
  x: number;
  y: number;
  w: number;
  box: Over["box"];
  flip?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className="pnw-thing"
      style={{
        left: `${((x - w / 2) / box[0]) * 100}%`,
        bottom: `${(1 - y / box[1]) * 100}%`,
        width: `${(w / box[0]) * 100}%`,
        ...(flip && { transform: "scaleX(-1)" }),
      }}
    >
      <Art name={art} />
      {children}
    </div>
  );
}

/**
 * A picture that stands in the header, for `Near`, so a phone's first page has the holiday too.
 * It starts at `x`, to the right of the words. `w`, and `y` for its foot, are in hundredths of
 * the header's height. The page covers everything lower than 79 on a phone's Today.
 */
export const Stand = ({
  art,
  x,
  y = 82,
  w,
  children,
}: {
  art: string;
  x: number;
  y?: number;
  w: number;
  children?: ReactNode;
}) => (
  <div className="pnw-layer">
    <div className="pnw-stand" style={{ left: `${x}cqw` }}>
      <Thing art={art} x={w / 2} y={y} w={w} box={[100, 100]}>
        {children}
      </Thing>
    </div>
  </div>
);

/** Warm light around a flame, after dark. `x` and `y` are in hundredths of what it is in. */
export const Glow = ({
  x,
  y,
  w,
  behind,
}: {
  x: number;
  y: number;
  w: number;
  /** Behind the picture, where it would wash the picture out. */
  behind?: boolean;
}) => (
  <i
    className={behind ? "pnw-glow behind" : "pnw-glow"}
    style={{ left: `${x}%`, top: `${y}%`, width: `${w}%` }}
  />
);

/**
 * What gives light, for inside the `Thing` with the same `art`. It keeps its own colors after
 * dark, with its light behind it. `x` and `y` are the middle of the light, in hundredths.
 */
export const Lit = ({ art, x, y, w }: { art: string; x: number; y: number; w: number }) => (
  <>
    <Art name={art} plain className="lit" />
    <Glow x={x} y={y} w={w} behind />
  </>
);

/** Smoke from a chimney at x, y, in the picture's own pixels. */
export const Smoke = ({
  x,
  y,
  high,
  box: [width, height],
}: {
  x: number;
  y: number;
  high: number;
  box: Over["box"];
}) => (
  <svg className="pnw-smoke" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
    <g transform={`translate(${x} ${y}) scale(${high / 100})`}>
      <path d="M0 0C-5-12 7-20 3-34-1-48 13-54 9-72" strokeWidth={4} />
      <path d="M3-34C-1-48 15-56 13-74 12-86 22-90 27-100" strokeWidth={9} opacity={0.55} />
      <path d="M9-62C6-76 26-80 30-96 33-106 44-108 50-112" strokeWidth={15} opacity={0.3} />
    </g>
  </svg>
);

interface BurstProps {
  /** Its middle, in hundredths of the sky it is in. */
  x: number;
  y: number;
  /** How wide it opens, in hundredths of that sky's height. */
  size: number;
  colors: readonly [outside: string, inside: string];
  /** When it opens, from 0 to 1 of the whole show. */
  at: number;
  seed: number;
}
/** One firework: two rings of sparks that open slowly, hang and fade. */
function Burst({ x, y, size, colors, at, seed }: BurstProps) {
  const r = random(seed);
  const ring = (n: number, from: number, to: number) =>
    Array.from({ length: n }, (_, k) => {
      const a = ((k + r() * 0.5) / n) * Math.PI * 2;
      const end = to * (0.86 + r() * 0.2);
      // Each spark has begun to fall, so its path bends down.
      const p = (d: number, drop: number) =>
        `${(Math.cos(a) * d).toFixed(1)} ${(Math.sin(a) * d + drop).toFixed(1)}`;
      const line = `M${p(end * from, 0)}Q${p(end * 0.7, 0.6)} ${p(end, 4)}`;
      return { line, dot: `M${p(end + 3, 5.4)}h0` };
    });
  const outside = ring(18, 0.42, 42);
  const inside = ring(11, 0.3, 23);
  const draw = (sparks: typeof outside, color: string, width: number) => (
    <g style={{ "--spark": color } as CSSProperties}>
      <path d={sparks.map((s) => s.line).join("")} strokeWidth={width} />
      <path d={sparks.map((s) => s.dot).join("")} strokeWidth={width * 2.3} />
    </g>
  );
  const style: CSSProperties = {
    left: `${x}%`,
    top: `${y}%`,
    width: `${size}cqh`,
    animationDelay: `${-SHOW_S * (1 - at)}s`,
  };
  return (
    <div className="pnw-burst" style={style}>
      <svg viewBox="-50 -50 100 100" aria-hidden="true">
        {draw(outside, colors[0], 0.9)}
        {draw(inside, colors[1], 0.8)}
      </svg>
    </div>
  );
}
/** One round of the show. Keep it the same as pnw-bloom in pnw.css. */
const SHOW_S = 17;
export const Fireworks = ({ bursts }: { bursts: readonly BurstProps[] }) => (
  <div className="pnw-layer pnw-fireworks">
    {bursts.map((burst) => (
      <Burst key={burst.seed} {...burst} />
    ))}
  </div>
);

/** On a phone, the first firework in `Near`. It opens as soon as the page does. */
export const FIRST = {
  rainier: { x: 66, y: 30, size: 52 },
  "orcas-island": { x: 61, y: 27, size: 40 },
  bainbridge: { x: 64, y: 28, size: 46 },
};

const BOW = ["#c8503c", "#dc8a4a", "#e9c46f", "#7fa56d", "#5b8fa6", "#7a6a9c"];
/** A rainbow in the posters' own inks. `x` is its middle and `w` its width, in hundredths. */
export const Rainbow = ({
  x,
  w,
  top,
  clear,
}: {
  x: number;
  w: number;
  top: number;
  clear?: boolean;
}) => (
  <svg
    className={clear ? "pnw-rainbow clear" : "pnw-rainbow"}
    viewBox="0 0 200 100"
    style={{ left: `${x - w / 2}%`, width: `${w}%`, top: `${top}%` }}
    aria-hidden="true"
  >
    {BOW.map((color, n) => (
      <circle key={color} cx={100} cy={100} r={96 - n * 3.6} stroke={color} />
    ))}
  </svg>
);

/** A branch that reaches in from the upper right corner of the header. `w` is in hundredths of its height. */
export const Corner = ({ art, w, t }: { art: string; w: number; t: number }) => (
  <div className="pnw-layer leafy">
    <Art name={art} style={{ right: "-1cqw", top: `${t}cqh`, width: `${w}cqh` }} />
  </div>
);

const FLAGS = ["#c3452f", "#f6ecd2", "#3f6590"];
/** Small flags on a string, red, white and blue. `at` is the string: x, y, x, y. */
export function Pennants({
  at,
  posts,
  size,
  box: [width, height],
}: {
  at: readonly number[];
  /** Poles to hold the string: x, the top and the foot of each. */
  posts?: readonly number[];
  size: number;
  box: Over["box"];
}) {
  const points = Array.from(
    { length: at.length / 2 },
    (_, n) => [at[n * 2], at[n * 2 + 1]] as const,
  );
  const poles = Array.from({ length: (posts?.length ?? 0) / 3 }, (_, n) =>
    posts?.slice(n * 3, n * 3 + 3),
  );
  return (
    <svg className="pnw-pennants" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path
        d={poles.map((p) => `M${p?.[0]} ${p?.[1]}V${p?.[2]}`).join("")}
        stroke="#7a5638"
        strokeWidth={size * 0.4}
      />
      {FLAGS.map((color, c) => (
        <path
          key={color}
          fill={color}
          d={points
            .filter((_, n) => n % FLAGS.length === c)
            .map(([x, y]) => `M${(x ?? 0) - size / 2} ${y}h${size}l${-size / 2} ${size * 1.25}z`)
            .join("")}
        />
      ))}
    </svg>
  );
}

const RAYS = 28;
/** A sun with a star that bursts out of it. `size` is in hundredths of the sky's height. */
export const Sunburst = ({ x, y, size }: { x: number; y: number; size: number }) => (
  <svg
    className="pnw-sunburst"
    viewBox="-50 -50 100 100"
    style={{ left: `${x}%`, top: `${y}%`, width: `${size}cqh` }}
    aria-hidden="true"
  >
    {Array.from({ length: RAYS }, (_, n) => {
      const a = (n / RAYS) * Math.PI * 2;
      const w = Math.PI / RAYS / 1.7;
      const far = n % 2 ? 49 : 41;
      const p = (d: number, t: number) =>
        `${(Math.cos(t) * d).toFixed(2)} ${(Math.sin(t) * d).toFixed(2)}`;
      return (
        <path
          // biome-ignore lint/suspicious/noArrayIndexKey: the rays never reorder
          key={n}
          d={`M${p(24, a - w)}L${p(far, a - w * 1.5)}L${p(far, a + w * 1.5)}L${p(24, a + w)}Z`}
          fill={["#cf4a33", "#f6ecd2", "#3f6590", "#f6ecd2"][n % 4]}
          opacity={0.72}
        />
      );
    })}
    <circle r={22} fill="#f2b64c" />
    <path
      d={Array.from({ length: 24 }, (_, k) => {
        const a = (k * Math.PI) / 12 - Math.PI / 2;
        const d = k % 2 ? 11.5 : 17.5;
        return `${k ? "L" : "M"}${(Math.cos(a) * d).toFixed(2)} ${(Math.sin(a) * d).toFixed(2)}`;
      }).join("")}
      fill="#cf4a33"
    />
    <path d={starPath(0, 0, 11)} fill="#fbf4e2" />
  </svg>
);
