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

/** What to call a place, and its timezone. The name is null when no town is near. */
export function nearestTown(place: Pick<Town, "latitude" | "longitude">): NearDevice {
  const narrow = Math.cos((place.latitude * Math.PI) / 180);
  let [best, least] = [null as Listed | null, Number.POSITIVE_INFINITY];
  for (const town of towns()) {
    const across = Math.abs(town.longitude - place.longitude);
    const away =
      (town.latitude - place.latitude) ** 2 + (Math.min(across, 360 - across) * narrow) ** 2;
    if (away < least) [best, least] = [town, away];
  }
  const near = best && Math.sqrt(least) * KM_PER_DEGREE <= NEAR_KM;
  return {
    name: best && near ? best.name : null,
    region: (near && best?.region) || null,
    zone: best?.zone || "UTC",
  };
}
