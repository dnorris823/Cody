// Builds server/outlines.json.br, the coast, borders and big lakes under the radar
// (server/radar.ts).
//
//   npm run outlines
//
// It downloads Natural Earth's maps, which are in the public domain, and keeps what lies around
// the United States. The file says nothing about the family. Run it again only for a newer map.

import { writeFileSync } from "node:fs";
import { brotliCompressSync, constants } from "node:zlib";
import { type Box, clipLine, clipRing, type Line, type Outlines } from "../server/outlines.ts";

const FROM = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson";
interface Shape {
  properties: Record<string, unknown>;
  geometry: { type: string; coordinates: unknown } | null;
}
async function get(name: string): Promise<Shape[]> {
  const res = await fetch(`${FROM}/ne_10m_${name}.geojson`, {
    headers: { "user-agent": "weather-client" },
  });
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  return ((await res.json()) as { features: Shape[] }).features;
}

/** Where a radar picture can be: the lower 48, Alaska, Hawaii, Puerto Rico and Guam. */
const AREAS: Box[] = [
  [-137, 15, -56, 58],
  [-180, 46, -120, 74],
  [-167, 13, -147, 28],
  [137, 6, 152, 21],
];
/** The outer rings only. A hole in the land is a lake, and those come on their own. */
function rings({ geometry: g }: Shape, holes = false): Line[] {
  if (!g) return [];
  const polygons = (g.type === "Polygon" ? [g.coordinates] : g.coordinates) as Line[][];
  return polygons.flatMap((p) => (holes ? p : p.slice(0, 1)));
}
const lines = ({ geometry: g }: Shape): Line[] =>
  !g ? [] : g.type === "LineString" ? [g.coordinates as Line] : (g.coordinates as Line[]);

/** Leaves out every point that is less than about half a mile off the line without it. */
const OFF = 0.007;
function simpler(line: Line): Line {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line.at(-1)] as [Line[number], Line[number]];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = Math.hypot(dx, dy);
  let [far, at] = [0, 0];
  for (let n = 1; n < line.length - 1; n++) {
    const [x, y] = line[n] as Line[number];
    const off = long
      ? Math.abs(dy * (x - a[0]) - dx * (y - a[1])) / long
      : Math.hypot(x - a[0], y - a[1]);
    if (off > far) [far, at] = [off, n];
  }
  if (far < OFF) return [a, b];
  return [...simpler(line.slice(0, at + 1)).slice(0, -1), ...simpler(line.slice(at))];
}
const hundredths = (line: Line): Line =>
  line
    .map(([x, y]): Line[number] => [Math.round(x * 100), Math.round(y * 100)])
    .filter((p, n, all) => n === 0 || p[0] !== all[n - 1]?.[0] || p[1] !== all[n - 1]?.[1]);
/** Each point as the step from the one before, so the file packs well. */
const steps = (line: Line): number[] => {
  let [px, py] = [0, 0];
  return line.flatMap(([x, y]) => {
    const step = [x - px, y - py];
    [px, py] = [x, y];
    return step;
  });
};
const span = (line: Line) => {
  const [xs, ys] = [line.map((p) => p[0]), line.map((p) => p[1])];
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
};
function pack(all: Line[], closed: boolean, least: number): number[][] {
  const near = AREAS.flatMap((area) =>
    all.flatMap((line) => (closed ? [clipRing(line, area)] : clipLine(line, area))),
  );
  const seen = new Set<string>();
  return near
    .filter((line) => line.length > 1 && span(line) >= least)
    .map((line) => steps(hundredths(simpler(line))))
    .filter((line) => {
      const key = line.join();
      return line.length >= (closed ? 6 : 4) && !seen.has(key) && seen.add(key);
    });
}

const land = [...(await get("land")), ...(await get("minor_islands"))].flatMap((s) => rings(s));
const lakes = [...(await get("lakes")), ...(await get("lakes_north_america"))].flatMap((s) =>
  rings(s),
);
const borders = [
  ...(await get("admin_0_boundary_lines_land")),
  ...(await get("admin_1_states_provinces_lines")).filter((s) =>
    ["USA", "CAN", "MEX"].includes(String(s.properties.ADM0_A3 ?? s.properties.adm0_a3)),
  ),
].flatMap(lines);

const file: Outlines = {
  land: pack(land, true, 0.03),
  // A lake under about 12 miles is a speck at this size.
  lakes: pack(lakes, true, 0.18),
  borders: pack(borders, false, 0.02),
};
const packed = brotliCompressSync(JSON.stringify(file), {
  params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24 },
});
writeFileSync(new URL("../server/outlines.json.br", import.meta.url), packed);
console.log(
  `${file.land.length} pieces of land, ${file.lakes.length} lakes, ${file.borders.length} borders, ${Math.round(packed.length / 1024)} KB`,
);
