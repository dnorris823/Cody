import type { CelebrationProps, DoneMarkProps } from "./touches.ts";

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
