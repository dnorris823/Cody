// The weather in the scenes, in the same print. Behind the land: the clouds, and lightning
// far away. In front of it: mist, rain, snow, and leaves in the wind. air.ts changes the
// inks. Each thing here is one box that moves, like everything in Scene.tsx.

import type { CSSProperties } from "react";
import type { SkyNow } from "../../../shared/weather.ts";
import { isWindy } from "../../../shared/weather.ts";
import { broken, random } from "./draw.ts";
import { Art } from "./Scene.tsx";

interface CloudProps {
  art: "w-low" | "w-roll" | "w-heap" | "w-mist";
  /** Hundredths of the scene's height. */
  w: number;
  t: number;
  /** From the left, in hundredths of the width. */
  l: number;
  see?: number;
  move?: string;
  flip?: boolean;
  /** Mist over the land. It keeps the paper's own color. */
  className?: string;
}
function Cloud({ art, w, t, l, see = 1, move = "drift a", flip, className = "" }: CloudProps) {
  const style: CSSProperties = {
    width: `${w}cqh`,
    left: `calc(${l}cqw - ${w / 2}cqh)`,
    top: `${t}cqh`,
    opacity: see,
    ...(flip && { transform: "scaleX(-1)" }),
  };
  return (
    <div className={`pnw-layer ${move} ${className}`}>
      <Art name={art} style={style} />
    </div>
  );
}

/** Two bolts, broken the way a crack runs, each with its branches. */
const BOLTS = [3, 11].map((seed) => {
  const line = broken(
    [
      [50, -2],
      [44, 34],
      [56, 58],
      [46, 101],
    ],
    seed,
    0.42,
    4,
  );
  const r = random(seed + 40);
  const width = (y: number) => 0.35 + 1.15 * Math.max(0, 1 - y / 105);
  const side = (s: number) =>
    line.map(([x, y]) => `${(x + s * width(y)).toFixed(1)} ${y.toFixed(1)}`);
  let d = `M${side(-1).join("L")}L${side(1).reverse().join("L")}Z`;
  for (let k = 1; k <= 4; k++) {
    const [x, y] = line[Math.floor((line.length * (k + r() * 0.6)) / 6)] ?? [50, 40];
    const way = k % 2 ? 1 : -1;
    const twig = broken(
      [
        [x, y],
        [x + way * (9 + r() * 12), y + 14 + r() * 14],
      ],
      seed * 7 + k,
      0.5,
      3,
    );
    d += `M${twig.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join("L")}L${x} ${y + 1}Z`;
  }
  return d;
});
function Lightning({ wide }: { wide: boolean }) {
  return BOLTS.map((d, n) => (
    <div key={d} className={`pnw-layer pnw-bolt b${n}`}>
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        style={{ left: `${(wide ? [58, 88] : [40, 84])[n]}cqw` }}
      >
        <path d={d} />
      </svg>
    </div>
  ));
}

/** The clouds, between the sun and the land. */
export function Clouds({ now, wide }: { now: SkyNow | null; wide: boolean }) {
  if (!now) return null;
  const { kind } = now;
  // On a wide screen the clouds go on to the right, and the date keeps a quiet sky.
  const more = wide ? [30, 52, 74, 96] : [30, 78];
  if (kind === "clear") return null;
  if (kind === "partly") {
    return (
      <>
        <Cloud art="w-heap" w={wide ? 86 : 92} l={wide ? 46 : 88} t={2} />
        {wide && <Cloud art="w-heap" w={64} l={82} t={18} move="drift b" flip />}
      </>
    );
  }
  if (kind === "thunder") {
    return (
      <>
        <Lightning wide={wide} />
        {more.map((l, n) => (
          <Cloud
            key={l}
            art="w-roll"
            w={250}
            l={l}
            t={-16 - (n % 2) * 8}
            flip={n % 2 === 1}
            move={n % 2 ? "drift b" : "drift a"}
          />
        ))}
      </>
    );
  }
  const see = kind === "fog" ? 0.45 : kind === "cloudy" ? 0.9 : 1;
  return more.map((l, n) => (
    <Cloud
      key={l}
      art="w-low"
      w={270}
      l={l}
      t={-20 + (n % 2) * 16}
      see={see}
      flip={n % 2 === 1}
      move={n % 2 ? "drift b" : "drift a"}
    />
  ));
}

const Rain = ({ strength }: { strength: number }) => (
  <div className="pnw-layer pnw-rain" style={{ "--much": 0.35 + 0.65 * strength } as CSSProperties}>
    <i />
    {strength > 0.5 && <i className="near" />}
  </div>
);
const Snow = ({ strength }: { strength: number }) => (
  <div className="pnw-layer pnw-snow">
    <b className="s1">
      <i />
    </b>
    <b className="s2">
      <i />
    </b>
    {strength > 0.5 && (
      <b className="s3">
        <i />
      </b>
    )}
  </div>
);
const Leaves = () => (
  <div className="pnw-layer pnw-leaves">
    {["l1", "l2", "l3"].map((n) => (
      <b key={n} className={n}>
        <i>
          <Art name="w-leaf" />
        </i>
      </b>
    ))}
  </div>
);

/** Fog on the land. */
export const Fog = ({ now, wide }: { now: SkyNow | null; wide: boolean }) =>
  now?.kind === "fog" ? <Mist wide={wide} /> : null;

/** Low fog, whatever the weather is. `thin` lets more of the picture through. */
export function Mist({ wide, thin = 1 }: { wide: boolean; thin?: number }) {
  return (
    <>
      <Cloud art="w-mist" w={250} l={wide ? 40 : 30} t={38} see={0.8 * thin} />
      <Cloud art="w-mist" w={210} l={wide ? 78 : 96} t={56} see={0.7 * thin} move="drift b" flip />
      {wide && <Cloud art="w-mist" w={230} l={10} t={62} see={0.6 * thin} move="drift c" />}
    </>
  );
}

/** Whatever falls or blows, in front of the land. */
export function Falling({ now }: { now: SkyNow | null }) {
  if (!now) return null;
  const { kind, strength } = now;
  const wet = kind === "rain" || kind === "drizzle" || kind === "thunder";
  return (
    <>
      {wet && <Rain strength={strength} />}
      {kind === "snow" && <Snow strength={strength} />}
      {isWindy(now) && !wet && kind !== "snow" && <Leaves />}
    </>
  );
}
