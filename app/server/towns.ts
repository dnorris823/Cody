// The nearest town to a device, from a list that ships with Cody (scripts/towns.ts makes it).
// So no service learns where a device is only to give it a name.

import { readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";
import type { NearDevice, Town } from "../shared/weather.ts";

/** A town farther away than this says nothing about the weather here. About 25 miles. */
const NEAR_KM = 40;
const KM_PER_DEGREE = 111.2;

interface Listed {
  name: string;
  region: string;
  zone: string;
  latitude: number;
  longitude: number;
}

let list: Listed[] | null = null;
/** Unpacked on the first question, because most families never ask one. */
function towns(): Listed[] {
  if (list) return list;
  const file = readFileSync(new URL("./towns.tsv.br", import.meta.url));
  let [region, zone] = ["", ""];
  list = brotliDecompressSync(file)
    .toString("utf8")
    .split("\n")
    .map((line) => {
      const [name = "", lat, lng, newRegion, newZone] = line.split("\t");
      if (newRegion !== undefined && newZone !== undefined) [region, zone] = [newRegion, newZone];
      return { name, region, zone, latitude: Number(lat) / 100, longitude: Number(lng) / 100 };
    });
  return list;
}

function closest(place: Pick<Town, "latitude" | "longitude">) {
  const narrow = Math.cos((place.latitude * Math.PI) / 180);
  let [best, least] = [null as Listed | null, Number.POSITIVE_INFINITY];
  for (const town of towns()) {
    const across = Math.abs(town.longitude - place.longitude);
    const away =
      (town.latitude - place.latitude) ** 2 + (Math.min(across, 360 - across) * narrow) ** 2;
    if (away < least) [best, least] = [town, away];
  }
  return { town: best, km: Math.sqrt(least) * KM_PER_DEGREE };
}

/** What to call a place, and its timezone. The name is null when no town is near. */
export function nearestTown(place: Pick<Town, "latitude" | "longitude">): NearDevice {
  const { town: best, km } = closest(place);
  const near = best && km <= NEAR_KM;
  return {
    name: best && near ? best.name : null,
    region: (near && best?.region) || null,
    zone: best?.zone || "UTC",
  };
}

const STATES = new Set(
  `Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Georgia,Hawaii,
Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,
Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,
New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,
South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,
Wisconsin,Wyoming,District of Columbia,Puerto Rico,U.S. Virgin Islands,Guam,
Northern Mariana Islands`
    .split(/,\s*/)
    .map((s) => s.trim()),
);
/**
 * Whether the nearest town is in the United States, however far away it is. The country Georgia
 * passes too, so ask only about a place that is in the right part of the world.
 */
export function inTheStates(place: Pick<Town, "latitude" | "longitude">): boolean {
  return STATES.has(closest(place).town?.region ?? "");
}
