// Prints the pictures. Each layer is one image, and this file gives it the inks for the
// hour. It runs on the phone, when a page opens and when the light changes.
//
// A layer keeps its own grain. Only the color under the grain moves: `art` is the average
// color of the pictures at five lightnesses, and each phase says what those five become.
// `keep` is how much of a spot's own color stays, such as moss, bark or a red funnel.

import { PHASES, PLUM, plumAt } from "./light.ts";

const KNOTS = [0.2, 0.4, 0.6, 0.8, 0.95];
const list = (s) => s.split(" ").map((c) => `#${c}`);
export const PRINT = {
  rainier: {
    art: list("1d211d 43473d 7c7c6b b7b4a1 ebe3d0"),
    dawn: list("2f3b3b 5d6a64 a29183 debfa5 fbe8d4"), day: list("1c2a22 40503f 7c8168 bdb594 f4e8cd"),
    dusk: list("131e1a 35433a 7b604b cc9465 f7d4a2"), night: list("0a1416 1c2f31 3a5356 6c8789 bccac4"),
    keep: { dawn: 0.8, day: 1, dusk: 0.85, night: 0.45 },
  },
  "orcas-island": {
    art: list("191b19 434a47 787f7c b5b2a8 e8e0d0"),
    dawn: list("22303a 566772 9a98a0 dcc3b4 fae7d4"), day: list("15242b 3b5158 748483 beb698 f6ead0"),
    dusk: list("101f28 33434b 7c6b63 d5a061 fcd693"), night: list("081219 172c3a 335062 6a8796 c2cfcc"),
    keep: { dawn: 0.8, day: 1, dusk: 0.8, night: 0.45 },
  },
  bainbridge: {
    art: list("1b2625 3c514f 747b6c b7a68c eee0c5"),
    dawn: list("1e3a3e 4f7175 9a9590 dcb9a0 fae4cd"), day: list("102a2c 325759 6f867f c0b08f f6e8cb"),
    dusk: list("0a2226 224a51 7b6557 d2905d f9d29d"), night: list("061418 11303b 2d515b 5f8080 b6c4b9"),
    keep: { dawn: 0.85, day: 1, dusk: 0.9, night: 0.5 },
  },
};

const linear = Float32Array.from({ length: 256 }, (_, v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const lab = (r, g, b) => {
  const [x, y, z] = [linear[r], linear[g], linear[b]];
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const ofHex = (h) => lab(Number.parseInt(h.slice(1, 3), 16), Number.parseInt(h.slice(3, 5), 16), Number.parseInt(h.slice(5, 7), 16));
const byte = (c) => 255 * (c <= 0.0031308 ? 12.92 * Math.max(0, c) : 1.055 * Math.min(1, c) ** (1 / 2.4) - 0.055);
/** The color of a run of five inks at lightness `L`. */
const at = (inks, L) => {
  let k = 1;
  while (k < 4 && L > KNOTS[k]) k++;
  const t = Math.min(1.25, Math.max(-0.6, (L - KNOTS[k - 1]) / (KNOTS[k] - KNOTS[k - 1])));
  return inks[k - 1].map((v, n) => v + (inks[k][n] - v) * t);
};

/** 32 steps of red, green and blue, and what each becomes in this light. */
function table(theme, mix, paper) {
  const p = PRINT[theme];
  const from = p.art.map(ofHex);
  const on = PHASES.filter((n) => mix[n] > 0.004).map((n) => [mix[n], p[n].map(ofHex), p.keep[n]]);
  const under = paper ? ofHex(paper) : null;
  const plum = plumAt(mix);
  const [pa, pb] = PLUM[theme].map((v) => v * plum * 0.7);
  const out = new Float32Array(32 * 32 * 32 * 3);
  let i = 0;
  for (let r = 4; r < 256; r += 8) for (let g = 4; g < 256; g += 8) for (let b = 4; b < 256; b += 8) {
    const c = lab(r, g, b);
    const plain = at(from, c[0]);
    const to = [0, pa, pb];
    for (const [much, inks, keep] of on) { const a = at(inks, c[0]); for (let n = 0; n < 3; n++) to[n] += much * (a[n] + (c[n] - plain[n]) * keep); }
    if (under) for (let n = 0; n < 3; n++) to[n] = to[n] * 0.84 + under[n] * 0.16;
    const l = (to[0] + 0.3963377774 * to[1] + 0.2158037573 * to[2]) ** 3;
    const m = (to[0] - 0.1055613458 * to[1] - 0.0638541728 * to[2]) ** 3;
    const s = (to[0] - 0.0894841775 * to[1] - 1.291485548 * to[2]) ** 3;
    out[i++] = byte(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
    out[i++] = byte(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
    out[i++] = byte(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  }
  return { out, gain: on.reduce((t, [much, , keep]) => t + much * keep, 0) };
}

const loaded = new Map();
const load = (url) => { if (!loaded.has(url)) { const im = new Image(); im.src = url; loaded.set(url, im.decode().then(() => im)); } return loaded.get(url); };
let last = { key: "", table: null };

/**
 * Prints every `<canvas data-art="name">` inside `root`. `urls` says where each image is.
 * A canvas that already has these inks is left alone. `data-still` layers don't follow the
 * clock: they sit on the page, far from the sky. The promise is kept once all are printed.
 */
export function print(root, urls, { theme, mode, mix, paper }) {
  const steps = Object.fromEntries(PHASES.map((p) => [p, Math.round(mix[p] * 24) / 24]));
  const still = mode === "dark" ? { dawn: 0, day: 0.35, dusk: 0.15, night: 0.5 } : { dawn: 0, day: 1, dusk: 0, night: 0 };
  const going = [];
  for (const c of root.querySelectorAll("canvas[data-art]")) {
    const inks = "still" in c.dataset ? still : steps;
    const key = `${theme}${mode}${PHASES.map((p) => inks[p].toFixed(2)).join()}`;
    if (c.dataset.liveInks === key) continue;
    c.dataset.liveInks = key;
    going.push(load(urls[c.dataset.art]).then((im) => {
      if (c.dataset.liveInks !== key) return;
      if (last.key !== key) last = { key, table: table(theme, inks, mode === "dark" ? paper : null) };
      const { out, gain } = last.table;
      const [a, b] = (c.dataset.cut ?? "0,1").split(",").map(Number);
      const w = Math.round(im.naturalWidth * (b - a));
      if (c.width !== w || c.height !== im.naturalHeight) { c.width = w; c.height = im.naturalHeight; }
      const g = c.getContext("2d", { willReadFrequently: true });
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(im, -Math.round(im.naturalWidth * a), 0);
      if ("plain" in c.dataset) return;
      const px = g.getImageData(0, 0, c.width, c.height);
      const d = px.data;
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        const [r, gg, bb] = [d[i], d[i + 1], d[i + 2]];
        const k = ((r >> 3) * 1024 + (gg >> 3) * 32 + (bb >> 3)) * 3;
        d[i] = out[k] + ((r & 7) - 4) * gain; d[i + 1] = out[k + 1] + ((gg & 7) - 4) * gain; d[i + 2] = out[k + 2] + ((bb & 7) - 4) * gain;
      }
      g.putImageData(px, 0, 0);
    }));
  }
  return Promise.all(going);
}
