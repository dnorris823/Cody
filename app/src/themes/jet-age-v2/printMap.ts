// Prints the map for the globe: seas, coasts, countries and their names. It is
// drawn once on a plain canvas and wrapped round the sphere as its texture.

import type { Inks } from "./inks.ts";
import {
  angle,
  type Country,
  type Land,
  lonLat,
  RAD,
  slerp,
  TAU,
  travel,
  type Vec,
  vec,
  type World,
} from "./world.ts";

export const wrapLon = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));

export const landInk = (ink: Inks, country: Pick<Country, "islands" | "index">): string =>
  country.islands ? ink.islands : (ink.land[country.index % ink.land.length] as string);

/** Prints the map: seas, coasts, countries and their names. */
export function printMap(world: World, ink: Inks, width: number): HTMLCanvasElement {
  const W = width;
  const H = width / 2;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d") as CanvasRenderingContext2D;
  const k = W / TAU;
  c.fillStyle = ink.sea;
  c.fillRect(0, 0, W, H);

  const trace = ({ centre: at, coast }: Land, grow: number) => {
    const pts = coast.map((p) => travel(at, p.b, p.d + grow));
    c.beginPath();
    const [base] = lonLat(at);
    const put = (v: Vec, first: boolean) => {
      const [lon, lat] = lonLat(v);
      const x = (base + wrapLon(lon - base) + Math.PI) * k;
      const y = (Math.PI / 2 - lat) * k;
      if (first) c.moveTo(x, y);
      else c.lineTo(x, y);
    };
    pts.forEach((v, i) => {
      if (i === 0) put(v, true);
      const next = pts[(i + 1) % pts.length] as Vec;
      for (let s = 1; s <= 5; s++) put(slerp(v, next, s / 5), false);
    });
    c.closePath();
  };
  /** Three times, so land that crosses the edge of the sheet shows at both ends. */
  const everywhere = (draw: () => void) => {
    for (const dx of [-W, 0, W]) {
      c.save();
      c.translate(dx, 0);
      draw();
      c.restore();
    }
  };

  // The graticule, every 15 degrees.
  c.strokeStyle = ink.grid;
  c.lineWidth = W / 2400;
  for (let i = 0; i < 24; i++) {
    c.beginPath();
    c.moveTo((i * W) / 24, H * 0.06);
    c.lineTo((i * W) / 24, H * 0.94);
    c.stroke();
  }
  for (let i = 1; i < 12; i++) {
    c.beginPath();
    c.moveTo(0, (i * H) / 12);
    c.lineTo(W, (i * H) / 12);
    c.stroke();
  }

  const lands = world.countries.flatMap((n) => n.lands.map((l) => ({ ...l, country: n })));
  everywhere(() => {
    for (const [grow, tone] of [
      [0.075, ink.shoal[2]],
      [0.048, ink.shoal[1]],
      [0.022, ink.shoal[0]],
    ] as const) {
      c.fillStyle = tone;
      for (const l of lands) {
        trace(l, grow);
        c.fill();
      }
    }
    for (const l of lands) {
      c.fillStyle = landInk(ink, l.country);
      trace(l, 0);
      c.fill();
    }
  });

  /** Lettering set along a parallel, undistorted where it sits. */
  const letter = (
    text: string,
    [lon, lat]: readonly [number, number],
    size: number,
    track: number,
    font: string,
    colour: string,
    slope = 0,
  ) => {
    c.font = font.replace("SIZE", `${size * k}px`);
    c.fillStyle = colour;
    c.textBaseline = "middle";
    c.textAlign = "left";
    const widths = [...text].map((ch) => c.measureText(ch).width / k + track);
    let at = -widths.reduce((s, w) => s + w, -track) / 2;
    [...text].forEach((ch, i) => {
      const wide = widths[i] as number;
      const y = lat + slope * at;
      const x = lon + (at + (wide - track) / 2) / Math.cos(y);
      for (const dx of [-W, 0, W]) {
        c.save();
        c.translate((x + Math.PI) * k + dx, (Math.PI / 2 - y) * k);
        c.scale(1 / Math.cos(y), 1);
        c.rotate(-slope);
        c.fillText(ch, (-(wide - track) * k) / 2, 0);
        c.restore();
      }
      at += wide;
    });
  };

  for (const n of world.countries) {
    if (n.islands) continue;
    const size = Math.min(0.1, (n.size * 1.25) / (n.name.length * 0.82));
    letter(
      n.name,
      lonLat(n.centre),
      size,
      size * 0.16,
      "SIZE 'Special Gothic Expanded One'",
      ink.name[n.index % ink.name.length] as string,
    );
  }

  // Seas, named in the gaps the countries leave.
  const seas = ["Sea of Odd Socks", "Crumb Ocean", "Gulf of Small Shoes", "Nap Sea"];
  const taken: Vec[] = [];
  for (const name of seas) {
    let best: Vec | null = null;
    let far = 0;
    for (let lat = -46; lat <= 46; lat += 4) {
      for (let lon = -180; lon < 180; lon += 6) {
        const v = vec(lon * RAD, lat * RAD);
        const d = Math.min(
          ...lands.map((l) => angle(v, l.centre) - Math.max(...l.coast.map((p) => p.d)) * 0.92),
          ...taken.map((t) => angle(v, t) - 0.35),
        );
        if (d > far) {
          far = d;
          best = v;
        }
      }
    }
    if (!best || far < 0.1) break;
    taken.push(best);
    letter(
      name,
      lonLat(best),
      0.052,
      0.014,
      "500 SIZE 'Special Gothic Variable'",
      ink.seaName,
      0.18,
    );
  }
  return cv;
}
