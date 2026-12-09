import { type CSSProperties, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { AmbientProps, CelebrationProps, DoneMarkProps } from "./touches.ts";

// Jet Age's touches. The plan is docs/themes/jet-age.md. Every colour, shape
// and timing lives in jet-age.css. These components only supply markup that
// CSS can't draw on its own.

// ---------------------------------------------------------------- greeting

/** "Good morning from the flight deck" before noon. Otherwise the app's own. */
export function jetAgeGreeting(hour: number): string | null {
  return hour >= 4 && hour < 12 ? "Good morning from the flight deck" : null;
}

// ---------------------------------------------------------------- the tear

/**
 * The done mark: a copy of the boarding pass's stub that tears away. It only
 * shows on a chore's own page, inside `.chore-hero`; jet-age.css hides it in
 * list rows, where the board's flap flips instead. With less motion there is
 * nothing to tear: the pass's done state shows at once.
 */
export function JetAgeTear({ reducedMotion }: DoneMarkProps) {
  if (reducedMotion) return null;
  return <span className="ja-tear" aria-hidden="true" />;
}

// ---------------------------------------------------------------- celebration

/** The arc the jet flies and its contrail follows, in a 390 by 844 box. */
const ARC = "M -60 640 C 30 260 270 150 460 300";

/**
 * A four-engine jet of about 1960 crosses the screen on a rising arc and
 * leaves a twin contrail. A cream and navy case rises, and a red luggage label
 * slaps onto it. The timings are in jet-age.css and fit the 1.8 seconds the
 * app gives a celebration.
 */
export function JetAgeCelebration(_props: CelebrationProps) {
  return (
    <div className="ja-celebration" aria-hidden="true">
      <div className="sky" />
      <svg className="route" viewBox="0 0 390 844" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient
            id="ja-ct"
            gradientUnits="userSpaceOnUse"
            x1="-60"
            y1="640"
            x2="420"
            y2="250"
          >
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".55" />
            <stop offset="1" stopColor="#fff" />
          </linearGradient>
          <linearGradient
            id="ja-ce"
            gradientUnits="userSpaceOnUse"
            x1="-60"
            y1="640"
            x2="420"
            y2="250"
          >
            <stop offset="0" stopColor="#4e7b99" stopOpacity="0" />
            <stop offset="1" stopColor="#4e7b99" stopOpacity=".6" />
          </linearGradient>
          <filter id="ja-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        <path
          className="trail"
          pathLength={1}
          stroke="url(#ja-ce)"
          strokeWidth="26"
          filter="url(#ja-blur)"
          d={ARC}
        />
        <path
          className="trail"
          pathLength={1}
          stroke="url(#ja-ct)"
          strokeWidth="20"
          filter="url(#ja-blur)"
          d={ARC}
        />
        <path
          className="trail"
          pathLength={1}
          stroke="url(#ja-ct)"
          strokeWidth="3"
          d="M -66 638 C 24 258 268 144 462 294"
        />
        <path
          className="trail"
          pathLength={1}
          stroke="url(#ja-ct)"
          strokeWidth="3"
          d="M -54 642 C 36 262 272 156 458 306"
        />
      </svg>
      {/* Seen from below: a long thin body, wings swept back, four podded
          engines, and the navigation lights, red to port and green to
          starboard. */}
      <svg className="jet" viewBox="0 0 120 80" aria-hidden="true">
        <g fill="#fff" stroke="#13233b" strokeWidth="1.8" strokeLinejoin="round">
          <path d="M70 38 34 6h-6l22 32zM70 42 34 74h-6l22-32z" />
          <path d="M22 38 10 26H6l8 12zM22 42 10 54H6l8-12z" />
        </g>
        <g fill="#c5cfd8" stroke="#13233b" strokeWidth="1.4">
          <rect x="56" y="24.5" width="12" height="4" rx="2" />
          <rect x="45" y="14.5" width="11" height="3.6" rx="1.8" />
          <rect x="56" y="51.5" width="12" height="4" rx="2" />
          <rect x="45" y="61.9" width="11" height="3.6" rx="1.8" />
        </g>
        <path
          d="M6 40c0-2.2 3-3.4 8-3.4h88c7 0 13 1.6 15 3.4-2 1.8-8 3.4-15 3.4H14c-5 0-8-1.2-8-3.4z"
          fill="#fff"
          stroke="#13233b"
          strokeWidth="1.8"
        />
        <path d="M14 40h90" stroke="#c8202f" strokeWidth="1.8" />
        <circle cx="31" cy="7.5" r="2.4" fill="#ff5a5f" />
        <circle cx="31" cy="72.5" r="2.4" fill="#5fd39a" />
      </svg>
      <svg className="case" viewBox="0 0 200 150" aria-hidden="true">
        <path
          d="M72 30V20a9 9 0 0 1 9-9h38a9 9 0 0 1 9 9v10"
          fill="none"
          stroke="#13233b"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <rect x="5" y="28" width="190" height="118" rx="16" fill="#f3ebdd" />
        <path
          d="M6.5 44a14.5 14.5 0 0 1 14.5-14.5h158a14.5 14.5 0 0 1 14.5 14.5v20h-187z"
          fill="#fbf7ee"
        />
        <path d="M6 64h188" stroke="#13233b" strokeWidth="2.5" opacity=".5" />
        <path d="M52 30v115M148 30v115" stroke="#1f3354" strokeWidth="11" />
        <path d="M52 30v115M148 30v115" stroke="#4a6488" strokeWidth="1.4" strokeDasharray="3 3" />
        <path
          d="M5 44a16 16 0 0 1 16-16h12v14H5zM195 44a16 16 0 0 0-16-16h-12v14h28zM5 130a16 16 0 0 0 16 16h12v-14H5zM195 130a16 16 0 0 1-16 16h-12v-14h28z"
          fill="#1f3354"
          stroke="#13233b"
          strokeWidth="2"
        />
        <g fill="#c9d2d9" stroke="#13233b" strokeWidth="2">
          <rect x="42" y="58" width="20" height="12" rx="3" />
          <rect x="138" y="58" width="20" height="12" rx="3" />
        </g>
        <rect
          x="5"
          y="28"
          width="190"
          height="118"
          rx="16"
          fill="none"
          stroke="#13233b"
          strokeWidth="3"
        />
      </svg>
      <svg className="label" viewBox="0 0 150 104" aria-hidden="true">
        <ellipse cx="75" cy="52" rx="72" ry="49" fill="#fffdf7" stroke="#c8202f" strokeWidth="5" />
        <ellipse cx="75" cy="52" rx="62" ry="40" fill="none" stroke="#c8202f" strokeWidth="1.5" />
        <g transform="translate(64 14) scale(.34)">
          <circle cx="32" cy="32" r="30" fill="#c8202f" />
          <path
            d="M6 41C17 33 25 25 32 15c7 10 15 18 26 26l-8-1c-7-4-13-9-18-15-5 6-11 11-18 15z"
            fill="#fff"
          />
          <rect x="28" y="33" width="8" height="13" rx="4" fill="#fff" />
        </g>
        <text
          x="75"
          y="57"
          textAnchor="middle"
          fontFamily="Jost Variable, Futura, sans-serif"
          fontSize="11"
          fontWeight="500"
          fill="#4a5a6e"
        >
          Next stop
        </text>
        <text
          x="75"
          y="80"
          textAnchor="middle"
          fontFamily="Jost Variable, Futura, sans-serif"
          fontSize="22"
          fontWeight="600"
          fontStyle="italic"
          fill="#13233b"
        >
          The couch
        </text>
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- ambient

/**
 * Jet Age's Ambient touch: the roof over every page, and the clocks over the
 * lounge bar on Perks. Each portals into the element it decorates.
 */
export function JetAgeAmbient({ reducedMotion }: AmbientProps) {
  return (
    <>
      <JetAgeRoof />
      <JetAgeLoungeClocks reducedMotion={reducedMotion} />
    </>
  );
}

/**
 * The element matching `selector`, followed as the app renders. The shell can
 * mount after the theme does and remount when the session changes, and a
 * page's header comes and goes with the page.
 */
function useHost(selector: string): Element | null {
  const [host, setHost] = useState<Element | null>(null);
  useEffect(() => {
    const find = () => setHost(document.querySelector(selector));
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.getElementById("root") ?? document.body, {
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, [selector]);
  return host;
}

// ---------------------------------------------------------------- the lounge

/** The lounge's world clocks: their cities, and where each hangs on the wall. */
const LOUNGE_CLOCKS: Array<{ zone: string; x: number }> = [
  { zone: "Europe/London", x: 296 },
  { zone: "Europe/Paris", x: 366 },
  { zone: "Asia/Tokyo", x: 436 },
  { zone: "America/New_York", x: 506 },
];
const CLOCK_Y = 28;

/** The hands' angles, in degrees from twelve, for the time now in `zone`. */
export function clockAngles(
  now: Date,
  zone: string,
): { hour: number; minute: number; second: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const second = part("second");
  const minute = part("minute") + second / 60;
  const hour = (part("hour") % 12) + minute / 60;
  return { hour: hour * 30, minute: minute * 6, second: second * 6 };
}

/**
 * The hands of the four clocks over the lounge bar, set to the real time in
 * London, Paris, Tokyo and New York. The room is a background image in
 * jet-age.css; this draws only the hands, in the same coordinates, so they
 * land on its faces. CSS turns them. With less motion they stand still and
 * move on once a minute.
 */
function JetAgeLoungeClocks({ reducedMotion }: { reducedMotion: boolean }) {
  const host = useHost(".page:has(> .stack > .card > .balance) > .page-head");
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    // Turning hands keep their own time. Still hands need resetting, and so
    // does anything that slept in a background tab.
    const reset = () => setNow(new Date());
    const timer = reducedMotion ? setInterval(reset, 60_000) : undefined;
    const onVisible = () => {
      if (document.visibilityState === "visible") reset();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [reducedMotion]);

  if (!host) return null;
  return createPortal(
    <div className="ja-lounge" aria-hidden="true">
      <svg
        viewBox="0 0 800 150"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        {LOUNGE_CLOCKS.map(({ zone, x }) => {
          const angles = clockAngles(now, zone);
          const hand = (kind: "hour" | "minute" | "second") =>
            ({
              "--a": `${angles[kind]}deg`,
              transformOrigin: `${x}px ${CLOCK_Y}px`,
            }) as CSSProperties;
          return (
            // A new time remounts the hands, so their turn starts from it.
            <g key={`${zone}-${now.getTime()}`}>
              <path className="jl-hand jl-hour" style={hand("hour")} d={`M${x} ${CLOCK_Y}v-5.5`} />
              <path
                className="jl-hand jl-minute"
                style={hand("minute")}
                d={`M${x} ${CLOCK_Y}v-8.5`}
              />
              <path
                className="jl-hand jl-second"
                style={hand("second")}
                d={`M${x} ${CLOCK_Y + 2}V${CLOCK_Y - 9}`}
              />
              <circle className="jl-cap" cx={x} cy={CLOCK_Y} r="1" />
            </g>
          );
        })}
      </svg>
    </div>,
    host,
  );
}

// ---------------------------------------------------------------- the roof

/** Where the slanted mullions of the terminal's glass wall stand. */
const MULLIONS = Array.from({ length: 15 }, (_, i) => 40 + i * 110);
/** Clouds in one 1600-wide sky. A copy one sky to the left makes the drift seamless. */
const CLOUDS: Array<[number, number, number]> = [
  [120, 40, 1],
  [430, 34, 0.8],
  [690, 44, 1.15],
  [1010, 36, 0.9],
  [1290, 44, 1.05],
];
const STARS: Array<[number, number]> = [
  [612, 42],
  [668, 30],
  [742, 50],
  [818, 34],
  [872, 46],
  [966, 40],
  [1024, 30],
  [540, 52],
  [1110, 46],
  [1180, 34],
  [460, 44],
  [1260, 40],
];

/** A small jet in side view, nose to the right, about 30 units long. */
function JetShape({ className }: { className: string }) {
  return (
    <path
      className={className}
      d="M2 6.5h22c3 0 6 1 7 2-1 1-4 2-7 2H5L1 9zM3 6.5 0 1h2l6 5.5zM11 8.5l7-6h2l-4 6zM12 9.5l5 4h-2l-6-4z"
    />
  );
}

/**
 * The view out of the Flight Center's glass, at the top of every page. A
 * concrete shell and slanted mullions frame the sky, a tower, a hangar, a jet
 * at its gate and the far runway. Clouds drift, a baggage train crosses the
 * apron, the windsock swings, and now and then a jet takes off. At night the
 * tower is lit, its beacon turns, and the runway lights show. jet-age.css
 * holds every colour and every loop, and stops them all with less motion.
 *
 * It is portalled into `.shell`, so it scrolls away with the page and sits
 * under the offline banner like the rest of the app.
 */
function JetAgeRoof() {
  const host = useHost(".shell");
  if (!host) return null;
  return createPortal(
    <div className="ja-roof" aria-hidden="true">
      <svg
        viewBox="0 0 1600 96"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id="ja-roof-sky" x2="0" y2="1">
            <stop className="jr-sky-top" offset="0" />
            <stop className="jr-sky-low" offset="1" />
          </linearGradient>
          <symbol id="ja-roof-cloud" viewBox="0 0 60 16" overflow="visible">
            <path d="M6 16C1 16 0 11 5 10c0-5 7-7 11-3 2-6 13-7 16-1 4-3 11-1 11 4 6-1 9 6 2 6z" />
          </symbol>
          <pattern id="ja-roof-lights" width="16" height="4" patternUnits="userSpaceOnUse">
            <circle className="jr-runway-light" cx="4" cy="2" r="0.9" />
          </pattern>
        </defs>

        <rect width="1600" height="96" fill="url(#ja-roof-sky)" />
        <g className="jr-stars">
          {STARS.map(([x, y]) => (
            <circle key={`${x}-${y}`} className="jr-star" cx={x} cy={y} r="0.8" />
          ))}
        </g>
        <circle className="jr-sun" cx="780" cy="40" r="7" />
        <g className="jr-clouds">
          {[0, -1600].map((shift) =>
            CLOUDS.map(([x, y, scale]) => (
              <use
                key={`${shift}-${x}`}
                href="#ja-roof-cloud"
                x={x + shift}
                y={y}
                width={60 * scale}
                height={16 * scale}
              />
            )),
          )}
        </g>

        {/* The far side of the field: hills, the runway and its lights. */}
        <path
          className="jr-hills"
          d="M0 58c60-5 120-5 180-2 80-6 150-7 230-1 70-4 150-5 230 0 90-6 170-5 260 0 80-5 160-6 240-1 90-5 170-4 260 0 70-4 140-3 200 0V62H0z"
        />
        <rect className="jr-runway" y="58" width="1600" height="3" />
        <rect className="jr-lights" y="57.5" width="1600" height="4" fill="url(#ja-roof-lights)" />

        {/* The hangar. */}
        <path className="jr-hangar" d="M556 62V49q52-13 104 0v13z" />
        <path className="jr-hangar-door" d="M572 62v-9h72v9" />
        <path className="jr-hangar-ribs" d="M584 53v9M596 53v9M608 53v9M620 53v9M632 53v9" />

        {/* The tower: a shaft, a flared glass cab, and the beacon on its roof. */}
        <rect className="jr-tower" x="924" y="40" width="12" height="22" />
        <path className="jr-tower" d="M914 30h32l-4 10h-24z" />
        <rect className="jr-tower-glass" x="917" y="32" width="26" height="5" />
        <path className="jr-tower-cap" d="M912 30h36l-4-3h-28z" />
        <circle className="jr-beacon" cx="930" cy="25.5" r="1.7" />

        {/* The windsock. */}
        <path className="jr-pole" d="M990 62V46" />
        <g className="jr-sock">
          <path className="jr-sock-white" d="M990 46l14 1.5v3L990 52z" />
          <path className="jr-sock-orange" d="M990 46l4.7.5v5L990 52zM999.3 47v5l4.7-.5v-3z" />
        </g>

        {/* The apron. */}
        <rect className="jr-apron" y="62" width="1600" height="34" />
        <path className="jr-apron-edge" d="M0 62.5h1600" />
        <path className="jr-taxi" d="M0 90h1600" />
        <path className="jr-stand" d="M860 90c-30-2-60-4-80-4" />

        {/* A jet at its gate, with the airstair truck at its door. */}
        <g className="jr-parked" transform="translate(700 58)">
          <path className="jr-body" d="M14 12h138c10 0 16 3 18 5-2 2-8 4-18 4H22l-12-5z" />
          <path className="jr-fin" d="M14 12 4 0h10l18 12z" />
          <path className="jr-tailplane" d="M12 14 0 11.5l3 4z" />
          <path className="jr-cheat" d="M20 16.5h134" />
          <path className="jr-windows" d="M30 14h118" />
          <path className="jr-cockpit" d="M157 13.5l6 1.2v1.2h-6.5z" />
          <path className="jr-fin-stripe" d="M8 4.5h7.5l3 2.5H10z" />
          <path className="jr-wing" d="M66 19.5h46" />
          <rect className="jr-engine" x="70" y="21" width="15" height="3.5" rx="1.7" />
          <rect className="jr-engine" x="92" y="21" width="15" height="3.5" rx="1.7" />
          <path className="jr-gear" d="M40 21v5M98 23v3M150 21v5" />
          <circle className="jr-wheel" cx="40" cy="27" r="1.8" />
          <circle className="jr-wheel" cx="98" cy="27" r="1.8" />
          <circle className="jr-wheel" cx="150" cy="27" r="1.8" />
          <circle className="jr-strobe" cx="6" cy="1" r="1.3" />
          <path className="jr-stairs" d="M138 13l14 14h6l-14-14z" />
          <path className="jr-steps" d="M141 16h5M144 19h5M147 22h5M150 25h5" />
          <rect className="jr-truck" x="146" y="25" width="18" height="3" rx="1" />
        </g>

        {/* The baggage train: a tug and three carts. */}
        <g className="jr-tug">
          <rect className="jr-tug-body" x="0" y="82" width="9" height="5" rx="1" />
          <rect className="jr-tug-cab" x="5" y="79" width="4" height="4" rx="0.5" />
          <path className="jr-tug-bar" d="M-2 85h2M-13 85h2M-24 85h2" />
          {[-11, -22, -33].map((x) => (
            <g key={x}>
              <rect className="jr-cart" x={x} y="84" width="9" height="3" />
              <rect className="jr-bag-a" x={x + 1} y="81" width="3.5" height="3" />
              <rect className="jr-bag-b" x={x + 4.5} y="82" width="3.5" height="2" />
            </g>
          ))}
          <circle className="jr-wheel" cx="2.5" cy="87.5" r="1.2" />
          <circle className="jr-wheel" cx="7" cy="87.5" r="1.2" />
        </g>

        {/* Now and then a jet rolls down the far runway and climbs away. */}
        <g className="jr-flyby">
          <path className="jr-contrail" d="M-90 6.5H0" />
          <JetShape className="jr-flyby-jet" />
          <circle className="jr-nav-red" cx="15" cy="2.5" r="0.9" />
          <circle className="jr-nav-white" cx="1" cy="6" r="0.9" />
        </g>

        {/* Offline: fog rolls in. */}
        <g className="jr-fog">
          <rect className="jr-fog-wash" width="1600" height="96" />
          <g className="jr-fog-drift">
            {[0, -1600].map((shift) => (
              <g key={shift}>
                <ellipse className="jr-fog-bank" cx={300 + shift} cy="56" rx="260" ry="22" />
                <ellipse className="jr-fog-bank" cx={900 + shift} cy="48" rx="320" ry="26" />
                <ellipse className="jr-fog-bank" cx={1450 + shift} cy="58" rx="240" ry="20" />
              </g>
            ))}
          </g>
        </g>

        {/* The glass wall's frame, then the concrete shell over everything. */}
        <g className="jr-mullions">
          {MULLIONS.map((x) => (
            <path key={x} d={`M${x + 5} 0 ${x - 5} 96`} />
          ))}
        </g>
        <rect className="jr-sill" y="93" width="1600" height="3" />
        <path className="jr-shell-shade" d="M0 0h1600v12C1200 17 600 32 0 50z" />
        <path className="jr-shell" d="M0 0h1600v8C1200 13 600 28 0 46z" />
      </svg>
    </div>,
    host,
  );
}
