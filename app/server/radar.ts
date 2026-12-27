// The rain radar of the National Weather Service, for the weather page (docs/DECISIONS.md,
// 2026-12-26).
//
// The server asks and hands the pictures on, so the service never sees a phone. It asks for a
// square about 500 miles wide on a fixed grid, so every town within some 200 miles sends the same
// request. The pictures and what they are of stay in memory. A picture's address on Cody is a
// random name, so nothing in a browser's history or a log says where it is.

import { randomUUID } from "node:crypto";
import { RADAR_GONE_MS, RADAR_SIZE, type Radar } from "../shared/radar.ts";
import { type Box, mapOf } from "./outlines.ts";
import { inTheStates } from "./towns.ts";
import { HEADERS, TIMEOUT_MS, WeatherError } from "./weather.ts";

const MINUTE = 60_000;
const SERVICE = "https://opengeo.ncep.noaa.gov/geoserver";
/** Each part of the country has its own mosaic, in this box. */
const MOSAICS: ReadonlyArray<{ name: string; box: Box }> = [
  { name: "conus", box: [-130, 20, -60, 55] },
  { name: "alaska", box: [-180, 50, -125, 72] },
  { name: "hawaii", box: [-165, 15, -150, 26] },
  { name: "carib", box: [-75, 10, -60, 20] },
  { name: "guam", box: [140, 9, 150, 18] },
];
/** The width of a picture and the step of the grid, in degrees of longitude. */
const WIDE = 10;
const STEP = 4;
/** One picture for every ten minutes of the last two hours. */
const EVERY = 10 * MINUTE;
const BACK = 120 * MINUTE;

export const KEEP_RADAR = 4 * MINUTE;
export const RETRY_RADAR = 2 * MINUTE;
/** Limits on what the service can make Cody read and keep. */
const MOST_BYTES = { list: 300_000, picture: 1_000_000, all: 30_000_000 };
const MOST_AREAS = 8;

interface Place {
  latitude: number;
  longitude: number;
}
/** Mercator's height for a latitude, in degrees, so a square on the grid is a square on the map. */
const up = (latitude: number) =>
  (Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360)) * 180) / Math.PI;
const down = (height: number) =>
  (Math.atan(Math.exp((height * Math.PI) / 180)) * 360) / Math.PI - 90;
const METERS = 111_319.490793;

interface Area {
  mosaic: string;
  /** The middle of the picture, on the grid. */
  x: number;
  y: number;
}
export function areaFor(place: Place): Area | null {
  const mosaic = MOSAICS.find(
    ({ box: [west, south, east, north] }) =>
      place.longitude >= west &&
      place.longitude <= east &&
      place.latitude >= south &&
      place.latitude <= north,
  );
  if (!mosaic || !inTheStates(place)) return null;
  const grid = (n: number) => Math.round(n / STEP) * STEP + 0;
  return { mosaic: mosaic.name, x: grid(place.longitude), y: grid(up(place.latitude)) };
}
const nameOf = (area: Area) => `${area.mosaic} ${area.x} ${area.y}`;

/** The first picture in each ten minutes, so everybody who looks shares the same ones. */
export function pick(times: readonly string[], at: number): string[] {
  const steps = new Map<number, string>();
  for (const time of [...times].sort()) {
    const when = Date.parse(time);
    if (at - when > BACK + EVERY || when > at + EVERY) continue;
    const step = Math.floor(when / EVERY);
    if (!steps.has(step)) steps.set(step, time);
  }
  return [...steps.values()].slice(-(BACK / EVERY + 1));
}

/** The times in the service's description of a mosaic. */
export function timesIn(xml: string): string[] {
  const list = /<Dimension\b[^>]*\bname="time"[^>]*>([^<]*)</.exec(xml)?.[1] ?? "";
  return list
    .split(",")
    .map((t) => t.trim())
    .filter(
      (t) => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(t) && !Number.isNaN(Date.parse(t)),
    );
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Whether this is a whole PNG picture of the size Cody asked for. */
export const isPicture = (bytes: Buffer): boolean =>
  bytes.length > 45 &&
  bytes.subarray(0, 8).equals(SIGNATURE) &&
  bytes.toString("latin1", 12, 16) === "IHDR" &&
  bytes.readUInt32BE(16) === RADAR_SIZE &&
  bytes.readUInt32BE(20) === RADAR_SIZE &&
  bytes.toString("latin1", bytes.length - 8, bytes.length - 4) === "IEND";

export interface RadarSource {
  radar: (place: Place, at?: number) => Promise<Radar>;
  /** The bytes of a picture somebody got the name of, or null. */
  radarPicture: (id: string, at?: number) => Promise<Buffer | null>;
  /** Drops the area around this place. */
  forgetRadar: (place: Place) => void;
}

interface Picture {
  id: string;
  time: string;
  bytes: Buffer | null;
  asking: Promise<Buffer | null> | null;
  retry: number;
}
interface Known {
  area: Area;
  pictures: Picture[];
  until: number;
  used: number;
  asking: Promise<void> | null;
  map: { land: string; lakes: string; borders: string } | null;
}

export function radarSource(fetchFn: typeof fetch = fetch): RadarSource {
  const known = new Map<string, Known>();

  /** One answer, of this kind and no longer than this. */
  async function read(address: string, kind: RegExp, most: number): Promise<Buffer> {
    const res = await fetchFn(address, {
      headers: HEADERS,
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS * 2),
    });
    if (!res.ok || !kind.test(res.headers.get("content-type") ?? "")) {
      await res.body?.cancel();
      throw new WeatherError("The radar answered with something else");
    }
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of res.body ?? []) {
      size += part.length;
      if (size > most) throw new WeatherError("The radar's answer is too big");
      parts.push(part);
    }
    return Buffer.concat(parts);
  }
  const address = (mosaic: string, query: Record<string, string>) =>
    `${SERVICE}/${mosaic}/${mosaic}_bref_qcd/ows?${new URLSearchParams({
      service: "WMS",
      version: "1.3.0",
      ...query,
    })}`;
  // Only the kind of error. Its words can have the address in them.
  const failed = (error: unknown) =>
    console.error("No radar this time:", error instanceof Error ? error.name : "");

  async function askTimes(it: Known, at: number): Promise<void> {
    try {
      const xml = await read(
        address(it.area.mosaic, { request: "GetCapabilities" }),
        /^(text|application)\/xml/,
        MOST_BYTES.list,
      );
      const times = pick(timesIn(xml.toString("utf8")), at);
      if (!times.length) throw new WeatherError("The radar has no times");
      it.pictures = times.map(
        (time) =>
          it.pictures.find((p) => p.time === time) ?? {
            id: randomUUID(),
            time,
            bytes: null,
            asking: null,
            retry: 0,
          },
      );
      it.until = at + KEEP_RADAR;
    } catch (error) {
      failed(error);
      it.until = at + RETRY_RADAR;
    }
  }

  async function askPicture({ area }: Known, picture: Picture): Promise<Buffer> {
    const half = WIDE / 2;
    const meters = (n: number) => String(Math.round(n * METERS));
    const bytes = await read(
      address(area.mosaic, {
        request: "GetMap",
        layers: `${area.mosaic}_bref_qcd`,
        styles: "",
        crs: "EPSG:3857",
        bbox: [area.x - half, area.y - half, area.x + half, area.y + half].map(meters).join(),
        width: String(RADAR_SIZE),
        height: String(RADAR_SIZE),
        format: "image/png8",
        transparent: "true",
        time: picture.time,
      }),
      /^image\/png\b/,
      MOST_BYTES.picture,
    );
    if (!isPicture(bytes)) throw new WeatherError("The radar sent no picture");
    return bytes;
  }

  /** Drops what nobody looks at, and the oldest pictures when there are too many. */
  function tidy(at: number) {
    for (const [name, it] of known) if (at - it.used >= RADAR_GONE_MS) known.delete(name);
    const areas = [...known].sort(([, a], [, b]) => a.used - b.used);
    for (const [name] of areas.slice(0, Math.max(0, areas.length - MOST_AREAS))) known.delete(name);
    const size = () =>
      [...known.values()]
        .flatMap((k) => k.pictures)
        .reduce((n, p) => n + (p.bytes?.length ?? 0), 0);
    for (const [, it] of areas) {
      if (size() <= MOST_BYTES.all) return;
      for (const p of it.pictures) p.bytes = null;
    }
  }

  /** The coast and borders in the picture's pixels. */
  function draw({ x, y }: Area) {
    const half = WIDE / 2;
    const px = (n: number) => (n / WIDE) * RADAR_SIZE;
    return mapOf([x - half, down(y - half), x + half, down(y + half)], (longitude, latitude) => [
      px(longitude - x + half),
      px(y + half - up(latitude)),
    ]);
  }

  return {
    async radar(place, at = Date.now()) {
      const area = areaFor(place);
      if (!area) return { state: "elsewhere" };
      const name = nameOf(area);
      const it: Known = known.get(name) ?? {
        area,
        pictures: [],
        until: 0,
        used: at,
        asking: null,
        map: null,
      };
      it.used = at;
      known.set(name, it);
      tidy(at);
      if (at >= it.until) {
        it.asking ??= askTimes(it, at).finally(() => {
          it.asking = null;
        });
        await it.asking;
      }
      const pictures = it.pictures.filter((p) => at - Date.parse(p.time) < RADAR_GONE_MS);
      if (!pictures.length) return { state: "missing" };
      it.map ??= draw(area);
      const half = WIDE / 2;
      const percent = (n: number) => Math.round((n / WIDE) * 100);
      return {
        state: "here",
        pictures: pictures.map((p) => ({ id: p.id, at: new Date(p.time).toISOString() })),
        map: it.map,
        dot: {
          x: percent(place.longitude - area.x + half),
          y: percent(area.y + half - up(place.latitude)),
        },
      };
    },
    async radarPicture(id, at = Date.now()) {
      for (const it of known.values()) {
        const picture = it.pictures.find((p) => p.id === id);
        if (!picture) continue;
        it.used = at;
        if (picture.bytes) return picture.bytes;
        if (at < picture.retry) return null;
        picture.asking ??= askPicture(it, picture)
          .then((bytes) => {
            picture.bytes = bytes;
            tidy(at);
            return bytes;
          })
          .catch((error) => {
            failed(error);
            picture.retry = at + MINUTE;
            return null;
          })
          .finally(() => {
            picture.asking = null;
          });
        return picture.asking;
      }
      return null;
    },
    forgetRadar(place) {
      const area = areaFor(place);
      if (area) known.delete(nameOf(area));
    },
  };
}
