import type { CSSProperties, ReactNode } from "react";
import { random } from "../draw.ts";
import { Art } from "../Scene.tsx";
import type { Over } from "./holidays.ts";

// What several holidays share: a picture that stands in the scene, a glow, fireworks and a
// rainbow. The inks are the posters', a little brighter.

export const FIRS: Over["box"] = [1240, 407];
export const POINT: Over["box"] = [1240, 506];
export const FERRY: Over["box"] = [640, 147];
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

/** Warm light around a flame, after dark. `x` and `y` are in hundredths of what it is in. */
export const Glow = ({ x, y, w }: { x: number; y: number; w: number }) => (
  <i className="pnw-glow" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%` }} />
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

const BOW = ["#c8503c", "#dc8a4a", "#e9c46f", "#7fa56d", "#5b8fa6", "#7a6a9c"];
/** A rainbow in the posters' own inks. `x` is its middle and `w` its width, in hundredths. */
export const Rainbow = ({ x, w, top }: { x: number; w: number; top: number }) => (
  <svg
    className="pnw-rainbow"
    viewBox="0 0 200 100"
    style={{ left: `${x - w / 2}%`, width: `${w}%`, top: `${top}%` }}
    aria-hidden="true"
  >
    {BOW.map((color, n) => (
      <circle key={color} cx={100} cy={100} r={96 - n * 3.6} stroke={color} />
    ))}
  </svg>
);
