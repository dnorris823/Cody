import { type CSSProperties, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { useWide } from "../look.ts";
import { HolidayContext } from "./holidays/holidays.ts";
import type { PnwTheme } from "./light.ts";
import { Art, Dressed, Layer, type LayerProps, Strip } from "./Scene.tsx";

// Everything under the sky: the picture that goes on behind the whole page, down to a wide
// view at its foot. The page's own words are on a sheet of paper in front of it.

/** The land or water going down starts here, and comes again this often. */
const FIRST = 300;
const STEP = 460;
const MOST = 9;

/** How many times the middle repeats on a page this tall. */
const timesIn = (height: number) =>
  Math.min(MOST, Math.max(0, Math.ceil((height - FIRST - 420) / STEP)));

/** The height of the page, in steps, so the picture isn't drawn again for every row. */
function useTimes(ref: React.RefObject<HTMLElement | null>): number {
  const [times, setTimes] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setTimes(timesIn(el.clientHeight)));
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  return times;
}

const At = ({ n, side, className, children }: AtProps) => (
  <div className={`pnw-at ${side ?? ""} ${className ?? ""}`} style={{ top: FIRST + n * STEP }}>
    {children}
  </div>
);
interface AtProps {
  n: number;
  side?: "left" | "right";
  className?: string;
  children: ReactNode;
}

/** One piece of what is beside the page on its way down. */
const MIDDLES: Record<PnwTheme, (n: number) => ReactNode> = {
  // Ridge behind ridge, with mist between them.
  rainier: (n) => (
    <At n={n}>
      <Art name="r-ridge" className={n % 2 ? "flip" : ""} />
    </At>
  ),
  // Kelp on its way up to the light.
  "orcas-island": (n) => (
    <>
      <At n={n} side="left" className={n % 2 ? "sway b" : "sway"}>
        <Art name="o-kelp" className={n % 2 ? "flip" : ""} />
      </At>
      <At n={n} side="right" className={n % 2 ? "sway" : "sway b"}>
        <Art name="o-kelp" className={n % 2 ? "" : "flip"} />
      </At>
    </>
  ),
  // A bank of fog on the Sound.
  bainbridge: (n) => (
    <At n={n} className={n % 2 ? "bank b" : "bank"}>
      <Art name="w-mist" className={n % 2 ? "flip" : ""} />
    </At>
  ),
};

/** Behind the page, between the top and the foot. */
export function Middle({ theme }: { theme: PnwTheme }) {
  const ref = useRef<HTMLDivElement>(null);
  const times = useTimes(ref);
  return (
    <div ref={ref} className="pnw-middle">
      {Array.from({ length: times }, (_, n) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never reorder
        <div key={n}>{MIDDLES[theme](n)}</div>
      ))}
    </div>
  );
}

const layer = (props: LayerProps) => <Layer {...props} />;
const bubble = (n: number) => ({ "--n": n }) as CSSProperties;

/** The wide picture itself, and what the holiday puts on it. */
const View = ({ art }: { art: string }) => (
  <>
    <Art name={art} className="view" />
    <Dressed art={art} className="view" />
  </>
);

/** The hills across the Sound. Without them the water ends in a bare line. */
function FarShore() {
  const at = { art: "isles", b: 64 };
  return useWide() ? (
    <Strip {...at} n={2} step={50.5} span={51} l={-1} />
  ) : (
    <Layer {...at} least={104} l={-2} />
  );
}

/** How high each one of a holiday's is, for a person who asked for less motion. */
const UP = [16, 52, 30, 64, 22, 44, 34, 58];
/** Bubbles, or what a holiday sends up instead. */
function Bubbles() {
  const festive = useContext(HolidayContext)?.bubble;
  return (
    <div className={`pnw-layer pnw-bubbles ${festive ? "festive" : ""}`}>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
        <i key={n} style={{ ...bubble(n), ...(festive && { "--up": `${UP[n]}%` }) }}>
          {festive && (
            <svg viewBox="0 0 10 10" aria-hidden="true">
              <path d={festive.d} fill={festive.colors[n % festive.colors.length]} />
            </svg>
          )}
        </i>
      ))}
    </div>
  );
}

/** What the holiday puts in the open air over the view at the foot. */
export function OpenAir(props: { theme: PnwTheme; wide: boolean }) {
  const Festive = useContext(HolidayContext)?.Air;
  if (!Festive || props.theme === "orcas-island") return null;
  return (
    <div className="pnw-air">
      <Festive {...props} />
    </div>
  );
}

/** The view at the foot, and what lives there. It is as wide as the page. */
export const LOWS: Record<PnwTheme, ReactNode> = {
  rainier: (
    <>
      <div className="pnw-layer pnw-hawk">
        <b>
          <Art name="gull" />
        </b>
      </div>
      <View art="r-low" />
      <div className="pnw-layer pnw-fog drift b" />
      <div className="pnw-layer pnw-fireflies">
        {[0, 1, 2, 3, 4, 5, 6].map((n) => (
          <i key={n} style={bubble(n)} />
        ))}
      </div>
    </>
  ),
  "orcas-island": (
    <>
      <div className="pnw-layer pnw-rays">
        <i />
      </div>
      <View art="o-low" />
      {layer({ art: "o-salmon", w: 15, l: 30, t: 34, move: "swim s1" })}
      {layer({ art: "o-salmon", w: 12, l: 42, t: 46, move: "swim s2" })}
      {layer({ art: "o-salmon", w: 10, l: 25, t: 52, move: "swim s3" })}
      <Bubbles />
    </>
  ),
  bainbridge: (
    <>
      <FarShore />
      <View art="b-low" />
      <div className="pnw-layer pnw-window" />
      {layer({ art: "b-glint", w: 190, l: 24, t: 44, move: "shimmer a", melt: [8, 92] })}
      {layer({
        art: "b-glint",
        w: 160,
        l: 46,
        t: 52,
        move: "shimmer b",
        flip: true,
        melt: [8, 92],
      })}
      <div className="pnw-layer pnw-hawk">
        <b>
          <Art name="gull" />
        </b>
      </div>
    </>
  ),
};
