import type { ReactNode } from "react";
import type { ThemeId } from "../../../shared/themes.ts";
import type { DayLineProps } from "../touches.ts";
import { broken, random } from "./draw.ts";
import type { PnwTheme } from "./light.ts";

// The line of seven days as land or water: a ridge, the sea floor, or a ferry route. A
// higher ridge, deeper water or a longer queue of cars is a fuller day. It is drawn from
// your minutes, so it is never the same picture as somebody else's.

/** Minutes that fill the line. Anything over is as high as it goes. */
const FULL = 100;
const share = (minutes: number) => Math.min(1, minutes / FULL);
const f = (v: number) => Math.round(v * 10) / 10;

interface Line {
  minutes: readonly number[];
  width: number;
  height: number;
  lead: number;
  tail: number;
}
/** The middle of each day, and how wide one day is. */
const days = ({ minutes, width, lead, tail }: Line) => {
  const each = (width - lead - tail) / minutes.length;
  return minutes.map((m, n) => ({ x: lead + each * (n + 0.5), v: share(m), m, each }));
};

/** What is drawn with an uneven edge, and what stays sharp. */
interface Drawn {
  rough: ReactNode;
  sharp?: ReactNode;
}

function ridge(line: Line): Drawn {
  const { width, height, tail } = line;
  const points: Array<[number, number]> = [[-4, 27]];
  const all = days(line);
  all.forEach(({ x, v, each }, n) => {
    points.push([x - each * 0.28, 27 - v * 11], [x, 25 - v * 22], [x + each * 0.24, 27 - v * 12]);
    const next = all[n + 1];
    if (next) points.push([x + each * 0.5, 28 - Math.min(v, next.v) * 9]);
  });
  points.push([width - tail * 0.4, 28], [width + 4, 22]);
  const top = broken(points, 77, 0.09, 2);
  const at = (x: number) => {
    const i = top.findIndex(([px]) => px >= x);
    const [to, from] = [top[i], top[i - 1]];
    if (!to || !from) return 28;
    return from[1] + ((to[1] - from[1]) * (x - from[0])) / (to[0] - from[0] || 1);
  };
  const r = random(12);
  let trees = "";
  for (let x = 3; x < width; x += 5 + r() * 9) {
    const day = all.find((d) => Math.abs(x - d.x) < d.each * 0.24);
    // Nothing grows on a summit.
    if (day && day.v > 0.5) continue;
    const tall = 4 + r() * 5;
    trees += `M${f(x)} ${f(at(x) + 1 - tall)}l${f(tall * 0.26)} ${f(tall)}h${f(-tall * 0.52)}z`;
  }
  const trail = Array.from({ length: 57 }, (_, k) => {
    const x = (width * k) / 56;
    return `${f(x)} ${f(Math.min(33, at(x) + 5.5 + 1.2 * Math.sin(k * 1.7)))}`;
  }).join("L");
  const land = top.map(([x, y]) => `${f(x)} ${f(y)}`).join("L");
  return {
    rough: (
      <>
        <path d={`M${land}V${height + 1}H-4Z${trees}`} fill="var(--band)" />
        {all
          .filter(({ v }) => v >= 0.55)
          .map(({ x, v, each }) => (
            <path
              key={x}
              d={`M${f(x)} ${f(24.6 - v * 22)}l${f(each * 0.09)} ${f(v * 4.4)}l-2 -1.2l-2.4 2.6l-2 -2.6l-2.6 1.8l${f(-each * 0.03)} -1z`}
              fill="var(--on-band)"
            />
          ))}
        <path
          d={`M${trail}`}
          fill="none"
          stroke="var(--band-soft)"
          strokeWidth="1.3"
          strokeDasharray="4 3.2"
          strokeLinecap="round"
          opacity=".75"
        />
      </>
    ),
  };
}

function sea(line: Line): Drawn {
  const { width, height } = line;
  const all = days(line);
  let wave = "M-2 12";
  for (let x = -2; x < width + 26; x += 26) wave += "q6.5 -3 13 0t13 0";
  /** The floor, `k` of the way down. */
  const floor = (k: number) => {
    let [px, py] = [width + 4, 13 + 6 * k];
    let d = `L${f(px)} ${f(py)}`;
    for (const { x, v, each } of [...all].reverse()) {
      const y = 13 + (4 + v * 17) * k;
      d += `C${f(px - each * 0.3)} ${f(py)} ${f(x + each * 0.3)} ${f(y)} ${f(x)} ${f(y)}`;
      [px, py] = [x, y];
    }
    return `${d}L-4 ${f(13 + 5 * k)}V12Z`;
  };
  return {
    rough: (
      <>
        <path d={`${wave}V${height + 1}H-2Z`} fill="var(--band)" />
        <path d={`${wave}V12${floor(1)}`} fill="var(--band-lit)" opacity=".45" />
        <path d={`${wave}V12${floor(0.55)}`} fill="var(--band-lit)" opacity=".7" />
      </>
    ),
  };
}

function route(line: Line): Drawn {
  const { width, height } = line;
  const all = days(line);
  let wave = "M-2 17";
  for (let x = -2; x < width + 20; x += 20) wave += "q5 -1.8 10 0t10 0";
  return {
    rough: (
      <>
        <path d={`${wave}V${height + 1}H-2Z`} fill="var(--band)" />
        <path
          d={`M0 21.5H${width}`}
          stroke="var(--band-soft)"
          strokeWidth="1.3"
          strokeDasharray="5 4"
        />
      </>
    ),
    sharp: all.map(({ x, m }) => {
      const cars = Math.min(8, Math.max(m ? 1 : 0, Math.round(m / 15)));
      const from = x - (cars * 6 - 1.5) / 2;
      return (
        <g key={x}>
          <circle
            cx={f(x)}
            cy="21.5"
            r="2.3"
            fill="var(--band)"
            stroke="var(--on-band)"
            strokeWidth="1.3"
          />
          {Array.from({ length: cars }, (_, k) => f(from + k * 6)).map((left, k) => (
            <rect
              key={left}
              x={left}
              y="28"
              width="4.5"
              height="4.5"
              rx="1.2"
              fill={k % 3 === 1 ? "#e9a27c" : "var(--on-band)"}
            />
          ))}
        </g>
      );
    }),
  };
}

const LINES: Record<PnwTheme, (line: Line) => Drawn> = {
  rainier: ridge,
  "orcas-island": sea,
  bainbridge: route,
};

export function DayLine({ theme, mode: _mode, ...line }: DayLineProps) {
  const { rough, sharp } = LINES[theme as PnwTheme](line);
  return (
    <svg
      className="pnw-day-line"
      viewBox={`0 0 ${line.width} ${line.height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <filter id="pnw-dry" x="-2%" y="-10%" width="104%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency=".16 .22" numOctaves="2" seed="7" />
        <feDisplacementMap
          in="SourceGraphic"
          scale="3.2"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
      <g filter="url(#pnw-dry)">{rough}</g>
      {sharp}
    </svg>
  );
}

/** The sun comes up from behind the ridge. The orca and the ferry stay on the water. */
export const dayMarkDrop = (minutes: number, theme: ThemeId): number =>
  theme === "rainier" ? 7 - share(minutes) * 22 : 0;
