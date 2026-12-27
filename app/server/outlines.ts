// The coast, borders and big lakes under the radar, from a file that ships with Cody
// (scripts/outlines.ts makes it). So no map service learns which area somebody looks at.

import { readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";

/** West, south, east and north, in degrees. */
export type Box = readonly [west: number, south: number, east: number, north: number];
export type Line = Array<[x: number, y: number]>;
/** Each line is steps in hundredths of a degree: x, y, x, y. The first is from zero. */
export interface Outlines {
  land: number[][];
  lakes: number[][];
  borders: number[][];
}

/** A ring cut to a box, one side after another. It stays closed. */
export function clipRing(ring: Line, [west, south, east, north]: Box): Line {
  const sides: Array<[axis: 0 | 1, at: number, keep: 1 | -1]> = [
    [0, west, 1],
    [0, east, -1],
    [1, south, 1],
    [1, north, -1],
  ];
  let left = ring;
  for (const [axis, at, keep] of sides) {
    const inside = (p: Line[number]) => (p[axis] - at) * keep >= 0;
    left = left.flatMap((p, n) => {
      const before = left[(n + left.length - 1) % left.length] as Line[number];
      const cut = inside(p) === inside(before) ? [] : [crossing(before, p, axis, at)];
      return inside(p) ? [...cut, p] : cut;
    });
  }
  return left;
}
function crossing(a: Line[number], b: Line[number], axis: 0 | 1, at: number): Line[number] {
  const share = (at - a[axis]) / (b[axis] - a[axis]);
  const other = axis === 0 ? 1 : 0;
  const there = a[other] + share * (b[other] - a[other]);
  return axis === 0 ? [at, there] : [there, at];
}

/** The parts of a line that touch a box. A part keeps the point on each side of it. */
export function clipLine(line: Line, [west, south, east, north]: Box): Line[] {
  const parts: Line[] = [];
  let open = false;
  for (let n = 1; n < line.length; n++) {
    const [a, b] = [line[n - 1], line[n]] as [Line[number], Line[number]];
    const misses =
      Math.max(a[0], b[0]) < west ||
      Math.min(a[0], b[0]) > east ||
      Math.max(a[1], b[1]) < south ||
      Math.min(a[1], b[1]) > north;
    if (misses) open = false;
    else {
      if (!open) parts.push([a]);
      parts.at(-1)?.push(b);
      open = true;
    }
  }
  return parts;
}

let kept: Record<keyof Outlines, Line[]> | null = null;
/** Unpacked on the first question, because many families never look at the radar. */
function outlines() {
  if (kept) return kept;
  const file = readFileSync(new URL("./outlines.json.br", import.meta.url));
  const packed = JSON.parse(brotliDecompressSync(file).toString("utf8")) as Outlines;
  const degrees = (steps: number[]): Line => {
    const line: Line = [];
    let [x, y] = [0, 0];
    for (let n = 0; n < steps.length; n += 2) {
      x += steps[n] ?? 0;
      y += steps[n + 1] ?? 0;
      line.push([x / 100, y / 100]);
    }
    return line;
  };
  kept = {
    land: packed.land.map(degrees),
    lakes: packed.lakes.map(degrees),
    borders: packed.borders.map(degrees),
  };
  return kept;
}

/** The map in a box as SVG paths. `place` turns degrees into the picture's own pixels. */
export function mapOf(
  box: Box,
  place: (longitude: number, latitude: number) => [x: number, y: number],
): Record<keyof Outlines, string> {
  const { land, lakes, borders } = outlines();
  // A little more than the box, so the cut edge of the land is outside the picture.
  const wide: Box = [box[0] - 0.3, box[1] - 0.3, box[2] + 0.3, box[3] + 0.3];
  const path = (lines: Line[], end: string) =>
    lines
      .filter((line) => line.length > 1)
      .map((line) => {
        const points = line.map(([x, y]) =>
          place(x, y)
            .map((n) => Math.round(n * 2) / 2)
            .join(" "),
        );
        return `M${points.filter((p, n) => p !== points[n - 1]).join("L")}${end}`;
      })
      .join("");
  return {
    land: path(
      land.map((r) => clipRing(r, wide)),
      "Z",
    ),
    lakes: path(
      lakes.map((r) => clipRing(r, wide)),
      "Z",
    ),
    borders: path(
      borders.flatMap((l) => clipLine(l, wide)),
      "",
    ),
  };
}
