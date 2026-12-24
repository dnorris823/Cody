// The drawings all three themes share. Flat inks in layers, no outlines, all made
// here from numbers. Colors are named, and light.ts and scenes.ts decide what each
// name is right now, so one drawing serves dawn, day, dusk and night.

/** The same numbers every time for one seed, so a ridge never jumps about. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Point = [x: number, y: number];
const n1 = (v: number) => Math.round(v * 10) / 10;
const pts = (list: Point[]) => list.map(([x, y]) => `${n1(x)},${n1(y)}`).join(" ");
const ink = (name: string) => `var(--s-${name})`;
export const poly = (list: Point[], fill: string) => `<polygon points="${pts(list)}" fill="${ink(fill)}"/>`;

/** A line through `points`, broken up the way rock is: more on long runs, less on short ones. */
export function broken(points: Point[], seed: number, rough = 0.18, depth = 4): Point[] {
  const r = random(seed);
  let line = points;
  for (let d = 0; d < depth; d++) {
    const next: Point[] = [line[0] as Point];
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1] as Point;
      const [bx, by] = line[i] as Point;
      const run = Math.hypot(bx - ax, by - ay);
      const at = 0.35 + r() * 0.3;
      if (run > 3) next.push([ax + (bx - ax) * at, ay + (by - ay) * at + (r() - 0.5) * run * rough]);
      next.push([bx, by]);
    }
    line = next;
  }
  return line;
}
export const ground = (line: Point[], bottom: number): Point[] => [...line, [(line.at(-1) as Point)[0], bottom], [(line[0] as Point)[0], bottom]];
export const ridge = (points: Point[], seed: number, bottom: number, fill: string, rough?: number) => poly(ground(broken(points, seed, rough), bottom), fill);

/**
 * A mountain with the light on its left. `points` is the skyline. The snow comes
 * down to `snowline` in fingers, and the right side of each summit is in shade.
 */
export function mountain(points: Point[], seed: number, bottom: number, snowline: number): string {
  const [rock, lit, snow, shade] = ["rock", "rockLit", "snow", "snowShade"] as const;
  const r = random(seed + 7);
  const sky = broken(points, seed, 0.16, 4);
  const at = (x: number) => {
    for (let i = 1; i < sky.length; i++) {
      const [bx, by] = sky[i] as Point;
      if (bx < x) continue;
      const [ax, ay] = sky[i - 1] as Point;
      return ay + ((by - ay) * (x - ax)) / (bx - ax || 1);
    }
    return bottom;
  };
  const tops = points.filter((p, i) => i > 0 && i < points.length - 1 && p[1] < (points[i - 1] as Point)[1] && p[1] < (points[i + 1] as Point)[1]);
  let out = poly(ground(sky, bottom), lit);
  // The shaded side: from each summit out along the skyline to the next gap, then
  // down a crease that leans the way the rock does.
  tops.forEach(([x, y], k) => {
    const next = tops[k + 1];
    const until = next ? (points.find((p) => p[0] > x && p[1] > y && p[0] < next[0])?.[0] ?? (x + next[0]) / 2) : (sky.at(-1) as Point)[0];
    const edge = sky.filter(([px]) => px >= x && px <= until);
    const gap = edge.at(-1) ?? ([x, y] as Point);
    const crease: Point[] = [];
    const steps = 7;
    for (let s = 1; s <= steps; s++) crease.push([gap[0] + (bottom - gap[1]) * (s / steps) * 0.42 + (s % 2 ? 3 : -2) * r(), gap[1] + ((bottom - gap[1]) * s) / steps]);
    const spine: Point[] = [];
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
  const runs: Point[][] = [];
  let run: Point[] | null = null;
  for (const [x] of sky) {
    if (at(x) < snowline - 1) {
      run ??= [];
      run.push([x, at(x)]);
    } else if (run) {
      runs.push(run);
      run = null;
    }
  }
  if (run) runs.push(run);
  for (const top of runs.filter((t) => t.length > 3)) {
    const a = (top[0] as Point)[0];
    const b = (top.at(-1) as Point)[0];
    const low: Point[] = [];
    const step = Math.max(2.6, (b - a) / 16);
    for (let x = b, k = 0; x > a; x -= step * (0.6 + r() * 0.8), k++) {
      const thick = snowline - at(x);
      low.push([x, at(x) + thick * (k % 2 ? 0.35 + r() * 0.3 : 0.85 + r() * 0.45)]);
    }
    out += poly([...top, ...low], snow);
    for (const [x, y] of tops.filter(([tx]) => tx > a && tx < b)) {
      const right = sky.filter(([px]) => px >= x && px <= b && px < x + (b - a) * 0.34);
      if (right.length < 2) continue;
      const end = right.at(-1) as Point;
      const drop = snowline - y;
      const back: Point[] = [];
      for (let s = 5; s >= 0; s--) back.push([x + (end[0] - x) * (s / 5) * 0.42 + (s % 2 ? 1.6 : -0.8) * (drop / 18), y + (drop * s * (0.72 + r() * 0.14)) / 5]);
      out += poly([...right, ...back], shade);
    }
  }
  return out;
}

/** A Douglas fir: a bare top, then boughs that droop, wider and rougher lower down. */
export function fir(x: number, base: number, h: number, seed: number, fill = "front"): string {
  const r = random(seed);
  const levels = Math.max(5, Math.round(h / 5.2));
  const left: Point[] = [];
  const right: Point[] = [];
  for (let k = 0; k < levels; k++) {
    const t = (k + 1) / levels;
    const y = base - h + h * 0.05 + h * 0.9 * t;
    const half = h * 0.2 * t ** 0.8;
    for (const [side, dir] of [[left, -1], [right, 1]] as [Point[], number][]) {
      const w = half * (0.68 + r() * 0.5);
      side.push([x + dir * w, y + h * 0.018 * r()], [x + dir * w * 0.42, y - h * 0.012]);
    }
  }
  const trunk = Math.max(0.7, h * 0.018);
  return poly([[x, base - h], ...right, [x + trunk, base - h * 0.05], [x + trunk, base], [x - trunk, base], [x - trunk, base - h * 0.05], ...left.reverse()], fill);
}
export function firs(from: number, to: number, base: number | ((x: number) => number), low: number, high: number, seed: number, fill = "front", gap = 0.3): string {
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
export function cloud(x: number, y: number, w: number, h: number, seed: number, fill = "cloud"): string {
  const r = random(seed);
  const top: Point[] = [[x, y]];
  const steps = Math.max(5, Math.round(w / 13));
  for (let k = 1; k < steps; k++) {
    const t = k / steps;
    top.push([x + w * t, y - h * Math.sin(Math.PI * t ** 0.8) * (0.55 + r() * 0.6)]);
  }
  let d = `M${n1(x)} ${n1(y)}`;
  for (let k = 1; k < top.length; k++) {
    const [px] = top[k - 1] as Point;
    const [qx, qy] = top[k] as Point;
    d += `Q${n1(px + (qx - px) * 0.3)} ${n1(qy - h * 0.12)} ${n1(qx)} ${n1(qy)}`;
  }
  d += `Q${n1(x + w * 0.96)} ${n1(y - h * 0.1)} ${n1(x + w * 1.12)} ${n1(y)}`;
  d += `Q${n1(x + w * 0.7)} ${n1(y + h * 0.16)} ${n1(x + w * 0.42)} ${n1(y + h * 0.1)}T${n1(x)} ${n1(y)}Z`;
  return `<path d="${d}" fill="${ink(fill)}"/>`;
}
/** Light on the water: thin slivers, longer and farther apart toward the front. */
export function glints(x0: number, x1: number, y0: number, y1: number, count: number, seed: number, fill: string): string {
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
  return `<path d="${d}" fill="${ink(fill)}"/>`;
}

/** A double-ended ferry, the same both ways round, in one ink with lit windows. */
export function ferry(x: number, y: number, w: number, fill = "front", light = "window"): string {
  const u = w / 100;
  const p = (px: number, py: number) => `${n1(x + px * u)} ${n1(y - py * u)}`;
  const box = (a: number, b: number, low: number, high: number, lean = 0) => `M${p(a, low)}L${p(a + lean, high)}L${p(b - lean, high)}L${p(b, low)}Z`;
  const row = (a: number, b: number, low: number, high: number, count: number) => {
    let d = "";
    const cell = (b - a) / count;
    for (let k = 0; k < count; k++) d += box(a + cell * k + cell * 0.18, a + cell * (k + 1) - cell * 0.18, low, high);
    return d;
  };
  return `<path fill="${ink(fill)}" d="M${p(0, 7)}L${p(4, 0)}L${p(96, 0)}L${p(100, 7)}Z${box(3, 97, 7, 13, 1)}${box(9, 91, 13, 18, 1.5)}${box(16, 84, 18, 21, 1)}${box(17, 27, 21, 26, 1)}${box(73, 83, 21, 26, 1)}${box(45, 55, 21, 28, 1.4)}M${p(21.6, 26)}L${p(21.6, 32)}L${p(22.4, 32)}L${p(22.4, 26)}ZM${p(77.6, 26)}L${p(77.6, 32)}L${p(78.4, 32)}L${p(78.4, 26)}Z"/><path fill="${ink(light)}" d="${row(8, 92, 8.6, 11.4, 15)}${row(13, 87, 14.4, 16.6, 19)}${row(18.5, 25.5, 22.6, 24.8, 3)}${row(74.5, 81.5, 22.6, 24.8, 3)}"/>`;
}

/** Kelp in a current: one curved stem, with blades that all stream the same way. */
export function kelp(x: number, base: number, h: number, seed: number, lean = 1): string {
  const r = random(seed);
  const tip: Point = [x + lean * h * (0.5 + r() * 0.16), base - h];
  const mid: Point = [x - lean * h * 0.05, base - h * 0.62];
  const at = (t: number): Point => [(1 - t) ** 2 * x + 2 * t * (1 - t) * mid[0] + t * t * tip[0], (1 - t) ** 2 * base + 2 * t * (1 - t) * mid[1] + t * t * tip[1]];
  let out = "";
  const blades = Math.max(9, Math.round(h / 8));
  for (let k = 0; k < blades; k++) {
    const t = 0.16 + (0.84 * k) / (blades - 1);
    const [px, py] = at(t);
    const len = h * (0.22 + 0.13 * Math.sin(Math.PI * t) + r() * 0.05);
    const up = k % 2 ? -0.5 - r() * 0.3 : 0.16 + r() * 0.26;
    const [ex, ey] = [px + lean * len, py + up * len * 0.62];
    const wide = len * 0.13;
    const [cx, cy] = [px + lean * len * 0.5, py + up * len * 0.1 - wide * 0.4];
    out += `<path d="M${n1(px)} ${n1(py)}Q${n1(cx)} ${n1(cy - wide)} ${n1(ex)} ${n1(ey)}Q${n1(cx - lean * wide * 0.4)} ${n1(cy + wide * 1.3)} ${n1(px)} ${n1(py)}Z" fill="${ink(k % 3 === 1 ? "kelpDark" : "kelp")}"/>`;
  }
  return `<path d="M${n1(x)} ${n1(base)}Q${n1(mid[0])} ${n1(mid[1])} ${n1(tip[0])} ${n1(tip[1])}" fill="none" stroke="${ink("kelpDark")}" stroke-width="${n1(Math.max(1.2, h * 0.018))}" stroke-linecap="round"/>${out}`;
}
/** A salmon, side on. */
export function salmon(x: number, y: number, w: number, fill = "front", flip = 1): string {
  const p = (px: number, py: number) => `${n1(x + flip * px * w)} ${n1(y + py * w)}`;
  return `<path fill="${ink(fill)}" d="M${p(0, 0)}Q${p(0.2, -0.13)} ${p(0.48, -0.11)}L${p(0.54, -0.17)}L${p(0.6, -0.1)}Q${p(0.78, -0.07)} ${p(0.86, -0.035)}L${p(1, -0.12)}L${p(0.965, 0.01)}L${p(1, 0.13)}L${p(0.86, 0.04)}Q${p(0.72, 0.09)} ${p(0.64, 0.1)}L${p(0.6, 0.155)}L${p(0.54, 0.115)}Q${p(0.2, 0.13)} ${p(0, 0)}Z"/>`;
}
/** A sprig of madrona: glossy oval leaves in a whorl, some turned red, on a peeling twig. */
export function sprig(x: number, y: number, size: number, turn: number, seed: number): string {
  const r = random(seed);
  const leaf = (px: number, py: number, len: number, angle: number, fill: string) =>
    `<g transform="translate(${n1(px)} ${n1(py)}) rotate(${n1(angle)})"><path d="M0 0C${n1(len * 0.18)} ${n1(-len * 0.24)} ${n1(len * 0.7)} ${n1(-len * 0.3)} ${n1(len)} 0C${n1(len * 0.7)} ${n1(len * 0.3)} ${n1(len * 0.18)} ${n1(len * 0.24)} 0 0Z" fill="${ink(fill)}"/><path d="M0 0L${n1(len * 0.92)} 0" stroke="${ink("near")}" stroke-width="${n1(len * 0.03)}" opacity=".7"/></g>`;
  let out = "";
  const count = 11;
  for (let k = 0; k < count; k++) {
    const t = 0.16 + (0.84 * k) / (count - 1);
    const side = k === count - 1 ? 0 : k % 2 ? 1 : -1;
    out += leaf(size * t, -size * 0.1 * Math.sin(Math.PI * t), size * (0.25 + r() * 0.05), side * (38 + r() * 26), [1, 4, 5, 8].includes(k) ? "leafLit" : "front");
  }
  return `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${turn})"><path d="M0 0Q${n1(size * 0.5)} ${n1(-size * 0.2)} ${n1(size)} 0" stroke="${ink("leafLit")}" stroke-width="${n1(size * 0.016)}" fill="none"/>${out}</g>`;
}
/** The lower sky, with an edge like a cloud bank and not a ruled line. */
export const bank = (y: number, bottom: number, w: number, seed: number, fill = "sky2") => {
  const r = random(seed);
  let d = `M-10 ${bottom}V${y}`;
  for (let x = -10; x < w + 10; ) {
    const run = 46 + r() * 70;
    d += `q${n1(run * 0.3)} ${n1(-3 - r() * 5)} ${n1(run * 0.62)} ${n1(-1 + r() * 2)}t${n1(run * 0.38)} ${n1(r() * 2)}`;
    x += run;
  }
  return `<path d="${d}V${bottom}Z" fill="${ink(fill)}"/>`;
};

// ------------------------------------------------------------ animals and landmarks

/** An orca at the surface: the back and the tall fin, with a pale saddle behind it. */
export const orcaFin = (x: number, y: number, w: number, tall = 1) => {
  const p = (px: number, py: number) => `${n1(x + px * w)} ${n1(y + py * w)}`;
  return `<path fill="${ink("orca")}" d="M${p(0, 0)}Q${p(0.18, -0.13)} ${p(0.42, -0.15)}Q${p(0.5, -0.2 - 0.26 * tall)} ${p(0.57, -0.22 - 0.3 * tall)}Q${p(0.58, -0.3)} ${p(0.64, -0.14)}Q${p(0.86, -0.1)} ${p(1, 0)}Z"/><path fill="${ink("saddle")}" d="M${p(0.66, -0.125)}Q${p(0.76, -0.12)} ${p(0.84, -0.07)}Q${p(0.74, -0.06)} ${p(0.66, -0.125)}Z"/>`;
};
/** A whole orca, side on and arched, for the leap when a chore is done. */
export const orcaLeap = (w: number) => {
  const p = (px: number, py: number) => `${n1(px * w)} ${n1(py * w)}`;
  return `<path fill="${ink("orca")}" d="M${p(1, 0.3)}Q${p(0.97, 0.16)} ${p(0.82, 0.12)}Q${p(0.68, 0.08)} ${p(0.58, 0.09)}L${p(0.53, -0.08)}Q${p(0.45, 0)} ${p(0.44, 0.11)}Q${p(0.26, 0.16)} ${p(0.14, 0.29)}Q${p(0.08, 0.27)} ${p(0, 0.31)}Q${p(0.05, 0.37)} ${p(0.1, 0.37)}Q${p(0.07, 0.44)} ${p(0.09, 0.5)}Q${p(0.17, 0.46)} ${p(0.18, 0.37)}Q${p(0.34, 0.33)} ${p(0.5, 0.34)}Q${p(0.55, 0.45)} ${p(0.64, 0.47)}Q${p(0.66, 0.4)} ${p(0.62, 0.35)}Q${p(0.86, 0.38)} ${p(1, 0.3)}Z"/><path fill="${ink("saddle")}" d="M${p(0.99, 0.31)}Q${p(0.84, 0.36)} ${p(0.62, 0.33)}Q${p(0.8, 0.28)} ${p(0.99, 0.31)}ZM${p(0.87, 0.2)}Q${p(0.82, 0.16)} ${p(0.76, 0.19)}Q${p(0.81, 0.23)} ${p(0.87, 0.2)}Z"/>`;
};
/** A bird on the wing, seen from the side and a little below. Two halves, so the wings can beat. */
export const bird = (w: number, fill = "bird") => {
  const wing = (dir: number) =>
    `M0 0Q${n1(dir * w * 0.16)} ${n1(-w * 0.2)} ${n1(dir * w * 0.3)} ${n1(-w * 0.13)}Q${n1(dir * w * 0.42)} ${n1(-w * 0.12)} ${n1(dir * w * 0.5)} ${n1(-w * 0.02)}Q${n1(dir * w * 0.36)} ${n1(-w * 0.075)} ${n1(dir * w * 0.26)} ${n1(-w * 0.06)}Q${n1(dir * w * 0.12)} ${n1(-w * 0.05)} 0 ${n1(w * 0.05)}Z`;
  return `<path fill="${ink(fill)}" d="${wing(-1)}${wing(1)}"/>`;
};
/** A small white lighthouse, with its keeper's shed. `x` is its middle, `y` the ground. */
export const lighthouse = (x: number, y: number, h: number) => {
  const p = (px: number, py: number) => `${n1(x + px * h)} ${n1(y - py * h)}`;
  return `<path fill="${ink("tower")}" d="M${p(-0.15, 0)}L${p(-0.1, 0.62)}L${p(0.1, 0.62)}L${p(0.15, 0)}ZM${p(0.15, 0)}L${p(0.15, 0.22)}L${p(0.3, 0.32)}L${p(0.45, 0.22)}L${p(0.45, 0)}Z"/><path fill="${ink("towerShade")}" d="M${p(0.02, 0)}L${p(0.02, 0.62)}L${p(0.1, 0.62)}L${p(0.15, 0)}Z"/><path fill="${ink("front")}" d="M${p(-0.14, 0.62)}L${p(-0.14, 0.67)}L${p(0.14, 0.67)}L${p(0.14, 0.62)}ZM${p(-0.08, 0.67)}L${p(-0.08, 0.84)}L${p(0, 0.95)}L${p(0.08, 0.84)}L${p(0.08, 0.67)}ZM${p(0.12, 0.22)}L${p(0.3, 0.36)}L${p(0.48, 0.22)}Z"/><path fill="${ink("window")}" d="M${p(-0.055, 0.69)}L${p(-0.055, 0.81)}L${p(0.055, 0.81)}L${p(0.055, 0.69)}ZM${p(0.26, 0.06)}L${p(0.26, 0.15)}L${p(0.34, 0.15)}L${p(0.34, 0.06)}Z"/>`;
};
/** Old pilings by a landing, tied at the top. */
export const pilings = (x: number, y: number, h: number) =>
  [0, 0.16, 0.34].map((dx, k) => `<path fill="${ink("front")}" d="M${n1(x + dx * h)} ${n1(y)}L${n1(x + (dx + 0.05) * h)} ${n1(y - h * (1 - k * 0.12))}h${n1(h * 0.1)}L${n1(x + (dx + 0.12) * h)} ${n1(y)}Z"/>`).join("") +
  `<path fill="${ink("near")}" d="M${n1(x + h * 0.02)} ${n1(y - h * 0.66)}h${n1(h * 0.5)}v${n1(h * 0.09)}h${n1(-h * 0.5)}z"/>`;
