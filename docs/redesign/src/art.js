// The pictures, drawn from scratch by code. Flat inks in layers, no outlines.
// Every fill is a color from looks.js, so one drawing serves day and night. A
// picture never sits behind words.

import { LOOKS } from "./looks.js";

/** The same numbers every time for one seed, so a ridge never jumps about. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const n1 = (v) => Math.round(v * 10) / 10;
const pts = (list) => list.map(([x, y]) => `${n1(x)},${n1(y)}`).join(" ");
const poly = (list, fill, more = "") => `<polygon points="${pts(list)}" fill="var(--${fill})"${more}/>`;

/** A line through `points`, broken up the way rock is: more on long runs, less on short ones. */
export function broken(points, seed, rough = 0.18, depth = 4) {
  const r = random(seed);
  let line = points;
  for (let d = 0; d < depth; d++) {
    const next = [line[0]];
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1];
      const [bx, by] = line[i];
      const run = Math.hypot(bx - ax, by - ay);
      const at = 0.35 + r() * 0.3;
      if (run > 3) next.push([ax + (bx - ax) * at, ay + (by - ay) * at + (r() - 0.5) * run * rough]);
      next.push([bx, by]);
    }
    line = next;
  }
  return line;
}
const ground = (line, bottom) => [...line, [line.at(-1)[0], bottom], [line[0][0], bottom]];
export const ridge = (points, seed, bottom, fill, rough) => poly(ground(broken(points, seed, rough), bottom), fill);

/**
 * A mountain with the light on its left. `points` is the skyline. The snow comes
 * down to `snowline` in fingers, and the right side of each summit is in shade.
 */
export function mountain(points, seed, bottom, snowline, { rock = "rock", lit = "rockLit", snow = "snow", shade = "snowShade" } = {}) {
  const r = random(seed + 7);
  const sky = broken(points, seed, 0.16, 4);
  const at = (x) => {
    for (let i = 1; i < sky.length; i++) if (sky[i][0] >= x) {
      const [ax, ay] = sky[i - 1];
      const [bx, by] = sky[i];
      return ay + ((by - ay) * (x - ax)) / (bx - ax || 1);
    }
    return bottom;
  };
  const tops = points.filter((p, i) => i > 0 && i < points.length - 1 && p[1] < points[i - 1][1] && p[1] < points[i + 1][1]);
  let out = poly(ground(sky, bottom), lit);
  // The shaded side: from each summit out along the skyline to the next gap, then
  // down a crease that leans the way the rock does.
  tops.forEach(([x, y], k) => {
    const until = k < tops.length - 1 ? points.find((p) => p[0] > x && p[1] > y && p[0] < tops[k + 1][0])?.[0] ?? (x + tops[k + 1][0]) / 2 : sky.at(-1)[0];
    const edge = sky.filter(([px]) => px >= x && px <= until);
    const gap = edge.at(-1) ?? [x, y];
    const crease = [];
    const steps = 7;
    for (let s = 1; s <= steps; s++) crease.push([gap[0] + (bottom - gap[1]) * (s / steps) * 0.42 + (s % 2 ? 3 : -2) * r(), gap[1] + ((bottom - gap[1]) * s) / steps]);
    const spine = [];
    for (let s = steps; s > 0; s--) spine.push([x + (bottom - y) * (s / steps) * 0.16 + (s % 2 ? 0.05 : -0.05) * (bottom - y) * (0.5 + r()), y + ((bottom - y) * s) / steps]);
    out += poly([...edge, ...crease, ...spine], rock);
    // Gullies in the lit side.
    for (let g = 0; g < 2; g++) {
      const gx = x - (bottom - y) * (0.16 + g * 0.24 + r() * 0.08);
      const gy = Math.max(at(gx) + (bottom - y) * 0.16, y + (bottom - y) * 0.3);
      const run = (bottom - gy) * (0.5 + r() * 0.3);
      out += poly([[gx, gy], [gx + run * 0.18, gy + run * 0.5], [gx + run * 0.12, gy + run], [gx - run * 0.05, gy + run * 0.55]], rock);
    }
  });
  // Snow, over both sides.
  const runs = [];
  let run = null;
  for (const [x] of sky) {
    if (at(x) < snowline - 1) (run ??= []).push([x, at(x)]);
    else if (run) { runs.push(run); run = null; }
  }
  if (run) runs.push(run);
  for (const top of runs.filter((t) => t.length > 3)) {
    const [a, b] = [top[0][0], top.at(-1)[0]];
    const low = [];
    const step = Math.max(2.6, (b - a) / 16);
    for (let x = b, k = 0; x > a; x -= step * (0.6 + r() * 0.8), k++) {
      const thick = snowline - at(x);
      low.push([x, at(x) + thick * (k % 2 ? 0.35 + r() * 0.3 : 0.85 + r() * 0.45)]);
    }
    out += poly([...top, ...low], snow);
    for (const [x, y] of tops.filter(([tx]) => tx > a && tx < b)) {
      const right = sky.filter(([px]) => px >= x && px <= b && px < x + (b - a) * 0.34);
      if (right.length < 2) continue;
      const end = right.at(-1);
      const drop = Math.min(snowline - y, (snowline - y) * 1);
      const back = [];
      for (let s = 5; s >= 0; s--) back.push([x + (end[0] - x) * (s / 5) * 0.42 + (s % 2 ? 1.6 : -0.8) * (drop / 18), y + (drop * s * (0.72 + r() * 0.14)) / 5]);
      out += poly([...right, ...back], shade);
    }
  }
  return out;
}

/** A Douglas fir: a bare top, then boughs that droop, wider and rougher lower down. */
export function fir(x, base, h, seed, fill = "front") {
  const r = random(seed);
  const levels = Math.max(5, Math.round(h / 5.2));
  const left = [];
  const right = [];
  for (let k = 0; k < levels; k++) {
    const t = (k + 1) / levels;
    const y = base - h + h * 0.05 + h * 0.9 * t;
    const half = h * 0.2 * t ** 0.8;
    for (const [side, dir] of [[left, -1], [right, 1]]) {
      const w = half * (0.68 + r() * 0.5);
      side.push([x + dir * w, y + h * 0.018 * r()], [x + dir * w * 0.42, y - h * 0.012]);
    }
  }
  const trunk = Math.max(0.7, h * 0.018);
  return poly([[x, base - h], ...right, [x + trunk, base - h * 0.05], [x + trunk, base], [x - trunk, base], [x - trunk, base - h * 0.05], ...left.reverse()], fill);
}
export function firs(from, to, base, low, high, seed, fill = "front", gap = 0.3) {
  const r = random(seed);
  let out = "";
  for (let x = from; x < to; ) {
    const h = low + (high - low) * r() ** 1.5;
    out += fir(x, (typeof base === "function" ? base(x) : base) + 1, h, Math.floor(r() * 1e6), fill);
    x += h * gap * (0.7 + r() * 0.8);
  }
  return out;
}

/** A long flat cloud, humped on top and drawn out to a point at each end. */
export function cloud(x, y, w, h, seed, fill = "cloud", more = "") {
  const r = random(seed);
  const top = [[x, y]];
  const steps = Math.max(5, Math.round(w / 13));
  for (let k = 1; k < steps; k++) {
    const t = k / steps;
    top.push([x + w * t, y - h * Math.sin(Math.PI * t ** 0.8) * (0.55 + r() * 0.6)]);
  }
  let d = `M${n1(x)} ${n1(y)}`;
  for (let k = 1; k < top.length; k++) {
    const [px, py] = top[k - 1];
    const [qx, qy] = top[k];
    d += `Q${n1(px + (qx - px) * 0.3)} ${n1(qy - h * 0.12)} ${n1(qx)} ${n1(qy)}`;
  }
  d += `Q${n1(x + w * 0.96)} ${n1(y - h * 0.1)} ${n1(x + w * 1.12)} ${n1(y)}`;
  d += `Q${n1(x + w * 0.7)} ${n1(y + h * 0.16)} ${n1(x + w * 0.42)} ${n1(y + h * 0.1)}T${n1(x)} ${n1(y)}Z`;
  return `<path d="${d}" fill="var(--${fill})"${more}/>`;
}
/** Light on the water: thin slivers, longer and farther apart toward the front. */
export function glints(x0, x1, y0, y1, count, seed, fill, more = "") {
  const r = random(seed);
  let d = "";
  for (let k = 0; k < count; k++) {
    const t = r();
    const y = y0 + (y1 - y0) * t;
    const w = (10 + r() * 46) * (0.35 + t);
    const x = x0 + r() * (x1 - x0) - w / 2;
    const h = 0.5 + t * 1.3;
    d += `M${n1(x)} ${n1(y)}q${n1(w * 0.5)} ${n1(-h)} ${n1(w)} 0q${n1(-w * 0.5)} ${n1(h)} ${n1(-w)} 0z`;
  }
  return `<path d="${d}" fill="var(--${fill})"${more}/>`;
}

/** A double-ended ferry, the same both ways round, in one ink with lit windows. */
export function ferry(x, y, w, fill = "front", light = "window") {
  const u = w / 100;
  const p = (px, py) => `${n1(x + px * u)} ${n1(y - py * u)}`;
  const box = (a, b, low, high, lean = 0) => `M${p(a, low)}L${p(a + lean, high)}L${p(b - lean, high)}L${p(b, low)}Z`;
  const row = (a, b, low, high, count) => {
    let d = "";
    const cell = (b - a) / count;
    for (let k = 0; k < count; k++) d += box(a + cell * k + cell * 0.18, a + cell * (k + 1) - cell * 0.18, low, high);
    return d;
  };
  return `<path fill="var(--${fill})" d="M${p(0, 7)}L${p(4, 0)}L${p(96, 0)}L${p(100, 7)}Z${box(3, 97, 7, 13, 1)}${box(9, 91, 13, 18, 1.5)}${box(16, 84, 18, 21, 1)}${box(17, 27, 21, 26, 1)}${box(73, 83, 21, 26, 1)}${box(45, 55, 21, 28, 1.4)}M${p(21.6, 26)}L${p(21.6, 32)}L${p(22.4, 32)}L${p(22.4, 26)}ZM${p(77.6, 26)}L${p(77.6, 32)}L${p(78.4, 32)}L${p(78.4, 26)}Z"/><path fill="var(--${light})" d="${row(8, 92, 8.6, 11.4, 15)}${row(13, 87, 14.4, 16.6, 19)}${row(18.5, 25.5, 22.6, 24.8, 3)}${row(74.5, 81.5, 22.6, 24.8, 3)}"/>`;
}

/** Bull kelp: one long stipe, a float, and ribbons that stream with the current. */
export function kelp(x, base, h, seed, { fill = "kelp", dark = "kelpDark", lean = 1 } = {}) {
  const r = random(seed);
  const topX = x + lean * h * (0.16 + r() * 0.12);
  const topY = base - h;
  const bend = x + lean * h * 0.02;
  let out = `<path d="M${n1(x)} ${n1(base)}Q${n1(bend)} ${n1(base - h * 0.5)} ${n1(topX)} ${n1(topY)}" fill="none" stroke="var(--${fill})" stroke-width="${n1(Math.max(1, h * 0.013))}"/>`;
  const blades = 6;
  for (let k = 0; k < blades; k++) {
    const len = h * (0.34 + r() * 0.3);
    const drop = (k / (blades - 1) - 0.3) * h * 0.34;
    const [ex, ey] = [topX + lean * len, topY + drop + h * 0.05];
    const wide = h * (0.02 + r() * 0.016);
    const [mx, my] = [topX + lean * len * 0.45, topY + drop * 0.25 - h * 0.05 * (1 - k / blades)];
    out += `<path d="M${n1(topX)} ${n1(topY)}Q${n1(mx)} ${n1(my - wide)} ${n1(ex)} ${n1(ey)}Q${n1(mx - lean * wide)} ${n1(my + wide * 1.8)} ${n1(topX)} ${n1(topY)}Z" fill="var(--${k % 3 === 1 ? dark : fill})"/>`;
  }
  return `${out}<circle cx="${n1(topX)}" cy="${n1(topY)}" r="${n1(h * 0.028)}" fill="var(--${fill})"/>`;
}
/** A salmon, side on. */
export function salmon(x, y, w, fill = "front", flip = 1) {
  const p = (px, py) => `${n1(x + flip * px * w)} ${n1(y + py * w)}`;
  return `<path fill="var(--${fill})" d="M${p(0, 0)}Q${p(0.2, -0.13)} ${p(0.48, -0.11)}L${p(0.54, -0.17)}L${p(0.6, -0.1)}Q${p(0.78, -0.07)} ${p(0.86, -0.035)}L${p(1, -0.12)}L${p(0.965, 0.01)}L${p(1, 0.13)}L${p(0.86, 0.04)}Q${p(0.72, 0.09)} ${p(0.64, 0.1)}L${p(0.6, 0.155)}L${p(0.54, 0.115)}Q${p(0.2, 0.13)} ${p(0, 0)}Z"/>`;
}
/** A sprig of madrona: glossy oval leaves in a whorl, some turned red, on a peeling twig. */
export function sprig(x, y, size, turn, seed) {
  const r = random(seed);
  const leaf = (px, py, len, angle, fill) =>
    `<g transform="translate(${n1(px)} ${n1(py)}) rotate(${n1(angle)})"><path d="M0 0C${n1(len * 0.18)} ${n1(-len * 0.24)} ${n1(len * 0.7)} ${n1(-len * 0.3)} ${n1(len)} 0C${n1(len * 0.7)} ${n1(len * 0.3)} ${n1(len * 0.18)} ${n1(len * 0.24)} 0 0Z" fill="var(--${fill})"/><path d="M0 0L${n1(len * 0.92)} 0" stroke="var(--near)" stroke-width="${n1(len * 0.03)}" opacity=".7"/></g>`;
  let out = "";
  const count = 11;
  for (let k = 0; k < count; k++) {
    const t = 0.16 + (0.84 * k) / (count - 1);
    const side = k === count - 1 ? 0 : k % 2 ? 1 : -1;
    out += leaf(size * t, -size * 0.1 * Math.sin(Math.PI * t), size * (0.25 + r() * 0.05), side * (38 + r() * 26), [1, 4, 5, 8].includes(k) ? "leafLit" : "front");
  }
  return `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${turn})"><path d="M0 0Q${n1(size * 0.5)} ${n1(-size * 0.2)} ${n1(size)} 0" stroke="var(--leafLit)" stroke-width="${n1(size * 0.016)}" fill="none"/>${out}</g>`;
}
/** The lower sky, with an edge like a cloud bank and not a ruled line. */
export const bank = (y, bottom, seed, fill = "sky2") => {
  const r = random(seed);
  let d = `M-10 ${bottom}V${y}`;
  for (let x = -10; x < 400; ) {
    const w = 46 + r() * 70;
    d += `q${n1(w * 0.3)} ${n1(-3 - r() * 5)} ${n1(w * 0.62)} ${n1(-1 + r() * 2)}t${n1(w * 0.38)} ${n1(1 + r() * 2 - 1)}`;
    x += w;
  }
  return `<path d="${d}V${bottom}Z" fill="var(--${fill})"/>`;
};
export const disc = (x, y, r, fill = "disc") => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--${fill})"/>`;

const svg = (w, h, body, cls = "scene", fit = "xMidYMax slice") =>
  `<svg class="${cls}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="${fit}" aria-hidden="true"><rect width="${w}" height="${h}" fill="var(--sky)"/>${body}</svg>`;

// ------------------------------------------------------------ the full scenes

const SCENES = {
  // A cirque in the North Cascades. Jagged peaks, a flat sun, a tarn.
  cascade: () =>
    svg(390, 260,
      `${bank(92, 170, 3)}${disc(272, 66, 38)}
      ${cloud(196, 74, 112, 9, 5)}${cloud(10, 42, 96, 8, 9)}${cloud(296, 36, 96, 7, 12)}
      ${mountain([[-10, 150], [34, 112], [62, 82], [84, 96], [112, 44], [128, 62], [142, 52], [170, 104], [196, 92], [226, 128], [262, 112], [300, 140], [400, 150]], 11, 190, 116)}
      ${ridge([[-10, 150], [60, 142], [130, 156], [210, 138], [290, 152], [400, 130]], 21, 200, "far", 0.12)}
      ${ridge([[-10, 168], [80, 172], [170, 158], [250, 170], [330, 154], [400, 160]], 31, 214, "mid", 0.12)}
      ${firs(-6, 400, (x) => 184 - Math.sin(x / 60) * 6, 8, 17, 4, "near", 0.24)}
      ${ridge([[-10, 184], [80, 180], [170, 186], [260, 178], [400, 184]], 41, 230, "near", 0.06)}
      <path d="M-10 214Q90 204 210 209T400 206V262H-10Z" fill="var(--sky2)"/><path d="M60 214Q150 208 240 211L330 212Q220 222 120 220Z" fill="var(--mid)" opacity=".55"/>
      ${glints(20, 370, 212, 236, 26, 3, "cloud")}
      ${ridge([[-10, 226], [50, 220], [110, 236], [190, 246], [280, 240], [340, 224], [400, 216]], 51, 262, "front", 0.08)}
      ${fir(26, 232, 118, 71)}${fir(54, 236, 84, 72)}${fir(8, 240, 78, 75)}${fir(80, 240, 46, 76)}${fir(356, 226, 96, 73)}${fir(378, 228, 66, 74)}${fir(334, 232, 44, 77)}`),
  // The Sound, cut open at the waterline. Light above, bull kelp and salmon below.
  sound: () =>
    svg(390, 260,
      `${bank(56, 112, 4)}${disc(96, 62, 22)}
      ${cloud(136, 40, 190, 20, 14)}${cloud(-30, 54, 150, 12, 15)}${cloud(250, 68, 130, 9, 16)}
      ${mountain([[120, 104], [170, 88], [204, 66], [226, 78], [252, 58], [278, 80], [306, 64], [334, 84], [368, 72], [400, 92]], 61, 118, 84)}
      ${ridge([[-10, 98], [70, 92], [150, 100], [240, 96], [320, 102], [400, 94]], 62, 122, "far", 0.08)}
      ${ridge([[-10, 108], [60, 106], [120, 112], [200, 113]], 63, 122, "mid", 0.06)}
      <rect y="114" width="390" height="32" fill="var(--rockLit)"/>
      ${glints(0, 390, 117, 143, 44, 8, "sky2")}${glints(30, 170, 117, 143, 16, 9, "disc")}
      ${ferry(226, 128, 92, "front")}
      <path d="M-10 118Q24 108 62 112Q92 114 112 121Q60 126 -10 125Z" fill="var(--front)"/>${firs(-6, 76, (x) => 114 - Math.sin((x + 10) / 26) * 4, 10, 32, 21, "front", 0.26)}
      <path d="M-10 143Q90 150 190 144T400 146V270H-10Z" fill="var(--water)"/><path d="M-10 143Q90 150 190 144T400 146V149Q300 151 190 147T-10 146Z" fill="var(--cloud)"/>
      <path d="M-10 176Q90 184 190 178T400 182V270H-10Z" fill="var(--deep)"/><path d="M-10 214Q90 222 190 216T400 220V270H-10Z" fill="var(--bar)"/>
      ${salmon(196, 176, 34, "far", 1)}${salmon(240, 190, 28, "far", 1)}${salmon(166, 196, 26, "mid", 1)}${salmon(276, 172, 22, "mid", 1)}
      ${kelp(28, 262, 92, 3)}${kelp(58, 262, 70, 4)}${kelp(92, 262, 48, 8)}${kelp(8, 262, 58, 6)}
      <path d="M268 262Q280 236 306 238Q320 216 346 220Q366 204 400 208V262Z" fill="var(--rock)"/><path d="M300 262Q318 244 344 246Q366 230 400 236V262Z" fill="var(--front)"/>
      ${kelp(330, 262, 66, 5, { lean: -1 })}`),
  // Looking west from a bluff as the late boat crosses. Bars of cloud, lit peaks.
  madrona: () =>
    svg(390, 260,
      `${bank(48, 130, 5)}
      ${cloud(-20, 40, 210, 16, 31, "sky")}${cloud(150, 34, 250, 15, 32)}${cloud(60, 62, 150, 8, 33)}${cloud(230, 74, 170, 10, 34, "sky")}${cloud(-10, 86, 120, 7, 35)}
      ${mountain([[-10, 128], [40, 114], [82, 100], [110, 112], [146, 84], [172, 98], [206, 68], [232, 92], [258, 78], [292, 104], [326, 90], [360, 108], [400, 98]], 81, 150, 104)}
      ${ridge([[-10, 130], [70, 122], [150, 134], [240, 126], [320, 136], [400, 124]], 82, 156, "mid", 0.1)}
      ${firs(-6, 400, (x) => 145 + Math.sin(x / 50) * 1.6, 4, 9, 83, "near", 0.3)}<rect y="144" width="390" height="120" fill="var(--near)"/>
      ${glints(0, 390, 148, 250, 70, 84, "mid")}${glints(90, 330, 148, 236, 44, 85, "sky2")}${glints(170, 280, 160, 230, 18, 86, "cloud")}
      ${ferry(150, 168, 118, "front")}
      <path d="M-10 262V204Q24 196 48 208Q86 210 104 226Q138 232 150 262Z" fill="var(--front)"/><path d="M-10 262V226Q30 220 60 234Q92 240 104 262Z" fill="var(--bar)"/>
      ${fir(18, 208, 124, 87)}${fir(46, 212, 82, 88)}${fir(-2, 214, 92, 89)}
      ${sprig(400, 268, 128, 218, 90)}${sprig(330, 272, 84, 246, 91)}${sprig(404, 214, 74, 196, 92)}`),
};
export const scene = (look) => SCENES[look]();

// ------------------------------------------------------------ the strip behind the date

/** The top of a page. The sky is flat where the date sits, and the last layer is the page itself. */
const STRIPS = {
  cascade: (w) => {
    const x = w - 390;
    return `${disc(x + 226, 19, 12)}${cloud(x + 196, 22, 40, 3.4, 5)}${cloud(x + 262, 10, 46, 3.4, 6)}
      ${mountain([[x + 176, 50], [x + 206, 36], [x + 222, 30], [x + 236, 34], [x + 258, 12], [x + 268, 20], [x + 278, 15], [x + 298, 34], [x + 316, 27], [x + 342, 40], [x + 400, 38]], 13, 52, 32)}
      ${ridge([[-10, 47], [x + 120, 46], [x + 190, 41], [x + 250, 44], [x + 320, 39], [w + 10, 42]], 23, 52, "mid", 0.1)}
      ${firs(x + 168, w + 6, (v) => 46 - Math.sin(v / 40) * 1.4, 4, 10, 24, "near", 0.3)}`;
  },
  sound: (w) => {
    const x = w - 390;
    return `${disc(x + 196, 16, 9)}${cloud(x + 214, 14, 92, 6, 14)}
      ${mountain([[x + 210, 38], [x + 240, 28], [x + 258, 17], [x + 270, 23], [x + 286, 13], [x + 302, 25], [x + 322, 18], [x + 344, 30], [x + 400, 26]], 61, 42, 24)}
      ${ridge([[-10, 38], [x + 150, 37], [x + 240, 35], [x + 330, 37], [w + 10, 34]], 62, 42, "far", 0.06)}
      <rect y="37" width="${w}" height="16" fill="var(--rockLit)"/>${glints(0, w, 39, 46, Math.round(w / 12), 8, "sky2")}
      ${ferry(x + 234, 44, 42, "front")}<path d="M${x + 172} 45Q${x + 188} 38 ${x + 206} 41Q${x + 217} 42 ${x + 224} 46Z" fill="var(--front)"/>${firs(x + 180, x + 214, 42, 5, 14, 25, "front", 0.28)}`;
  },
  // Night in Sound is under the surface: the light from above, a run of salmon, the kelp.
  deep: (w) => {
    const x = w - 390;
    const r = random(12);
    const run = Array.from({ length: 11 }, () => salmon(x + 176 + r() * 116, 15 + r() * 19, 13 + r() * 9, r() > 0.45 ? "far" : "snowShade")).join("");
    return `<path d="M-10 -2H${w + 10}V4Q${w * 0.8} 9 ${w * 0.62} 5T${w * 0.3} 5T-10 5Z" fill="var(--sky2)"/><path d="M${x + 196} 5L${x + 214} 5L${x + 176} 50H${x + 130}ZM${x + 262} 5L${x + 274} 5L${x + 250} 50H${x + 216}Z" fill="var(--sky2)" opacity=".28"/>
      ${run}${kelp(x + 296, 54, 40, 3, { lean: -1 })}${kelp(x + 316, 54, 30, 4, { lean: -1 })}${kelp(x + 180, 54, 22, 6, { lean: -1 })}${kelp(x + 384, 54, 44, 8, { lean: -1 })}`;
  },
  madrona: (w) => {
    const x = w - 390;
    return `${cloud(x + 176, 14, 120, 6, 32)}${cloud(x + 236, 24, 90, 4, 33)}${cloud(x + 296, 10, 90, 4, 34)}
      ${mountain([[x + 170, 42], [x + 200, 34], [x + 222, 26], [x + 236, 31], [x + 258, 17], [x + 274, 28], [x + 292, 21], [x + 318, 34], [x + 340, 27], [x + 400, 36]], 81, 44, 29)}
      ${ridge([[-10, 40], [x + 150, 40], [x + 240, 37], [x + 330, 39], [w + 10, 36]], 82, 46, "mid", 0.08)}
      <rect y="39" width="${w}" height="14" fill="var(--near)"/>${glints(0, w, 40, 47, Math.round(w / 14), 84, "sky2")}
      ${ferry(x + 206, 45, 48, "front")}`;
  },
};
/** The page's own color rising into the picture, so the picture never ends on a straight line. */
const shore = (w, seed) => ridge([[-4, 46.5], [w * 0.2, 45.2], [w * 0.45, 47], [w * 0.7, 45], [w + 4, 46.6]], seed, 60, "surface", 0.03);
export const strip = (look, w = 390, night = false) => svg(w, 50, STRIPS[look === "sound" && night ? "deep" : look](w) + shore(w, 17), "strip", "xMaxYMax slice");

// ------------------------------------------------------------ edges that do a job

const uri = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' preserveAspectRatio='none'>${body}</svg>`)}")`;
/** The top edge of each later day, as a mask. Ridges in Cascade, a slow swell in Sound, slivers of light in Madrona. */
export function edges(look) {
  return Array.from({ length: 7 }, (_, k) => {
    if (look === "cascade") {
      const r = random(300 + k * 17);
      const line = [[0, 6 + r() * 3]];
      for (let x = 34; x < 390; x += 34 + r() * 30) line.push([x, 2 + r() * 7]);
      line.push([390, 4 + r() * 4]);
      return uri(390, 10, `<polygon points='${pts(ground(broken(line, 400 + k, 0.2, 3), 10))}'/>`);
    }
    if (look === "sound") {
      const a = 5 + (k % 2) * 2;
      return uri(390, 10, `<path d='M0 ${a}C60 ${a - 5} 120 ${a + 4} 195 ${a - 1}S330 ${a - 6} 390 ${a}V10H0Z'/>`);
    }
    const r = random(500 + k * 13);
    let d = "M0 8H390V10H0Z";
    for (let i = 0; i < 9; i++) {
      const w = 40 + r() * 90;
      const x = r() * 390 - w / 2;
      const y = 3.5 + r() * 4;
      d += `M${n1(x)} ${n1(y)}q${n1(w / 2)} -2.6 ${n1(w)} 0q${n1(-w / 2)} 2.6 ${n1(-w)} 0z`;
    }
    return uri(390, 10, `<path d='${d}'/>`);
  });
}
/** What flanks "The rest can wait": a treeline, or the line the tide left. */
export const waitLine = (look) =>
  look === "cascade"
    ? uri(120, 14, `<g>${firs(2, 118, 13, 5, 13, 88, "x", 0.42).replace(/ fill="var\(--x\)"/g, "").replace(/"/g, "'")}</g>`)
    : uri(120, 14, `<path fill='none' stroke='#000' stroke-width='1.3' d='M0 8q7.5 -5 15 0t15 0t15 0t15 0t15 0t15 0t15 0t15 0'/>${look === "sound" ? "<path d='M14 9q5 5 12 3q-5 -1 -8 -4zM66 9q6 5 13 3q-5 -1 -9 -4zM98 9q4 4 9 3q-4 -1 -6 -4z'/>" : ""}`);
/** The top of the bar at the bottom of the phone. */
export const barEdge = (look) =>
  look === "cascade"
    ? uri(390, 14, `<g>${firs(-2, 394, 14, 4, 13, 91, "x", 0.34).replace(/ fill="var\(--x\)"/g, "").replace(/"/g, "'")}</g>`)
    : uri(390, 14, `<path d='M0 9C50 5 90 12 150 9S260 5 310 9S370 11 390 8V14H0Z'/>`);
/** What marks the page you are on: a trail blaze, a float, a ferry. */
export const marker = (look) =>
  look === "madrona"
    ? `<svg viewBox="0 0 44 16" width="44" height="16" aria-hidden="true">${ferry(1, 15, 42, "onBarOn", "bar")}</svg>`
    : look === "sound"
      ? `<svg viewBox="0 0 44 16" width="44" height="16" aria-hidden="true"><path d="M22 1v6" stroke="var(--onBarOn)" stroke-width="1.6"/><path d="M16 9q6 -5 12 0l-1.6 4q-4.400 2.600 -8.800 0z" fill="var(--sky)"/><path d="M16 9.600h12l-.7 1.700h-10.600z" fill="var(--badBand)"/></svg>`
      : `<svg viewBox="0 0 44 16" width="44" height="16" aria-hidden="true"><rect x="18.500" y="2" width="7" height="12" rx="1" fill="var(--disc)"/></svg>`;
/** A look as a small round picture, for the switch. It keeps its own colors in every look. */
export const badge = (look) => {
  const c = LOOKS[look];
  const v = Object.entries(look === "madrona" ? c.dark : c.light).filter(([k]) => k !== "bands").map(([k, x]) => `--${k}:${x}`).join(";");
  const body = {
    cascade: `<rect width="40" height="40" fill="var(--sky)"/>${disc(27, 14, 7)}${mountain([[-4, 34], [8, 20], [15, 10], [20, 17], [24, 14], [33, 26], [44, 30]], 5, 40, 20)}<path d="M-2 34Q10 28 20 32T42 29V42H-2Z" fill="var(--near)"/>`,
    sound: `<rect width="40" height="40" fill="var(--sky)"/>${ferry(6, 19, 28)}<path d="M-2 20Q10 17 20 20T42 19V42H-2Z" fill="var(--accent)"/>${kelp(9, 42, 17, 3, { fill: "window", dark: "window" })}`,
    madrona: `<rect width="40" height="40" fill="var(--sky2)"/>${cloud(-2, 9, 34, 5, 3)}${mountain([[-4, 26], [10, 18], [18, 10], [26, 19], [32, 15], [44, 26]], 9, 34, 17)}<rect y="25" width="40" height="16" fill="var(--near)"/>${glints(2, 38, 27, 38, 12, 5, "cloud")}`,
  }[look];
  return `<svg viewBox="0 0 40 40" width="28" height="28" aria-hidden="true" style="${v};border-radius:50%;display:block">${body}</svg>`;
};
