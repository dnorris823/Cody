// The house as a small planet. Every area is a country, and every chore is an
// airport with a three-letter code. The same areas and chores always make the
// same map, so a family learns it.

export type Vec = readonly [number, number, number];

export const TAU = Math.PI * 2;
export const RAD = Math.PI / 180;

/** A small seeded random generator (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ------------------------------------------------------------- vectors

export const vec = (lon: number, lat: number): Vec => {
  const c = Math.cos(lat);
  return [c * Math.sin(lon), Math.sin(lat), c * Math.cos(lon)];
};
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: Vec): Vec => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const add = (a: Vec, b: Vec, k = 1): Vec => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const angle = (a: Vec, b: Vec) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
export const lonLat = (v: Vec): [number, number] => [
  Math.atan2(v[0], v[2]),
  Math.asin(Math.max(-1, Math.min(1, v[1]))),
];

/** The point a distance `d` from `v` in the compass direction `b`. */
export function travel(v: Vec, b: number, d: number): Vec {
  const east = norm(cross([0, 1, 0], v));
  const dir = add(scale(east, Math.sin(b)), cross(v, east), Math.cos(b));
  return norm(add(scale(v, Math.cos(d)), dir, Math.sin(d)));
}

/** A point along the great circle from `a` to `b`. */
export function slerp(a: Vec, b: Vec, t: number): Vec {
  const w = angle(a, b);
  if (w < 1e-4) return a;
  const s = Math.sin(w);
  return add(scale(a, Math.sin((1 - t) * w) / s), b, Math.sin(t * w) / s);
}

// --------------------------------------------------------- airport codes

const SKIP = new Set(
  (
    "the a an and of to up out for in on with at off away put my our run wash wipe clean do " +
    "change fold take make feed water buy book pick check pack restock scrub mow return fix " +
    "find ask renew empty sweep vacuum tidy sort set clear load get everyones"
  ).split(" "),
);
/** Codes nobody wants on a luggage tag. */
const REFUSED = new Set(
  "SHT FCK FUK CNT ASS TTS TIT DCK DIK CKS COK FKR PSS CRP FAG KKK SEX SLT CUM WTF".split(" "),
);

/** A code for each chore, from its own letters. No two are the same. */
export function airportCodes(
  chores: readonly { id: number; title: string }[],
): Map<number, string> {
  const used = new Set<string>();
  const codes = new Map<number, string>();
  for (const chore of [...chores].sort((a, b) => a.id - b.id)) {
    const words = chore.title
      .normalize("NFD")
      .toLowerCase()
      .replace(/[^a-z ]/g, "")
      .split(" ")
      .filter(Boolean);
    const named = words.filter((w) => !SKIP.has(w));
    const word = (named[0] ?? words[0] ?? "xxx") + (named[1] ?? "");
    const rest = [...word.slice(1)];
    const hard = rest.filter((c, i) => !"aeiou".includes(c) && c !== rest[i - 1]);
    const pool = [...hard, ...rest, ..."abcdefghijklmnopqrstuvwxyz"];
    let code: string | null = null;
    for (let gap = 1; !code && gap < pool.length; gap++) {
      for (let i = 0; !code && i + gap < pool.length; i++) {
        const next = `${word[0]}${pool[i]}${pool[i + gap]}`.toUpperCase();
        if (!used.has(next) && !REFUSED.has(next)) code = next;
      }
    }
    // Every code from these letters is taken, which needs hundreds of like titles.
    code ??= `Z${chore.id % 100}`.padEnd(3, "Z");
    used.add(code);
    codes.set(chore.id, code);
  }
  return codes;
}

// ------------------------------------------------------------- the map

interface CoastPoint {
  /** Compass direction from the land's centre. */
  b: number;
  /** Distance from it. */
  d: number;
}

export interface Land {
  centre: Vec;
  coast: CoastPoint[];
}

export interface Country {
  /** The area's id. Null for the islands, where chores with no area live. */
  id: number | null;
  name: string;
  islands: boolean;
  /** Its place in the list, which picks its colour. */
  index: number;
  centre: Vec;
  size: number;
  lands: Land[];
  chores: number[];
}

export interface Airport {
  id: number;
  code: string;
  country: Country;
  at: Vec;
}

export interface World {
  countries: Country[];
  airports: Map<number, Airport>;
}

export interface ChorePin {
  id: number;
  title: string;
  areaId: number | null;
  /** A task is done once. It is placed after the chores, so it never moves one. */
  once: boolean;
}

/** Where each country sits: spread round the globe, then pushed apart. */
function countryCentres(sizes: readonly number[]): Vec[] {
  const lats = [14, -20, 24, -10, 30, -30, 4, 20];
  const at = sizes.map((_, i) => vec(i * 137.5 * RAD, (lats[i % lats.length] as number) * RAD));
  for (let pass = 0; pass < 60; pass++) {
    at.forEach((here, i) => {
      let push: Vec = [0, 0, 0];
      at.forEach((there, j) => {
        if (i === j) return;
        const need = ((sizes[i] as number) + (sizes[j] as number)) * 0.98;
        const gap = angle(here, there);
        if (gap < need) push = add(push, add(here, there, -1), (need - gap) * 0.5);
      });
      const [lon, lat] = lonLat(norm(add(here, push, 0.5)));
      at[i] = vec(lon, Math.max(-34 * RAD, Math.min(38 * RAD, lat)));
    });
  }
  return at;
}

/**
 * A coast cut with scissors: straight cuts of uneven length. Where two
 * countries would meet, both stop short and leave a strait.
 */
function coastline(
  centre: Vec,
  size: number,
  others: readonly { centre: Vec; size: number }[],
  rand: () => number,
): CoastPoint[] {
  const waves = Array.from({ length: 4 }, (_, i) => ({
    n: i + 2,
    a: (0.2 / (i * 0.55 + 1)) * (0.5 + rand()),
    p: rand() * TAU,
  }));
  const points: CoastPoint[] = [];
  let b = rand() * 0.3;
  while (b < TAU + 0.05) {
    let r = 0.9 + (rand() - 0.5) * 0.24;
    for (const w of waves) r += w.a * Math.sin(b * w.n + w.p);
    let d = Math.max(size * 0.45, Math.min(size * 1.35, size * r));
    for (const o of others) {
      // Step back until this point is nearer its own centre than the other's.
      for (let k = 0; k < 24; k++) {
        const v = travel(centre, b, d);
        if (angle(v, centre) / size < angle(v, o.centre) / o.size - 0.13) break;
        d *= 0.95;
      }
    }
    points.push({ b, d });
    b += 0.1 + rand() * rand() * 0.42;
  }
  return points;
}

/** Of many random spots in a country, the one furthest from its other airports. */
function airportSpot(country: Country, coast: CoastPoint[], placed: Vec[], choreId: number): Vec {
  const rand = seeded(hash(`airport ${choreId}`));
  const reach = (b: number) =>
    0.84 *
    coast.reduce((near, p) => {
      const off = Math.abs(Math.atan2(Math.sin(p.b - b), Math.cos(p.b - b)));
      return off < 0.4 ? Math.min(near, p.d) : near;
    }, country.size);
  const [, middle] = lonLat(country.centre);
  let best = country.centre;
  let far = -1;
  for (let k = 0; k < 60; k++) {
    const b = rand() * TAU;
    const at = travel(country.centre, b, reach(b) * Math.sqrt(rand()));
    // The middle belongs to the country's name.
    const onName = Math.abs(lonLat(at)[1] - middle) < 0.075 ? 0.12 : 1;
    const d = Math.min(country.size, ...placed.map((q) => angle(q, at))) * onName;
    if (d > far) {
      far = d;
      best = at;
    }
  }
  return best;
}

/**
 * The map. A country's shape comes from its area's id, so a new name keeps it.
 * Its size comes from its repeating chores, so this week's tasks never move the
 * land.
 */
export function buildWorld(
  areas: readonly { id: number; name: string }[],
  pins: readonly ChorePin[],
): World {
  const chores = [...pins].sort((a, b) => Number(a.once) - Number(b.once) || a.id - b.id);
  const codes = airportCodes(chores);
  const inArea = (id: number | null) => chores.filter((c) => c.areaId === id);
  const plots: { id: number | null; name: string; chores: ChorePin[] }[] = [...areas]
    .sort((a, b) => a.id - b.id)
    .map((a) => ({ id: a.id, name: a.name, chores: inArea(a.id) }));
  const known = new Set(areas.map((a) => a.id));
  const loose = chores.filter((c) => c.areaId === null || !known.has(c.areaId));
  if (loose.length > 0) plots.push({ id: null, name: "Errands", chores: loose });

  const cap = Math.acos(1 - 0.92 / Math.max(3, plots.length));
  const repeating = (list: ChorePin[]) => list.filter((c) => !c.once).length;
  const mean = Math.max(1, repeating(chores) / Math.max(1, plots.length));
  const sizes = plots.map((p) =>
    Math.min(0.66, cap * Math.max(0.78, Math.min(1.18, 0.7 + (0.35 * repeating(p.chores)) / mean))),
  );
  const centres = countryCentres(sizes);
  const airports = new Map<number, Airport>();

  const countries = plots.map((plot, index): Country => {
    const rand = seeded(hash(`country ${plot.id}`));
    const country: Country = {
      id: plot.id,
      name: plot.name,
      islands: plot.id === null,
      index,
      centre: centres[index] as Vec,
      size: sizes[index] as number,
      lands: [],
      chores: plot.chores.map((c) => c.id),
    };
    const land = (id: number, at: Vec) =>
      airports.set(id, { id, code: codes.get(id) ?? "", country, at });

    if (country.islands) {
      const n = plot.chores.length;
      plot.chores.forEach((chore, k) => {
        const own = seeded(hash(`island ${chore.id}`));
        const at = travel(
          country.centre,
          k * 2.4 + own() * 0.6,
          country.size * (0.2 + 0.72 * Math.sqrt(k / n)),
        );
        country.lands.push({ centre: at, coast: coastline(at, 0.1 + own() * 0.05, [], own) });
        land(chore.id, at);
      });
      return country;
    }

    const others = plots
      .map((_, j) => ({ centre: centres[j] as Vec, size: sizes[j] as number }))
      .filter((_, j) => j !== index);
    const coast = coastline(country.centre, country.size, others, rand);
    country.lands.push({ centre: country.centre, coast });
    for (let k = 0; k < 3; k++) {
      const p = coast[Math.floor(rand() * coast.length)] as CoastPoint;
      const at = travel(country.centre, p.b, p.d + 0.09 + rand() * 0.04);
      const clear = others.every((o) => angle(at, o.centre) / o.size > 1.25);
      const size = 0.03 + rand() * 0.035;
      if (clear) country.lands.push({ centre: at, coast: coastline(at, size, [], rand) });
    }
    const placed: Vec[] = [];
    for (const chore of plot.chores) {
      const at = airportSpot(country, coast, placed, chore.id);
      placed.push(at);
      land(chore.id, at);
    }
    return country;
  });

  return { countries, airports };
}

/** How many land colours there are before they repeat. The islands have their own. */
export const LAND_COLOURS = 6;

/** The CSS colour of a country, the same one the globe prints it in. */
export const landColour = (country: Pick<Country, "islands" | "index">): string =>
  `var(--ja2-land-${country.islands ? "islands" : country.index % LAND_COLOURS})`;
