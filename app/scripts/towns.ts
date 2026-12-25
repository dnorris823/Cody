// Builds server/towns.tsv.br, the list that names a device's place (server/towns.ts).
//
//   npm run towns
//
// It downloads GeoNames' lists of towns, which are free to use with a credit (CC BY 4.0), and
// keeps every town in the United States with 1,000 people and every other one with 15,000.
// The list says nothing about the family. Run it again only to get a newer list.

import { writeFileSync } from "node:fs";
import { brotliCompressSync, constants, inflateRawSync } from "node:zlib";

const FROM = "https://download.geonames.org/export/dump";
const get = async (file: string) => {
  const res = await fetch(`${FROM}/${file}`, { headers: { "user-agent": "weather-client" } });
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
};

/** The one file in a zip. The sizes come from the directory at its end. */
function unzip(zip: Buffer): string {
  const directory = zip.readUInt32LE(zip.length - 22 + 16);
  const size = zip.readUInt32LE(directory + 20);
  const start = 30 + zip.readUInt16LE(26) + zip.readUInt16LE(28);
  return inflateRawSync(zip.subarray(start, start + size)).toString("utf8");
}

const states = new Map(
  (await get("admin1CodesASCII.txt"))
    .toString("utf8")
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const countries = new Intl.DisplayNames("en", { type: "region" });

/** A part of a town, or one that nobody lives in anymore. */
const NOT_TOWNS = new Set(["PPLX", "PPLQ", "PPLH", "PPLW", "PPLCH"]);
const rows = unzip(await get("cities1000.zip"))
  .split("\n")
  .filter(Boolean)
  .flatMap((line) => {
    const f = line.split("\t");
    const [name, lat, lng, code, country = "", state, people, zone = ""] = [
      f[1],
      f[4],
      f[5],
      f[7] ?? "",
      f[8],
      f[10],
      Number(f[14]),
      f[17],
    ];
    if (NOT_TOWNS.has(code) || people < (country === "US" ? 1000 : 15_000)) return [];
    const region = country === "US" ? states.get(`US.${state}`) : countries.of(country);
    const hundredths = (degrees: string | undefined) => Math.round(Number(degrees) * 100);
    return [{ name, region: region ?? "", zone, lat: hundredths(lat), lng: hundredths(lng) }];
  })
  .sort(
    (a, b) => a.region.localeCompare(b.region) || a.zone.localeCompare(b.zone) || a.lat - b.lat,
  );

// A region and a zone show only where they change, so the file stays small.
let last = { region: "", zone: "" };
const lines = rows.map((r) => {
  const line = [r.name, r.lat, r.lng];
  if (r.region !== last.region || r.zone !== last.zone) line.push(r.region, r.zone);
  last = r;
  return line.join("\t");
});
const packed = brotliCompressSync(lines.join("\n"), {
  params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24 },
});
writeFileSync("server/towns.tsv.br", packed);
console.log(`${rows.length} towns, ${Math.round(packed.length / 1024)} KB`);
