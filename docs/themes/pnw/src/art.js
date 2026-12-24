// The pictures of the three themes: the scene at the top, the line of seven days, the
// edges of bars and sheets, the checks, and the moment a chore is done. Everything is
// drawn here from numbers. Colors are named, so light.ts can change them by the hour.
//
// Each thing that moves is a box of its own with a picture inside, and only the box's
// transform or opacity changes. Chrome moves a box without any work on the page. It does
// not do that for an <svg>, so never animate the picture itself.

import { bank, bird, broken, cloud, ferry, fir, firs, glints, ground, kelp, lighthouse, mountain, orcaFin, orcaLeap, pilings, poly, random, ridge, salmon, sprig } from "./draw.ts";

const f = (v) => Math.round(v * 10) / 10;
const ink = (n) => `var(--s-${n})`;
const boxed = (picture, cls) => (cls ? `<div class="ly ${cls}">${picture}</div>` : picture);
const layer = (w, h, body, cls = "") => boxed(`<svg class="ly" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${body}</svg>`, cls);
/** One bird, and one pod of three orcas that each come up in their own time. */
const flight = (size) => `<div class="ly fly"><b><svg viewBox="-10 -6 20 12" aria-hidden="true">${bird(size)}</svg></b></div>`;
const pod = (cls = "") => `<div class="ly pod ${cls}"><b>${[[30, 1.150], [22, 0.75], [15, 0.55]].map(([size, tall], k) => `<i class="o${k + 1}"><svg viewBox="0 0 32 22" aria-hidden="true">${orcaFin(1, 21, size, tall)}</svg></i>`).join("")}</b></div>`;
const rect = (x, y, w, h, fill) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${ink(fill)}"/>`;

/** Heaped cloud, the way it stands over the Olympics: round on top, flat below. */
export function heap(x, y, w, h, seed, top = "cloud", under = "cloud2") {
  const r = random(seed);
  const n = Math.max(7, Math.round(w / (h * 0.26)));
  const puffs = Array.from({ length: n }, (_, k) => {
    const t = (k + 0.5) / n;
    const tall = Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.12)) ** 0.8 * (0.66 + r() * 0.42);
    return [x + w * (0.06 + t * 0.88), Math.max(0.2, tall) * h];
  });
  // One outline that goes over the top of every puff, and flat along the bottom.
  const outline = (lift, shrink, lean) => {
    let d = `M${f(x)} ${f(y)}`;
    puffs.forEach(([px, ph]) => {
      const rad = Math.max(w / n, ph * 0.36) * shrink;
      d += `L${f(px - rad + lean)} ${f(y - ph * 0.62 - lift)}a${f(rad)} ${f(rad)} 0 0 1 ${f(rad * 2)} 0`;
    });
    return `${d}L${f(x + w)} ${f(y)}q${f(w * 0.1)} ${f(-h * 0.03)} ${f(w * 0.2)} 0q${f(-w * 0.3)} ${f(h * 0.08)} ${f(-w * 0.7)} ${f(h * 0.03)}t${f(-w * 0.62)} ${f(-h * 0.03)}z`;
  };
  return `<path d="${outline(h * 0.06, 1, 0)}" fill="${ink(under)}"/><path d="${outline(h * 0.02, 0.84, -h * 0.07)}" fill="${ink(top)}" transform="translate(0 ${f(-h * 0.05)})"/>`;
}
/** Rock at the water: rounded slabs with a lit top. */
function rocks(x, y, w, h, seed, dir = 1) {
  const r = random(seed);
  let out = "";
  for (let k = 0; k < 5; k++) {
    const t = k / 5;
    const rw = w * (0.5 - t * 0.2);
    const rh = h * (1 - t * 0.72);
    const rx = x + dir * w * t * 0.95 - (dir < 0 ? rw : 0);
    out += `<path d="M${f(rx)} ${f(y)}q${f(rw * 0.1)} ${f(-rh * (0.9 + r() * 0.2))} ${f(rw * 0.42)} ${f(-rh)}t${f(rw * 0.58)} ${f(rh)}z" fill="${ink(k % 2 ? "near" : "front")}"/>`;
  }
  return out;
}

// ------------------------------------------------------------ the scene at the top

/** Rainier's own shape: broad, with a rounded top and a shoulder on the left. */
const tahoma = (cx, base, w, h) => [[cx - w * 0.5, base], [cx - w * 0.3, base - h * 0.36], [cx - w * 0.17, base - h * 0.72], [cx - w * 0.1, base - h * 0.78], [cx - w * 0.05, base - h * 0.96], [cx + w * 0.015, base - h], [cx + w * 0.07, base - h * 0.93], [cx + w * 0.16, base - h * 0.66], [cx + w * 0.23, base - h * 0.58], [cx + w * 0.34, base - h * 0.3], [cx + w * 0.55, base]];
const edge = (w, h, points, cls = "") => boxed(`<svg class="ly edge" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${points}" fill="var(--page)"/></svg>`, cls);
const swell = (w, y, h, amp, len) => {
  let d = `M${-len} ${h}V${y}`;
  for (let x = -len; x < w + len; x += len) d += `q${len / 4} ${-amp} ${len / 2} 0t${len / 2} 0`;
  return `${d}V${h}Z`;
};

const SCENES = {
  wonderland(w, h) {
    const wide = w > 700;
    const cx = wide ? w * 0.64 : w * 0.69;
    const mw = wide ? 520 : 300;
    const base = h * 0.8;
    const line = broken([[-10, h * 0.93], [w * 0.2, h * 0.86], [w * 0.42, h * 0.95], [w * 0.62, h * 0.88], [w * 0.8, h * 0.96], [w + 10, h * 0.87]], 5, 0.07, 3);
    return [
      layer(w, h, rect(0, 0, w, h, "sky") + bank(h * 0.4, h, w, 4)),
      `<div class="ly disc" style="--r:${wide ? 0.34 : 0.31}"><i></i></div>`,
      layer(w, h, cloud(w * 0.42, h * 0.2, w * 0.2, h * 0.09, 11) + cloud(w * 0.8, h * 0.36, w * 0.26, h * 0.1, 21), "drift a"),
      layer(w, h, mountain(tahoma(cx, base + 8, mw, h * 0.66), 9, h, h * 0.55)),
      layer(w, h, cloud(cx - mw * 0.36, h * 0.56, mw * 0.36, h * 0.07, 33) + cloud(w * 0.06, h * 0.52, w * 0.18, h * 0.07, 14, "cloud2"), "drift b"),
      layer(w, h, ridge([[-10, h * 0.72], [w * 0.16, h * 0.62], [w * 0.34, h * 0.73], [w * 0.52, h * 0.68], [w * 0.75, h * 0.75], [w + 10, h * 0.62]], 3, h, "far", 0.08) + ridge([[-10, h * 0.74], [w * 0.2, h * 0.8], [w * 0.4, h * 0.74], [w * 0.7, h * 0.84], [w + 10, h * 0.73]], 8, h, "mid", 0.07)),
      layer(w, h, `<path d="M-60 ${f(h * 0.86)}Q${f(w * 0.25)} ${f(h * 0.7)} ${f(w * 0.55)} ${f(h * 0.8)}T${f(w + 60)} ${f(h * 0.78)}V${f(h * 0.88)}H-60Z" fill="${ink("mist")}" opacity=".5"/>`, "drift c"),
      layer(w, h, firs(-4, w + 6, (x) => h * (0.92 + 0.03 * Math.sin(x / 47)), 8, 21, 6, "near", 0.26)),
      layer(w, h, fir(w - 22, h + 4, h * 0.86, 71) + fir(w - 50, h + 4, h * 0.6, 72) + fir(w - 4, h + 4, h * 0.66, 73) + (wide ? fir(w * 0.31, h + 4, h * 0.44, 74) + fir(w * 0.325, h + 4, h * 0.3, 75) : "") + firs(-4, w * 0.99, h * 1.02, 6, 15, 26, "front", 0.34)),
      flight(18),
      edge(w, h, `M${line.map(([x, y]) => `${f(x)} ${f(y + h * 0.045)}`).join("L")}V${h + 1}H-10Z`),
    ].join("");
  },
  "haro-strait"(w, h) {
    const wide = w > 700;
    const sea = h * 0.66;
    const px = wide ? w * 0.76 : w * 0.8;
    return [
      layer(w, h, rect(0, 0, w, h, "sky") + bank(h * 0.36, h, w, 9)),
      `<div class="ly disc" style="--r:.2"><i></i></div>`,
      layer(w, h, heap(wide ? w * 0.5 : w * 0.56, h * 0.42, w * (wide ? 0.18 : 0.3), h * 0.32, 5) + cloud(w * 0.86, h * 0.2, w * 0.2, h * 0.08, 18, "cloud2"), "drift a"),
      layer(w, h, mountain([[w * 0.34, sea], [w * 0.4, sea - h * 0.1], [w * 0.47, sea - h * 0.24], [w * 0.53, sea - h * 0.12], [w * 0.6, sea - h * 0.3], [w * 0.68, sea - h * 0.16], [w * 0.76, sea - h * 0.27], [w * 0.85, sea - h * 0.13], [w + 10, sea]], 31, sea, sea - h * 0.16) + ridge([[-10, sea - h * 0.05], [w * 0.14, sea - h * 0.16], [w * 0.3, sea - h * 0.06], [w * 0.5, sea - h * 0.12], [w * 0.7, sea - h * 0.05], [w + 10, sea - h * 0.13]], 12, sea, "far", 0.08) + ridge([[-10, sea - h * 0.1], [w * 0.12, sea - h * 0.04], [w * 0.3, sea], [w * 0.31, sea]], 15, sea, "mid", 0.07)),
      layer(w, h, rect(0, sea, w, h, "water") + `<path d="M0 ${f(h * 0.82)}q${f(w * 0.25)} ${f(-h * 0.04)} ${f(w * 0.5)} 0t${f(w * 0.5)} 0V${h}H0Z" fill="${ink("water2")}"/>` + firs(w * 0.4, w * 0.54, (x) => sea - 2 + 0.002 * (x - w * 0.47) ** 2 / (wide ? 4 : 1), 4, 10, 8, "near", 0.4) + `<path d="M${f(w * 0.38)} ${f(sea + 1)}q${f(w * 0.08)} ${f(-h * 0.055)} ${f(w * 0.18)} 0z" fill="${ink("near")}"/>`),
      layer(w, h, glints(0, w, sea + h * 0.03, h * 0.94, wide ? 60 : 26, 40, "glint"), "shimmer a"),
      layer(w, h, glints(0, w, sea + h * 0.03, h * 0.94, wide ? 50 : 22, 77, "cloud"), "shimmer b"),
      pod(),
      layer(w, h, rocks(w + 6, h * 0.93, wide ? 260 : 130, h * 0.3, 14, -1) + fir(w - 12, h * 0.76, h * 0.62, 51) + fir(w - 32, h * 0.77, h * 0.44, 52) + fir(w - 2, h * 0.76, h * 0.5, 53) + lighthouse(wide ? px + 130 : px + 22, h * 0.76, h * 0.36)),
      `<div class="ly lamp" style="--lx:${f(((wide ? px + 130 : px + 22) / w) * 100)}%"><i></i></div>`,
      flight(16),
      edge(w * 1.5, h, swell(w * 1.5, h * 0.94, h + 1, h * 0.035, 64), "sway"),
    ].join("");
  },
  "rich-passage"(w, h) {
    const wide = w > 700;
    const sea = h * 0.7;
    const streak = (x, y, sw, sh) => `<path d="M${f(x)} ${f(y)}q${f(sw * 0.2)} ${f(-sh)} ${f(sw * 0.44)} ${f(-sh * 0.7)}t${f(sw * 0.3)} ${f(-sh * 0.3)}l${f(sw * 0.26)} ${f(sh * 0.2)}l${f(-sw * 0.2)} ${f(sh * 0.36)}l${f(sw * 0.12)} ${f(sh * 0.2)}q${f(-sw * 0.4)} ${f(sh * 0.1)} ${f(-sw * 0.56)} ${f(sh * 0.36)}z" fill="${ink("streak")}"/>`;
    const peaks = wide
      ? [[w * 0.36, sea], [w * 0.42, sea - h * 0.2], [w * 0.46, sea - h * 0.12], [w * 0.52, sea - h * 0.34], [w * 0.56, sea - h * 0.2], [w * 0.61, sea - h * 0.47], [w * 0.67, sea - h * 0.2], [w * 0.72, sea - h * 0.36], [w * 0.77, sea - h * 0.17], [w * 0.83, sea - h * 0.31], [w * 0.9, sea - h * 0.12], [w + 10, sea]]
      : [[w * 0.3, sea], [w * 0.4, sea - h * 0.2], [w * 0.46, sea - h * 0.13], [w * 0.57, sea - h * 0.42], [w * 0.66, sea - h * 0.17], [w * 0.74, sea - h * 0.32], [w * 0.82, sea - h * 0.14], [w * 0.92, sea - h * 0.27], [w + 20, sea]];
    return [
      layer(w, h, rect(0, 0, w, h, "sky") + bank(h * 0.51, h, w, 14)),
      `<div class="ly disc" style="--r:.17"><i></i></div>`,
      layer(w, h, streak(w * 0.6, h * 0.2, w * 0.38, h * 0.14) + streak(w * 0.48, h * 0.1, w * 0.2, h * 0.07), "drift a"),
      layer(w, h, heap(w * (wide ? 0.36 : 0.5), h * 0.54, w * (wide ? 0.13 : 0.2), h * 0.24, 23) + heap(w * 0.82, h * 0.5, w * (wide ? 0.12 : 0.22), h * 0.2, 31), "drift b"),
      layer(w, h, mountain(peaks, 41, sea, sea - h * 0.2) + ridge([[-10, sea - h * 0.03], [w * 0.16, sea - h * 0.12], [w * 0.34, sea - h * 0.05], [w * 0.55, sea - h * 0.1], [w * 0.8, sea - h * 0.03], [w + 10, sea - h * 0.12]], 17, sea, "mid", 0.07) + firs(-4, w * 0.34, (x) => sea + 1 - h * 0.02 * Math.sin(x / 60), 3, 8, 12, "near", 0.42)),
      layer(w, h, rect(0, sea, w, h, "water") + `<path d="M0 ${f(h * 0.86)}q${f(w * 0.25)} ${f(-h * 0.04)} ${f(w * 0.5)} 0t${f(w * 0.5)} 0V${h}H0Z" fill="${ink("water2")}"/>`),
      layer(w, h, glints(0, w, sea + h * 0.03, h * 0.95, wide ? 60 : 24, 19, "glint"), "shimmer a"),
      `<div class="ly boat"><b><svg viewBox="0 0 104 40" aria-hidden="true">${boat(2, 34, 100)}<path d="M-6 36q14 -3 30 0t40 0t40 0" stroke="${ink("glint")}" stroke-width="1.200" fill="none" opacity=".8"/></svg></b></div>`,
      layer(w, h, sprig(w + 8, h * 1.0, wide ? 92 : 62, 208, 5) + sprig(w + 4, h * 0.66, wide ? 66 : 44, 190, 9), "leafy"),
      flight(18),
      edge(w * 1.5, h, swell(w * 1.5, h * 0.955, h + 1, h * 0.028, 52), "sway"),
    ].join("");
  },
};
/** A double-ended ferry in two paints: a dark hull, and pale decks with their windows. */
function boat(x, y, w) {
  const u = w / 100;
  const p = (px, py) => `${f(x + px * u)} ${f(y - py * u)}`;
  const box = (a, b, lo, hi, lean = 0) => `M${p(a, lo)}L${p(a + lean, hi)}L${p(b - lean, hi)}L${p(b, lo)}Z`;
  const row = (a, b, lo, hi, n, gap = 0.2) => Array.from({ length: n }, (_, k) => { const c = (b - a) / n; return box(a + c * (k + gap), a + c * (k + 1 - gap), lo, hi); }).join("");
  return `<path fill="${ink("house")}" d="${box(3, 97, 5.5, 13, 1)}${box(9, 91, 13, 18.4, 1.5)}${box(16, 84, 18.4, 21, 1)}${box(17, 28, 21, 26.4, 1.2)}${box(72, 83, 21, 26.4, 1.2)}${box(43, 57, 21, 25, 1)}${box(22.200, 22.900, 26, 33)}${box(77.100, 77.800, 26, 33)}"/><path fill="${ink("hull")}" d="M${p(0, 7)}L${p(3, 0)}L${p(97, 0)}L${p(100, 7)}Z${box(44.500, 55.500, 25, 29, 0.8)}${box(16, 29, 26.400, 27.400)}${box(71, 84, 26.400, 27.400)}${box(8, 92, 18.200, 18.900)}"/><path fill="${ink("window")}" d="${row(7, 93, 8.400, 11.600, 17)}${row(12, 88, 14.400, 17, 21)}${row(18.500, 26.500, 22.400, 25, 4)}${row(73.500, 81.500, 22.400, 25, 4)}"/>`;
}
export const sceneFor = (theme, w, h) => SCENES[theme](w, h);

// ------------------------------------------------- the line between tonight and next

const LINE = 34;
const heights = (mins) => mins.map((m) => Math.min(1, m / 100));
/**
 * The seven days as land or water. `mins` is each day's minutes. A taller ridge, deeper
 * water or a longer queue of cars is a fuller day.
 */
const LINES = {
  wonderland(mins, w, tail) {
    const each = (w - tail) / 7;
    const h = heights(mins);
    const pts = [[-4, 27]];
    h.forEach((v, n) => {
      const x = each * (n + 0.5);
      pts.push([x - each * 0.28, 27 - v * 11], [x, 25 - v * 22], [x + each * 0.24, 27 - v * 12]);
      if (n < 6) pts.push([x + each * 0.5, 28 - Math.min(v, h[n + 1]) * 9]);
    });
    pts.push([w - tail * 0.4, 28], [w + 4, 22]);
    const top = broken(pts, 77, 0.09, 2);
    const caps = h.map((v, n) => {
      if (v < 0.55) return "";
      const x = each * (n + 0.5);
      const y = 25 - v * 22;
      return `<path d="M${f(x)} ${f(y - 0.4)}l${f(each * 0.09)} ${f(v * 4.4)}l-2 -1.200l-2.400 2.600l-2 -2.600l-2.600 1.800l${f(-each * 0.03)} -1z" fill="var(--onBand)"/>`;
    }).join("");
    const at = (x) => { for (let i = 1; i < top.length; i++) if (top[i][0] >= x) { const [ax, ay] = top[i - 1], [bx, by] = top[i]; return ay + ((by - ay) * (x - ax)) / (bx - ax || 1); } return 28; };
    let trees = "";
    const r = random(12);
    for (let x = 3; x < w; x += 5 + r() * 9) {
      const n = Math.min(6, Math.floor(x / each));
      if (h[n] > 0.5 && Math.abs(x / each - n - 0.5) < 0.24) continue;
      const th = 4 + r() * 5;
      const y = at(x) + 1;
      trees += `M${f(x)} ${f(y - th)}l${f(th * 0.26)} ${f(th)}h${f(-th * 0.52)}z`;
    }
    const trail = Array.from({ length: 57 }, (_, k) => { const x = (w * k) / 56; return `${f(x)} ${f(Math.min(33, at(x) + 5.500 + 1.200 * Math.sin(k * 1.700)))}`; }).join("L");
    return `<path d="M${top.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}V${LINE + 1}H-4Z${trees}" fill="var(--band)"/>${caps}<path d="M${trail}" fill="none" stroke="var(--bandSoft)" stroke-width="1.300" stroke-dasharray="4 3.200" stroke-linecap="round" opacity=".75"/>`;
  },
  "haro-strait"(mins, w, tail) {
    const each = (w - tail) / 7;
    const h = heights(mins);
    let wave = "M-2 12";
    for (let x = -2; x < w + 26; x += 26) wave += "q6.500 -3 13 0t13 0";
    const floor = (k) => {
      let d = "";
      let px = w + 4;
      let py = 13 + 6 * k;
      d += `L${f(px)} ${f(py)}`;
      for (let n = 6; n >= 0; n--) {
        const x = each * (n + 0.5);
        const y = 13 + (4 + h[n] * 17) * k;
        d += `C${f(px - each * 0.3)} ${f(py)} ${f(x + each * 0.3)} ${f(y)} ${f(x)} ${f(y)}`;
        px = x;
        py = y;
      }
      return `${d}L-4 ${f(13 + 5 * k)}V12Z`;
    };
    return `<path d="${wave}V${LINE + 1}H-2Z" fill="var(--band)"/><path d="${wave}V12${floor(1)}" fill="var(--bandLit)" opacity=".45"/><path d="${wave}V12${floor(0.55)}" fill="var(--bandLit)" opacity=".7"/>`;
  },
  "rich-passage"(mins, w, tail) {
    const each = (w - tail) / 7;
    let wave = "M-2 17";
    for (let x = -2; x < w + 20; x += 20) wave += "q5 -1.800 10 0t10 0";
    const stops = mins.map((_, n) => `<circle cx="${f(each * (n + 0.5))}" cy="21.500" r="2.300" fill="var(--band)" stroke="var(--onBand)" stroke-width="1.300"/>`).join("");
    const cars = mins.map((m, n) => {
      const count = Math.min(8, Math.max(m ? 1 : 0, Math.round(m / 15)));
      const x = each * (n + 0.5) - (count * 6 - 1.500) / 2;
      return Array.from({ length: count }, (_, k) => `<rect x="${f(x + k * 6)}" y="28" width="4.500" height="4.500" rx="1.200" fill="${k % 3 === 1 ? "var(--mark2)" : "var(--onBand)"}"/>`).join("");
    }).join("");
    return `<path d="${wave}V${LINE + 1}H-2Z" fill="var(--band)"/><path d="M0 21.500H${w}" stroke="var(--bandSoft)" stroke-width="1.300" stroke-dasharray="5 4"/>${stops}${cars}`;
  },
};
/** `tail` is the bit at the right end that belongs to no day. */
export const lineFor = (theme, mins, w, tail = 0) => `<svg class="lineart" viewBox="0 0 ${w} ${LINE}" preserveAspectRatio="none" aria-hidden="true">${LINES[theme](mins, w, tail)}</svg>`;
/** How far down the line a day's mark sits. The sun comes up from behind the ridge. */
export const markDrop = (theme, min) => (theme === "wonderland" ? 25 - Math.min(1, min / 100) * 22 - 18 : 0);
/** What marks the chosen day on the line. It travels when you pick another. */
export const markFor = {
  wonderland: `<svg viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="12" fill="var(--sun)"/></svg>`,
  "haro-strait": `<svg viewBox="0 0 30 14" aria-hidden="true"><g style="--s-orca:var(--fin);--s-saddle:var(--bandSoft)">${orcaFin(1, 14, 28, 0.9)}</g></svg>`,
  "rich-passage": `<svg viewBox="0 0 42 15" aria-hidden="true"><g style="--s-hull:var(--boat);--s-house:var(--boat);--s-window:var(--page)">${boat(1, 14.5, 40)}</g></svg>`,
};

// --------------------------------------------------------------- edges and small parts

/** The top edge of the bottom bar and of a sheet, one tile that repeats. */
export const edgeFor = {
  wonderland() {
    const r = random(3);
    let d = "M0 15";
    for (let x = 1; x < 236; ) {
      const t = 5 + r() * 9;
      const half = t * 0.3;
      const c = x + half;
      d += `H${f(x)}`;
      for (const [out, up] of [[1, 0.08], [0.5, 0.3], [0.74, 0.3], [0.34, 0.56], [0.48, 0.56], [0, 1]]) d += `L${f(c - half * out)} ${f(15 - t * up)}`;
      for (const [out, up] of [[0.48, 0.56], [0.34, 0.56], [0.74, 0.3], [0.5, 0.3], [1, 0.08]]) d += `L${f(c + half * out)} ${f(15 - t * up)}`;
      x += half * 2 + r() * 4.500;
      d += `V15`;
    }
    return `<svg class="edge-tile" viewBox="0 0 240 15" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="${d}H240V16H0Z" fill="currentColor"/></svg>`;
  },
  "haro-strait": () => `<svg class="edge-tile" viewBox="0 0 240 15" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M-10 10${"q10 -5.500 20 0t20 0".repeat(7)}V16H-10Z" fill="currentColor"/></svg>`,
  "rich-passage": () => `<svg class="edge-tile" viewBox="0 0 240 15" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M0 13${"q5 -2.600 10 0t10 0".repeat(12)}V16H0Z" fill="currentColor"/></svg>`,
};
/** The top edge of a sheet: a ridge, the waterline, or the stripe on a loading ramp. */
export const sheetEdgeFor = {
  wonderland: () => `<svg class="sheet-edge" viewBox="0 0 390 20" preserveAspectRatio="none" aria-hidden="true"><path d="M${broken([[0, 15], [48, 9], [96, 14], [150, 6], [188, 11], [236, 2], [290, 12], [340, 8], [390, 14]], 21, 0.12, 3).map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}V21H0Z" fill="var(--raised)"/></svg>`,
  "haro-strait": () => `<svg class="sheet-edge" viewBox="0 0 390 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 9q50 -11 98 0t98 0t98 0t98 0V21H0Z" fill="var(--raised)"/></svg>`,
  "rich-passage": () => `<svg class="sheet-edge" viewBox="0 0 390 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 8H390V21H0Z" fill="var(--raised)"/><path d="M0 8H390V14H0Z" fill="var(--band)"/><path d="${Array.from({ length: 21 }, (_, k) => `M${k * 20 - 8} 14l6 -6h9l-6 6z`).join("")}" fill="var(--sun)"/></svg>`,
};
/** The box you tick. */
export const checkFor = {
  wonderland: `<svg viewBox="0 0 30 30" aria-hidden="true"><circle class="sun" cx="15" cy="16" r="11"/><path class="box" d="M15 3.500 25.500 15 15 26.500 4.500 15Z"/><path class="tick" d="m10.500 15.200 3.200 3.300 6-7"/></svg>`,
  "haro-strait": `<svg viewBox="0 0 30 30" aria-hidden="true"><circle class="box" cx="15" cy="15" r="11"/><g class="petals">${[0, 72, 144, 216, 288].map((a) => `<path transform="rotate(${a} 15 15)" d="M15 13.600c-2.600-2.200-2.600-5.200 0-7.400 2.600 2.200 2.600 5.200 0 7.400Z"/>`).join("")}</g></svg>`,
  "rich-passage": `<svg viewBox="0 0 30 30" aria-hidden="true"><circle class="box" cx="15" cy="15" r="9.800"/><path class="bands" d="M15 3v4.600M15 22.400V27M3 15h4.600M22.400 15H27"/><circle class="mid" cx="15" cy="15" r="7"/><path class="tick" d="m11.500 15.200 2.600 2.700 4.600-5.500"/></svg>`,
};
/** What crosses a row when its chore is done. */
export const doneFor = {
  wonderland: `<i class="trail"></i>`,
  "haro-strait": `<i class="leap"><b><svg viewBox="-3 -8 66 44" aria-hidden="true"><g style="--s-orca:var(--fin);--s-saddle:var(--raised)">${orcaLeap(60)}</g></svg></b></i><i class="splash"></i>`,
  "rich-passage": `<i class="wake"></i><i class="sail"><svg viewBox="0 0 62 22" aria-hidden="true"><g style="--s-hull:var(--boat);--s-house:var(--boat);--s-window:var(--page)">${boat(1, 21, 60)}</g></svg></i>`,
};

// ------------------------------------------------- pictures for when nothing is left

const star = (w, h, n, seed) => { const r = random(seed); return Array.from({ length: n }, () => `<circle cx="${f(r() * w)}" cy="${f(r() * h)}" r="${f(0.5 + r() * 0.9)}"/>`).join(""); };
/** The evening is finished. `w` by `h`, and the lowest layer is the page. */
const ENDS = {
  wonderland(w, h) {
    const cx = w * 0.6;
    const lake = h * 0.66;
    const stone = (x, y, a, b, c) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${a}" ry="${b}" fill="${ink(c)}"/>`;
    return layer(w, h, rect(0, 0, w, h, "sky") + bank(h * 0.42, h, w, 6)) + layer(w, h, `<g fill="${ink("snow")}" class="stars">${star(w, h * 0.4, 26, 3)}</g>`, "twinkle") +
      `<div class="ly disc fixed" style="--r:.17;--dx:.24;--dy:.74"><i></i></div>` +
      layer(w, h, cloud(w * 0.06, h * 0.36, w * 0.3, h * 0.05, 14) + cloud(w * 0.72, h * 0.2, w * 0.3, h * 0.05, 21), "drift a") +
      layer(w, h, mountain(tahoma(cx, lake + 4, w * 0.86, h * 0.52), 9, lake + 1, h * 0.42) + ridge([[-10, lake - h * 0.1], [w * 0.2, lake - h * 0.05], [w * 0.42, lake - h * 0.02], [w * 0.7, lake - h * 0.05], [w + 10, lake - h * 0.13]], 4, lake, "mid", 0.08) + firs(-4, w * 0.36, lake + 1, 8, 26, 9, "near", 0.28) + firs(w * 0.72, w + 6, lake + 1, 8, 24, 19, "near", 0.28)) +
      layer(w, h, rect(0, lake, w, h, "far") + `<g opacity=".5" transform="translate(0 ${f(lake * 2)}) scale(1 -1)">${mountain(tahoma(cx, lake + 4, w * 0.86, h * 0.52), 9, lake + 1, h * 0.42)}</g>` + rect(0, h * 0.94, w, h, "far") + glints(0, w, lake + 4, h * 0.9, 24, 5, "mist")) +
      layer(w, h, `<path d="M-5 ${h}V${f(h * 0.9)}q${f(w * 0.2)} ${f(-h * 0.1)} ${f(w * 0.42)} 0t${f(w * 0.62)} ${f(-h * 0.02)}V${h}Z" fill="${ink("front")}"/>` + [[17, 7.500, "near"], [13, 6, "rockLit"], [10.500, 5, "near"], [7.500, 4, "rockLit"], [4.500, 3, "near"]].reduce(([out, y], [a, b, c], k) => [out + stone(w * 0.2 + (k % 2 ? 1.500 : -1), y - b, a, b, c), y - b * 1.780], ["", h * 0.89])[0] + fir(w * 0.93, h * 0.95, h * 0.62, 81) + fir(w * 0.85, h * 0.95, h * 0.42, 82));
  },
  "haro-strait"(w, h) {
    const sea = h * 0.46;
    return layer(w, h, rect(0, 0, w, h, "sky") + bank(h * 0.24, h, w, 9)) + layer(w, h, `<g fill="${ink("snow")}" class="stars">${star(w, h * 0.3, 18, 8)}</g>`, "twinkle") +
      `<div class="ly disc fixed" style="--r:.13;--dx:.66;--dy:.82"><i></i></div>` +
      layer(w, h, heap(w * 0.06, h * 0.3, w * 0.3, h * 0.16, 5), "drift a") +
      layer(w, h, ridge([[-10, sea - h * 0.1], [w * 0.2, sea - h * 0.06], [w * 0.45, sea - h * 0.13], [w * 0.7, sea - h * 0.05], [w + 10, sea - h * 0.1]], 12, sea, "far", 0.09) + rect(0, sea, w, h, "water") + rocks(w + 6, sea + h * 0.1, 120, h * 0.17, 14, -1) + fir(w - 14, sea + h * 0.01, h * 0.34, 51) + fir(w - 34, sea + h * 0.02, h * 0.24, 52) + lighthouse(w * 0.84, sea + h * 0.015, h * 0.2)) +
      `<div class="ly lamp" style="--lx:84%;--ly:29%"><i></i></div>` +
      layer(w, h, glints(0, w, sea + 4, h * 0.64, 22, 40, "glint"), "shimmer a") +
      pod("big") +
      layer(w * 1.3, h, `<path d="${swell(w * 1.3, h * 0.66, h + 2, 4, 90)}" fill="${ink("water2")}"/>`, "sway") +
      layer(w, h, `<g opacity=".8">${salmon(w * 0.5, h * 0.8, 24, "mid")}${salmon(w * 0.62, h * 0.86, 20, "mid")}${salmon(w * 0.42, h * 0.89, 18, "mid")}</g>`, "drift c") +
      layer(w, h, kelp(w * 0.04, h + 6, h * 0.34, 3) + kelp(w * 0.13, h + 6, h * 0.27, 6) + kelp(w * 0.98, h + 6, h * 0.3, 8, -1) + kelp(w * 0.88, h + 6, h * 0.22, 11, -1), "leafy");
  },
  "rich-passage"(w, h) {
    const sea = h * 0.6;
    return layer(w, h, rect(0, 0, w, h, "sky") + bank(h * 0.36, h, w, 14)) + layer(w, h, `<g fill="${ink("snow")}" class="stars">${star(w, h * 0.3, 20, 18)}</g>`, "twinkle") +
      `<div class="ly disc fixed" style="--r:.11;--dx:.3;--dy:.7"><i></i></div>` +
      layer(w, h, `<path d="M${f(w * 0.5)} ${f(h * 0.16)}q${f(w * 0.2)} ${f(-h * 0.08)} ${f(w * 0.3)} ${f(-h * 0.05)}l${f(w * 0.24)} ${f(-h * 0.02)}v${f(h * 0.07)}l${f(-w * 0.2)} ${f(h * 0.02)}l${f(w * 0.08)} ${f(h * 0.015)}q${f(-w * 0.2)} 0 ${f(-w * 0.42)} ${f(-h * 0.035)}z" fill="${ink("streak")}"/>`, "drift a") +
      layer(w, h, heap(w * 0.0, h * 0.44, w * 0.34, h * 0.2, 23), "drift b") +
      layer(w, h, mountain([[w * 0.2, sea], [w * 0.36, sea - h * 0.17], [w * 0.44, sea - h * 0.11], [w * 0.58, sea - h * 0.34], [w * 0.68, sea - h * 0.13], [w * 0.78, sea - h * 0.25], [w * 0.88, sea - h * 0.1], [w + 20, sea - h * 0.18]], 41, sea, sea - h * 0.16) + ridge([[-10, sea - h * 0.06], [w * 0.2, sea - h * 0.03], [w * 0.5, sea - h * 0.06], [w + 10, sea - h * 0.03]], 17, sea, "mid", 0.07) + rect(0, sea, w, h, "water") + `<path d="M0 ${f(h * 0.82)}q${f(w * 0.25)} -5 ${f(w * 0.5)} 0t${f(w * 0.5)} 0V${h}H0Z" fill="${ink("water2")}"/>`) +
      layer(w, h, glints(0, w, sea + 5, h * 0.94, 30, 19, "glint"), "shimmer a") +
      layer(w, h, `<g class="still-boat">${boat(w * 0.3, h * 0.72, w * 0.52)}</g><g opacity=".34" transform="translate(0 ${f(h * 1.45)}) scale(1 -1)">${boat(w * 0.3, h * 0.72, w * 0.52)}</g>`) +
      layer(w, h, pilings(w * 0.05, h * 0.92, h * 0.34) + pilings(w * 0.16, h * 0.96, h * 0.3) + `<g transform="translate(${f(w * 0.075)} ${f(h * 0.545)})"><path fill="${ink("house")}" d="M0 9Q-1 3 5 1Q6-2 9-1L12 .4L9.400 1.400Q10 6 4 8Q-1 9-7 10Z"/><path fill="${ink("rock")}" d="M3 2.500Q-2 4-8 10L1 8Q5 6 3 2.500Z"/><path d="M4 8v4M6 7.500v4" stroke="${ink("streak")}" stroke-width=".8"/></g>` + sprig(w + 10, h * 0.98, 92, 206, 5) + sprig(w + 6, h * 0.8, 62, 192, 9), "leafy");
  },
};
export const endFor = (theme, w, h) => ENDS[theme](w, h) + (theme === "wonderland"
  ? edge(w, h, `M${broken([[-10, h * 0.965], [w * 0.3, h * 0.98], [w * 0.55, h * 0.955], [w * 0.8, h * 0.985], [w + 10, h * 0.96]], 5, 0.05, 3).map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}V${h + 1}H-10Z`)
  : edge(w * 1.5, h, swell(w * 1.5, h * 0.975, h + 1, h * 0.014, 60), "sway"));

/** The foot of the page, where the words have ended. */
const FEET = {
  wonderland(w, h) {
    // Contour lines around two summits. Each ring is the same hill, wider.
    const ring = (cx, cy, r0, k, seed) => {
      const r = random(seed);
      const wob = Array.from({ length: 5 }, () => [r() * 6.300, 0.05 + r() * 0.09]);
      const pts = Array.from({ length: 40 }, (_, n) => { const a = (n / 40) * Math.PI * 2; const s = 1 + wob.reduce((t, [p, q], j) => t + q * Math.sin(a * (j + 1) + p), 0); return [cx + Math.cos(a) * r0 * k * s * 1.700, cy + Math.sin(a) * r0 * k * s * 0.8]; });
      return `<path d="M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}Z"/>`;
    };
    const rings = Array.from({ length: 9 }, (_, k) => ring(w * 0.74, h * 0.62, 13, k + 0.7, 5)).join("");
    return `<g fill="none" stroke="var(--nextHair)" stroke-width="1.100">${rings}</g><path d="M-4 ${f(h * 0.4)}C${f(w * 0.2)} ${f(h * 0.2)} ${f(w * 0.3)} ${f(h * 0.8)} ${f(w * 0.5)} ${f(h * 0.7)}S${f(w * 0.68)} ${f(h * 0.5)} ${f(w * 0.74)} ${f(h * 0.6)}" fill="none" stroke="var(--sun)" stroke-width="2" stroke-dasharray="6 5" stroke-linecap="round"/><path d="M${f(w * 0.74)} ${f(h * 0.54)}l6 10h-12z" fill="var(--sun)"/>`;
  },
  "haro-strait": (w, h) => `<g style="--s-kelp:#a97d30;--s-kelpDark:#5d6c3c;--s-front:var(--nextLit);--s-mid:var(--nextLit)">${salmon(w * 0.42, h * 0.4, 26, "mid")}${salmon(w * 0.52, h * 0.56, 20, "mid")}${salmon(w * 0.34, h * 0.64, 18, "mid")}${kelp(w * 0.04, h + 6, h * 0.78, 3)}${kelp(w * 0.16, h + 6, h * 0.55, 6)}${kelp(w * 0.98, h + 6, h * 0.85, 8, -1)}${kelp(w * 0.86, h + 6, h * 0.6, 11, -1)}<path d="M-4 ${h}V${f(h * 0.94)}q${f(w * 0.2)} -8 ${f(w * 0.4)} 0t${f(w * 0.64)} -2V${h}Z" fill="var(--bar)"/></g>`,
  "rich-passage": (w, h) => `<g style="--s-front:var(--accent);--s-near:var(--nextSoft);--s-leafLit:var(--sun);--s-house:var(--raised);--s-rock:var(--nextSoft)">${`<g stroke="var(--nextHair)" stroke-width="1.400" fill="none">${[0.62, 0.74, 0.86].map((y, k) => `<path d="M${-10 - k * 9} ${f(h * y)}${"q9 -3.600 18 0t18 0".repeat(Math.ceil(w / 36) + 1)}"/>`).join("")}</g>`}${pilings(w * 0.08, h, h * 0.62)}${pilings(w * 0.2, h, h * 0.5)}<g transform="translate(${f(w * 0.105)} ${f(h * 0.265)})"><path fill="var(--raised)" d="M0 9Q-1 3 5 1Q6-2 9-1L12 .4L9.400 1.400Q10 6 4 8Q-1 9-7 10Z"/><path fill="var(--nextSoft)" d="M3 2.500Q-2 4-8 10L1 8Q5 6 3 2.500Z"/></g>${sprig(w + 6, h * 0.96, 96, 204, 5)}</g>`,
};
export const footFor = (theme, w, h) => `<svg class="footart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${FEET[theme](w, h)}</svg>`;
/** The app's small picture for a notification. */
export const badgeFor = {
  wonderland: `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#d8bb92"/><circle cx="21" cy="11" r="6" fill="#bd5527"/><path d="M2 25 13 11l4 5 3-2 10 11v7H2z" fill="#5a705d"/><path d="m13 11 4 5-2.500 1-1.500 2-2-2-2.500 0z" fill="#f6efdf"/><path d="M0 25h32v7H0z" fill="#2f4638"/></svg>`,
  "haro-strait": `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#e8cc80"/><path d="M0 19h32v13H0z" fill="#2b5468"/><path d="M7 20q4-4 8-4 3-7 6-9-1 5 1 9 3 1 5 4z" fill="#16232a"/></svg>`,
  "rich-passage": `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#2c565d"/><path d="M0 9q10-4 32-3v4q-14 0-32 2z" fill="#c94e20"/><path d="M6 19h20l1 4H5z M9 15h14l1 4H8z M13 12h6v3h-6z" fill="#f8f0df"/><path d="M4 23h24l-2 4H6z" fill="#0a262b"/></svg>`,
};
