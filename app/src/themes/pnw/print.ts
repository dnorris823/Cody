// Prints the pictures. Each layer is one image, and this file gives it the inks for the
// hour. It runs on the phone, when a page opens and when the light changes.
//
// A layer keeps its own grain. Only the color under the grain moves: `art` is the average
// color of the pictures at five lightnesses, and each phase says what those five become.
// `keep` is how much of a spot's own color stays, such as moss, bark or a red funnel.

import type { Mode } from "../../../shared/themes.ts";
import { type Air, CLEAR, landIn } from "./air.ts";
import {
  type Mix,
  NIGHT_PAGE,
  PHASES,
  type Phase,
  PLUM,
  type PnwTheme,
  plumAt,
  skyOf,
} from "./light.ts";
import { pressed } from "./press.ts";

const KNOTS = [0.2, 0.4, 0.6, 0.8, 0.95];
const list = (s: string) => s.split(" ").map((c) => `#${c}`);
interface Inks extends Record<Phase, string[]> {
  art: string[];
  keep: Record<Phase, number>;
}
const PRINT: Record<PnwTheme, Inks> = {
  rainier: {
    art: list("1d211d 43473d 7c7c6b b7b4a1 ebe3d0"),
    dawn: list("2f3b3b 5d6a64 a29183 debfa5 fbe8d4"),
    day: list("1c2a22 40503f 7c8168 bdb594 f4e8cd"),
    dusk: list("131e1a 35433a 7b604b cc9465 f7d4a2"),
    night: list("0a1416 1c2f31 3a5356 6c8789 bccac4"),
    keep: { dawn: 0.8, day: 1, dusk: 0.85, night: 0.45 },
  },
  "orcas-island": {
    art: list("191b19 434a47 787f7c b5b2a8 e8e0d0"),
    dawn: list("22303a 566772 9a98a0 dcc3b4 fae7d4"),
    day: list("15242b 3b5158 748483 beb698 f6ead0"),
    dusk: list("101f28 33434b 7c6b63 d5a061 fcd693"),
    night: list("081219 172c3a 335062 6a8796 c2cfcc"),
    keep: { dawn: 0.8, day: 1, dusk: 0.8, night: 0.45 },
  },
  bainbridge: {
    art: list("1b2625 3c514f 747b6c b7a68c eee0c5"),
    dawn: list("1e3a3e 4f7175 9a9590 dcb9a0 fae4cd"),
    day: list("102a2c 325759 6f867f c0b08f f6e8cb"),
    dusk: list("0a2226 224a51 7b6557 d2905d f9d29d"),
    night: list("061418 11303b 2d515b 5f8080 b6c4b9"),
    keep: { dawn: 0.85, day: 1, dusk: 0.9, night: 0.5 },
  },
};

type Lab = [number, number, number];
const linear = Float32Array.from({ length: 256 }, (_, v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
function lab(r: number, g: number, b: number): Lab {
  const [x, y, z] = [linear[r] ?? 0, linear[g] ?? 0, linear[b] ?? 0];
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
const ofHex = (hex: string): Lab => {
  const part = (n: number) => Number.parseInt(hex.slice(n, n + 2), 16);
  return lab(part(1), part(3), part(5));
};
const byte = (c: number) =>
  255 * (c <= 0.0031308 ? 12.92 * Math.max(0, c) : 1.055 * Math.min(1, c) ** (1 / 2.4) - 0.055);

/** The color of a run of five inks at lightness `light`. */
function at(inks: Lab[], light: number): Lab {
  let k = 1;
  while (k < 4 && light > (KNOTS[k] as number)) k++;
  const [from, to] = [KNOTS[k - 1] as number, KNOTS[k] as number];
  const t = Math.min(1.25, Math.max(-0.6, (light - from) / (to - from)));
  const [a, b] = [inks[k - 1] as Lab, inks[k] as Lab];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** The chip blends between two colors of the table, so it needs fewer of them. */
export const PRESS_STEPS = 16;

interface Table {
  /** `steps` each of red, green and blue, and what every one becomes. */
  out: Float32Array;
  /** How much of the difference between two near colors stays. */
  gain: number;
}
export function table(
  theme: PnwTheme,
  mode: Mode,
  mix: Mix,
  { steps = 32, air = CLEAR }: { steps?: number; air?: Air } = {},
): Table {
  const p = PRINT[theme];
  const from = p.art.map(ofHex);
  const on = PHASES.filter((n) => mix[n] > 0.004).map((n) => ({
    much: mix[n],
    inks: p[n].map(ofHex),
    keep: p.keep[n],
  }));
  // Before the dark page goes under it, as every ink here is.
  const horizon = ofHex(skyOf(theme, "light", mix, air)[1]);
  const under = mode === "dark" ? ofHex(NIGHT_PAGE[theme]) : null;
  const plum = plumAt(mix) * 0.7;
  const [pa, pb] = [PLUM[theme][0] * plum, PLUM[theme][1] * plum];
  const out = new Float32Array(steps ** 3 * 3);
  const step = 256 / steps;
  let i = 0;
  for (let r = step / 2; r < 256; r += step) {
    for (let g = step / 2; g < 256; g += step) {
      for (let b = step / 2; b < 256; b += step) {
        const c = lab(r, g, b);
        const plain = at(from, c[0]);
        let to: Lab = [0, pa, pb];
        for (const { much, inks, keep } of on) {
          const a = at(inks, c[0]);
          for (const n of [0, 1, 2] as const) to[n] += much * (a[n] + (c[n] - plain[n]) * keep);
        }
        if (air !== CLEAR) to = landIn(to, air, horizon);
        if (under) for (const n of [0, 1, 2] as const) to[n] = to[n] * 0.84 + under[n] * 0.16;
        const l = (to[0] + 0.3963377774 * to[1] + 0.2158037573 * to[2]) ** 3;
        const m = (to[0] - 0.1055613458 * to[1] - 0.0638541728 * to[2]) ** 3;
        const s = (to[0] - 0.0894841775 * to[1] - 1.291485548 * to[2]) ** 3;
        out[i++] = byte(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
        out[i++] = byte(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
        out[i++] = byte(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
      }
    }
  }
  return { out, gain: on.reduce((t, { much, keep }) => t + much * keep, 0) };
}

/** Changes the pixels in place. Clear pixels stay clear. */
export function recolor(d: Uint8ClampedArray, { out, gain }: Table): void {
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const [r, g, b] = [d[i] as number, d[i + 1] as number, d[i + 2] as number];
    const k = ((r >> 3) * 1024 + (g >> 3) * 32 + (b >> 3)) * 3;
    d[i] = (out[k] as number) + ((r & 7) - 4) * gain;
    d[i + 1] = (out[k + 1] as number) + ((g & 7) - 4) * gain;
    d[i + 2] = (out[k + 2] as number) + ((b & 7) - 4) * gain;
  }
}

// ---------------------------------------------------------------- the images

// Every picture but the smallest, which the build puts inside the CSS.
const FILES = import.meta.glob<string>(["./art/*.webp", "!./art/*-{ink,edge,cut}.webp"], {
  eager: true,
  query: "?url",
  import: "default",
});
const urlOf = (art: string) => FILES[`./art/${art}.webp`];

type Picture = HTMLImageElement | ImageBitmap;
/** Unpacks a picture beside the page's own work. Without this the page stops for it. */
const RAW: ImageBitmapOptions = { premultiplyAlpha: "none", colorSpaceConversion: "none" };
const unpack = async (image: HTMLImageElement): Promise<Picture> => {
  await image.decode();
  if (typeof createImageBitmap === "undefined") return image;
  return createImageBitmap(image, RAW).catch(() => image);
};

const loaded = new Map<string, Promise<Picture>>();
function load(art: string): Promise<Picture> {
  const known = loaded.get(art);
  if (known) return known;
  const image = new Image();
  image.src = urlOf(art) ?? "";
  const ready = unpack(image);
  // Tried again the next time it is asked for, once Cody can be reached.
  ready.catch(() => loaded.delete(art));
  loaded.set(art, ready);
  return ready;
}
const LETTER: Record<PnwTheme, string> = { rainier: "r", "orcas-island": "o", bainbridge: "b" };
/** The sun behind the chat button and the soft edge of a picture. All three use them. */
const SHARED = ["sun", "fade"];
const AT_SEA = ["gull", "isles"];
/**
 * Fetches every picture of one theme, the CSS's too. A finished evening then has its
 * picture when the connection is gone by the time the last chore is done.
 */
export function loadAll(theme: PnwTheme): void {
  for (const file of Object.keys(FILES)) {
    const art = file.slice("./art/".length, -".webp".length);
    const mine = art.startsWith(`${LETTER[theme]}-`);
    const shared = SHARED.includes(art) || (theme !== "rainier" && AT_SEA.includes(art));
    if (mine || shared) load(art).catch(() => {});
  }
}

let last: { key: string; table: Table } | null = null;
const STILL: Record<Mode, Mix> = {
  light: { dawn: 0, day: 1, dusk: 0, night: 0 },
  dark: { dawn: 0, day: 0.35, dusk: 0.15, night: 0.5 },
};

/** The inks each canvas has or is getting, and whether that worked. */
const printing = new WeakMap<HTMLCanvasElement, { key: string; done: Promise<boolean> }>();

/**
 * Gives back the memory of every picture inside `root`, before it leaves the page. A browser
 * may keep a canvas that is gone for a long time, and a scene is 5 MB of them.
 */
export function wipe(root: ParentNode): void {
  for (const c of root.querySelectorAll<HTMLCanvasElement>("canvas[data-art]")) {
    printing.delete(c);
    c.width = 0;
    c.height = 0;
  }
}

/**
 * Prints every `<canvas data-art="name">` inside `root`. A canvas that already has these
 * inks is left alone. `data-still` layers don't follow the clock: they sit on the page, far
 * from the sky. `data-plain` ones keep their own colors.
 *
 * `air` is the weather. True once every layer is printed and the soft edge under them is here. False when Cody
 * couldn't be reached for one.
 */
export async function print(
  root: ParentNode,
  theme: PnwTheme,
  mode: Mode,
  mix: Mix,
  air: Air = CLEAR,
): Promise<boolean> {
  // The CSS draws these two. A scene without them would end in a hard line.
  const going = SHARED.map((art) =>
    load(art).then(
      () => true,
      () => false,
    ),
  );
  const now = { ...mix };
  for (const p of PHASES) now[p] = Math.round(mix[p] * 24) / 24;
  for (const c of root.querySelectorAll<HTMLCanvasElement>("canvas[data-art]")) {
    const still = "still" in c.dataset;
    const inks = still ? STILL[mode] : now;
    const look = { steps: PRESS_STEPS, air: still ? CLEAR : air };
    const key = `${theme} ${mode} ${[...PHASES.map((p) => inks[p]), ...Object.values(look.air)].map((v) => v.toFixed(2)).join()}`;
    const started = printing.get(c);
    if (started?.key === key) {
      going.push(started.done);
      continue;
    }
    const one = load(c.dataset.art ?? "").then(
      (image) => {
        if (printing.get(c)?.key !== key) return true;
        const [a = 0, b = 1] = (c.dataset.cut ?? "0,1").split(",").map(Number);
        const w = Math.round(image.width * (b - a));
        if (c.width !== w || c.height !== image.height) {
          c.width = w;
          c.height = image.height;
        }
        const g = c.getContext("2d");
        if (!g) return false;
        const plain = "plain" in c.dataset;
        const out = () => table(theme, mode, inks, look).out;
        if (!plain && pressed(g, image, [a, b], { key, steps: PRESS_STEPS, out })) return true;
        g.clearRect(0, 0, c.width, c.height);
        g.drawImage(image, -Math.round(image.width * a), 0);
        if (plain) return true;
        if (last?.key !== key) last = { key, table: table(theme, mode, inks, { air: look.air }) };
        const pixels = g.getImageData(0, 0, c.width, c.height);
        recolor(pixels.data, last.table);
        g.putImageData(pixels, 0, 0);
        return true;
      },
      () => {
        // Not reachable. The next call tries again.
        if (printing.get(c)?.key === key) printing.delete(c);
        return false;
      },
    );
    printing.set(c, { key, done: one });
    going.push(one);
  }
  return (await Promise.all(going)).every(Boolean);
}
