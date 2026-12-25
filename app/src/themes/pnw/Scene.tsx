import {
  type CSSProperties,
  createContext,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useRef,
} from "react";
import type { SkyNow } from "../../../shared/weather.ts";
import { HolidayContext } from "./holidays/holidays.ts";
import type { PnwTheme } from "./light.ts";
import { wipe } from "./print.ts";
import { Clouds, Falling, Fog } from "./Weather.tsx";

// The pictures of the three Pacific Northwest themes, as layers. PnwAmbient prints them,
// and pnw.css moves them.
//
// Each thing that moves is a box of its own with a canvas inside, and only the box's
// transform or opacity changes. Chrome moves a box without any work on the page.

export interface LayerProps {
  art: string;
  /** Width, in hundredths of the scene's height, so a picture keeps its size on any screen. */
  w?: number;
  /** Or a width in hundredths of the scene's width: at least this, or exactly this. */
  least?: number;
  span?: number;
  /** From the left or the right, in hundredths of the width. `dl` and `dr` add hundredths of the height. */
  l?: number;
  r?: number;
  dl?: number;
  dr?: number;
  /** From the top or the bottom, in hundredths of the height. */
  t?: number;
  b?: number;
  /** How it moves. See pnw.css. */
  move?: string;
  /** The part of the image to keep, from and to. */
  cut?: string;
  flip?: boolean;
  see?: number;
  /** Where it fades in at the left and out at the right, in percent. */
  melt?: [number, number];
  /** It sits on the page, so it doesn't follow the clock. */
  still?: boolean;
}

export function Layer({
  art,
  w = 100,
  least,
  span,
  move = "",
  cut,
  melt,
  still,
  ...at
}: LayerProps) {
  const fade =
    melt && `linear-gradient(90deg, transparent, #000 ${melt[0]}%, #000 ${melt[1]}%, transparent)`;
  const style: CSSProperties = {
    width: span ? `${span}cqw` : least ? `max(${least}cqw, ${w}cqh)` : `${w}cqh`,
    ...(at.r === undefined
      ? { left: `calc(${at.l ?? 0}cqw + ${at.dl ?? 0}cqh)` }
      : { right: `calc(${at.r}cqw + ${at.dr ?? 0}cqh)` }),
    ...(at.b === undefined ? { top: `${at.t ?? 0}cqh` } : { bottom: `${at.b}cqh` }),
    ...(at.flip && { transform: "scaleX(-1)" }),
    ...(at.see && { opacity: at.see }),
    ...(fade && { maskImage: fade, WebkitMaskImage: fade }),
  };
  return (
    <div className={`pnw-layer ${move}`}>
      <Art name={art} cut={cut} still={still} style={style} />
      <Dressed art={art} cut={cut} style={style} />
    </div>
  );
}

const WideContext = createContext(false);

/** What the holiday puts on a picture, in the same place and at the same size. */
export function Dressed({
  art,
  cut = "0,1",
  style,
  className = "",
}: {
  art: string;
  cut?: string | undefined;
  style?: CSSProperties;
  className?: string;
}) {
  const over = useContext(HolidayContext)?.over[art];
  const wide = useContext(WideContext);
  if (!over || (over.wide && !wide)) return null;
  const [from = 0, to = 1] = cut.split(",").map(Number);
  const [width, height] = over.box;
  const part = to - from;
  return (
    <Wiped
      className={`pnw-over ${className}`}
      style={{ ...style, aspectRatio: `${width * part} / ${height}` }}
    >
      <div style={{ left: `${(-from / part) * 100}%`, width: `${100 / part}%` }}>
        {over.draw([from, to])}
      </div>
    </Wiped>
  );
}

/** What the holiday puts in the sky, such as fireworks, or in front of everything. */
export function Festive({
  at = "Sky",
  ...props
}: {
  at?: "Sky" | "Front" | "Near";
  theme: PnwTheme;
  wide: boolean;
}) {
  const Part = useContext(HolidayContext)?.[at];
  if (!Part) return null;
  return (
    <Wiped className="pnw-festive">
      <Part {...props} />
    </Wiped>
  );
}

/** A box that gives its pictures' memory back when the holiday is over. */
function Wiped(props: { className: string; style?: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (el) wipe(el);
    };
  }, []);
  return <div ref={ref} {...props} />;
}

/** One printed image. It is empty until print.ts has given it its inks. */
export function Art({
  name,
  cut,
  still,
  plain,
  className,
  style,
}: {
  name: string;
  cut?: string;
  still?: boolean;
  plain?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <canvas
      data-art={name}
      data-cut={cut}
      data-still={still || undefined}
      data-plain={plain || undefined}
      width={8}
      height={1}
      className={className}
      style={style}
    />
  );
}

/** The sun or the moon. `at` holds it still, from the left and up from the bottom, 0 to 1. */
function Disc({ r, at }: { r: number; at?: [number, number] }) {
  const style = { "--r": r, ...(at && { "--pnw-dx": at[0], "--pnw-dy": at[1] }) };
  const moon = useContext(HolidayContext)?.moon ?? "";
  return (
    <div className={`pnw-layer pnw-disc ${moon}`} style={style as CSSProperties}>
      <i />
    </div>
  );
}

function Gull() {
  return (
    <div className="pnw-layer pnw-fly">
      <b>
        <Art name="gull" />
      </b>
    </div>
  );
}

/** Three orcas that each come up in their own time. */
function Pod({ b, size }: { b: number; size: number }) {
  const style = { "--b": `${b}cqh`, "--size": `${size}cqh` } as CSSProperties;
  return (
    <div className="pnw-layer pnw-pod" style={style}>
      <b>
        {["o1", "o2", "o3"].map((o) => (
          <i key={o} className={o}>
            <Art name="o-orca" />
          </i>
        ))}
      </b>
    </div>
  );
}

function Ferry({ b, size, rest }: { b: number; size: number; rest?: boolean }) {
  const style = { "--b": `${b}cqh`, "--size": `${size}cqh` } as CSSProperties;
  return (
    <div className={`pnw-layer pnw-ferry ${rest ? "rest" : ""}`} style={style}>
      <b>
        <Art name="b-ferry" />
        <Art name="b-lit" plain className="lit" />
        <Dressed art="b-ferry" />
      </b>
    </div>
  );
}

/** Copies side by side across a wide screen. Every other one is flipped, so they meet without a seam. */
export function Strip({ n, step, ...layer }: LayerProps & { n: number; step: number }) {
  return Array.from({ length: n }, (_, k) => (
    <Layer
      // biome-ignore lint/suspicious/noArrayIndexKey: the copies never reorder
      key={k}
      {...layer}
      l={(layer.l ?? 0) + k * step}
      flip={(k % 2 === 1) !== Boolean(layer.flip)}
    />
  ));
}

interface SceneProps {
  wide: boolean;
  weather: SkyNow | null;
}

function Rainier({ wide, weather }: SceneProps) {
  if (!wide) {
    return (
      <>
        <Disc r={0.33} />
        <Clouds now={weather} wide={wide} />
        <Festive wide={wide} theme="rainier" />
        <Layer art="r-cloud1" w={172} r={7} t={24} move="drift a" />
        <Layer art="r-mountain" w={345} l={3} t={-13} />
        <Layer art="r-cloud2" w={150} r={12} t={58} move="drift b" />
        <Layer art="r-firs" w={305} least={100} r={0} b={-2} />
      </>
    );
  }
  return (
    <>
      <Disc r={0.34} />
      <Clouds now={weather} wide={wide} />
      <Festive wide={wide} theme="rainier" />
      <Layer art="r-cloud1" w={190} l={38} t={26} move="drift a" />
      <Layer art="r-mountain" w={390} l={53} t={-14} melt={[13, 86]} />
      <Layer art="r-cloud2" w={160} l={71} t={56} move="drift b" />
      <Layer art="r-cloud1" w={150} l={30} t={58} move="drift c" flip />
      <Strip n={6} step={17.5} art="r-firs" span={17.6} b={3} cut="0,0.7" />
      <Layer art="r-firs" w={98} r={0} b={2} cut="0.71,1" melt={[16, 100]} />
      <Layer art="r-firs" w={62} l={33} b={10} cut="0.71,1" flip melt={[14, 84]} />
    </>
  );
}

/** Where the water starts, down from the top. */
const SEA = { orcas: 62, bainbridge: 68 };

function OrcasIsland({ wide, weather }: SceneProps) {
  const sea = SEA.orcas;
  const point = wide ? 262 : 230;
  const right = wide ? -0.6 : 0;
  // The lighthouse's lamp, on the picture of the point.
  const top = sea - point * 0.408 * 0.675;
  const lamp: CSSProperties = {
    right: `calc(${right}cqw + ${point * 0.214}cqh)`,
    top: `${top + point * 0.408 * 0.482}cqh`,
  };
  return (
    <>
      <Disc r={0.21} />
      <Clouds now={weather} wide={wide} />
      <Festive wide={wide} theme="orcas-island" />
      {wide ? (
        <>
          <Layer art="o-clouds" w={290} l={46} t={-4} move="drift a" />
          <Layer art="o-clouds" w={170} l={24} t={20} move="drift b" flip />
          <Strip n={3} step={35} art="isles" span={35.1} l={-1} b={90 - sea} flip />
          <Strip n={3} step={35} art="o-water" span={35.1} l={-1} t={sea} />
        </>
      ) : (
        <>
          <Layer art="o-clouds" w={250} l={44} move="drift a" />
          <Layer art="isles" w={330} least={108} l={-4} t={sea - 31} />
          <Layer art="o-water" w={420} least={114} l={-6} t={sea} />
        </>
      )}
      <Layer art="o-glint" w={wide ? 520 : 330} l={2} t={sea + 3} move="shimmer a" melt={[8, 92]} />
      {wide && (
        <Layer art="o-glint" w={520} l={50} t={sea + 4} move="shimmer b" flip melt={[8, 92]} />
      )}
      <Pod b={wide ? 14 : 20} size={34} />
      <Layer art="o-point" w={point} r={right} t={top} />
      <div className="pnw-layer pnw-lamp" style={lamp}>
        <i />
      </div>
      <Gull />
    </>
  );
}

function Bainbridge({ wide, weather }: SceneProps) {
  const sea = SEA.bainbridge;
  return (
    <>
      <Disc r={0.17} />
      <Clouds now={weather} wide={wide} />
      <Festive wide={wide} theme="bainbridge" />
      {wide ? (
        <>
          <Layer art="b-streaks" w={560} r={-4} move="drift a" />
          <Layer art="b-clouds" w={330} l={42} t={6} move="drift b" />
          <Layer art="b-clouds" w={210} l={24} t={32} move="drift c" flip />
          <Strip n={3} step={35} art="isles" span={35.1} l={-1} b={90 - sea} flip />
          <Layer art="b-olympics" w={264} r={13} t={sea - 80} />
          <Strip n={3} step={35} art="b-water" span={35.1} l={-1} t={sea} />
        </>
      ) : (
        <>
          <Layer art="b-streaks" w={300} r={-24} move="drift a" />
          <Layer art="b-clouds" w={240} l={46} t={20} move="drift b" />
          <Layer art="isles" w={305} least={100} t={sea - 28} />
          <Layer art="b-olympics" w={214} r={2} t={sea - 65} />
          <Layer art="b-water" w={420} least={114} l={-6} t={sea} />
        </>
      )}
      <Layer art="b-glint" w={wide ? 520 : 330} l={4} t={sea + 3} move="shimmer a" melt={[8, 92]} />
      {wide && (
        <Layer art="b-glint" w={520} l={50} t={sea + 4} move="shimmer b" flip melt={[8, 92]} />
      )}
      <Ferry b={wide ? 16 : 17} size={wide ? 108 : 92} />
      <Layer art="b-madrona" w={wide ? 124 : 108} r={0} dr={-12} b={wide ? 2 : 6} move="leafy" />
      <Gull />
    </>
  );
}

/** Numbers that look scattered and are the same every time. */
const STARS = Array.from({ length: 32 }, (_, n) => ({
  x: (n * 137.508) % 400,
  y: 4 + ((n * n * 7.3) % 80),
  r: 0.5 + ((n * 0.37) % 0.8),
}));
const Stars = () => (
  <div className="pnw-layer pnw-stars">
    <svg viewBox="0 0 400 100" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      {STARS.map((s) => (
        <circle key={s.x} cx={s.x} cy={s.y} r={s.r} />
      ))}
    </svg>
  </div>
);

/** What is left when a list is finished, seen from somewhere else than the page's own scene. */
const RESTS: Record<PnwTheme, ReactNode> = {
  rainier: (
    <>
      <Stars />
      <Disc r={0.15} at={[0.2, 0.8]} />
      <Layer art="r-cloud1" w={96} r={5} t={9} move="drift a" />
      <Layer art="r-end" least={100} />
      <Layer art="r-cloud2" w={120} l={26} t={50} move="drift b" see={0.55} />
    </>
  ),
  "orcas-island": (
    <>
      <Layer art="o-end" w={197} least={100} r={0} />
      <div className="pnw-layer pnw-rays">
        <i />
      </div>
      <Layer art="o-salmon" w={34} l={36} t={48} move="swim s1" />
      <Layer art="o-salmon" w={27} l={52} t={60} move="swim s2" />
      <Layer art="o-salmon" w={22} l={27} t={68} move="swim s3" />
      <Layer art="o-endkelp" w={82} dl={-4} b={-8} move="leafy low" />
    </>
  ),
  bainbridge: (
    <>
      <Stars />
      <Disc r={0.12} at={[0.36, 0.66]} />
      <Layer art="b-streaks" w={170} r={-6} move="drift a" />
      <Layer art="b-end" least={100} />
      <Ferry b={29} size={82} rest />
    </>
  ),
};

const SCENES = { rainier: Rainier, "orcas-island": OrcasIsland, bainbridge: Bainbridge };

/** The scene over the first page. */
export function Scene({
  theme,
  falling,
  near = true,
  ...rest
}: SceneProps & {
  theme: PnwTheme;
  /** Whether the rain is in here too. */
  falling: boolean;
  /** Whether the holiday's nearest part is in here. On a phone, Today's header has it. */
  near?: boolean;
}) {
  const Layers = SCENES[theme];
  return (
    <WideContext value={rest.wide}>
      <Layers {...rest} />
      <Festive at="Front" theme={theme} wide={rest.wide} />
      <Fog now={rest.weather} wide={rest.wide} />
      {falling && <Falling now={rest.weather} />}
      {near && <Festive at="Near" theme={theme} wide={rest.wide} />}
    </WideContext>
  );
}
export const Rest = ({ theme }: { theme: PnwTheme }) => RESTS[theme];
