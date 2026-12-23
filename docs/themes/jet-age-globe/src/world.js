// The house as a small planet. Every area is a country, and every chore is an
// airport with a three-letter code. The same areas and chores always make the
// same map, so a family learns it.

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;

/** A small seeded random generator (mulberry32). */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ------------------------------------------------------------- vectors

const vec = (lon, lat) => {
  const c = Math.cos(lat);
  return [c * Math.sin(lon), Math.sin(lat), c * Math.cos(lon)];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
const lonLat = (v) => [Math.atan2(v[0], v[2]), Math.asin(Math.max(-1, Math.min(1, v[1])))];

/** The point a distance `d` from `v` in the compass direction `b`. */
function travel(v, b, d) {
  const east = norm(cross([0, 1, 0], v));
  const north = cross(v, east);
  const dir = add(
    [east[0] * Math.sin(b), east[1] * Math.sin(b), east[2] * Math.sin(b)],
    north,
    Math.cos(b),
  );
  return norm(add([v[0] * Math.cos(d), v[1] * Math.cos(d), v[2] * Math.cos(d)], dir, Math.sin(d)));
}

/** A point along the great circle from `a` to `b`. */
function slerp(a, b, t) {
  const w = angle(a, b);
  if (w < 1e-4) return a;
  const s = Math.sin(w);
  const p = Math.sin((1 - t) * w) / s;
  const q = Math.sin(t * w) / s;
  return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
}

// --------------------------------------------------------- airport codes

const SKIP = new Set(
  ("the a an and of to up out for in on with at off away put my our run wash wipe clean do " +
    "change fold take make feed water buy book pick check pack restock scrub mow return fix " +
    "find ask renew empty sweep vacuum tidy sort set clear load get everyones").split(" "),
);
/** Codes nobody wants on a luggage tag. */
const REFUSED = new Set(["SHT", "FCK", "CNT", "ASS", "TTS", "DCK", "CKS", "FKR", "PSS", "CRP"]);

/** A code for each chore, from its own letters. No two are the same. */
function airportCodes(chores) {
  const used = new Set();
  const codes = new Map();
  for (const chore of [...chores].sort((a, b) => a.id - b.id)) {
    const words = chore.title
      .toLowerCase()
      .replace(/[^a-z ]/g, "")
      .split(" ")
      .filter(Boolean);
    const named = words.filter((w) => !SKIP.has(w));
    const word = (named[0] ?? words[0] ?? "xxx") + (named[1] ?? "");
    const rest = word.slice(1).split("");
    const hard = rest.filter((c, i) => !"aeiou".includes(c) && c !== rest[i - 1]);
    const pool = [...hard, ...rest, ..."xyzabcdefg"];
    let code = null;
    for (let gap = 1; !code && gap < pool.length; gap++) {
      for (let i = 0; !code && i + gap < pool.length; i++) {
        const tryIt = (word[0] + pool[i] + pool[i + gap]).toUpperCase();
        if (!used.has(tryIt) && !REFUSED.has(tryIt)) code = tryIt;
      }
    }
    used.add(code);
    codes.set(chore.id, code);
  }
  return codes;
}

// ------------------------------------------------------------- the map

/** Where each country sits: spread round the globe, then pushed apart. */
function countryCentres(sizes) {
  const lats = [14, -20, 24, -10, 30, -30, 4, 20];
  const at = sizes.map((_, i) => vec(i * 137.5 * RAD, lats[i % lats.length] * RAD));
  for (let pass = 0; pass < 60; pass++) {
    for (let i = 0; i < at.length; i++) {
      let push = [0, 0, 0];
      for (let j = 0; j < at.length; j++) {
        if (i === j) continue;
        const need = (sizes[i] + sizes[j]) * 0.98;
        const gap = angle(at[i], at[j]);
        if (gap < need) push = add(push, add(at[i], at[j], -1), (need - gap) * 0.5);
      }
      const moved = norm(add(at[i], push, 0.5));
      const [lon, lat] = lonLat(moved);
      at[i] = vec(lon, Math.max(-34 * RAD, Math.min(38 * RAD, lat)));
    }
  }
  return at;
}

/**
 * A coast cut with scissors: straight cuts of uneven length. Where two
 * countries would meet, both stop short and leave a strait.
 */
function coastline(centre, size, others, rand) {
  const waves = Array.from({ length: 4 }, (_, i) => ({
    n: i + 2,
    a: (0.2 / (i * 0.55 + 1)) * (0.5 + rand()),
    p: rand() * TAU,
  }));
  const points = [];
  let b = rand() * 0.3;
  while (b < TAU + 0.05) {
    let r = 0.9 + (rand() - 0.5) * 0.24;
    for (const w of waves) r += w.a * Math.sin(b * w.n + w.p);
    let d = Math.max(size * 0.45, Math.min(size * 1.35, size * r));
    for (const o of others) {
      // Step back until this point is nearer its own centre than the other's.
      for (let k = 0; k < 24; k++) {
        const v = travel(centre, b, d);
        const mine = angle(v, centre) / size;
        const theirs = angle(v, o.centre) / o.size;
        if (mine < theirs - 0.13) break;
        d *= 0.95;
      }
    }
    points.push({ b, d });
    b += 0.1 + rand() * rand() * 0.42;
  }
  return points;
}

function buildWorld(areas, chores) {
  const codes = airportCodes(chores);
  const countries = areas.map((a) => ({
    ...a,
    chores: chores.filter((c) => c.areaId === a.id).sort((x, y) => x.id - y.id),
  }));
  const loose = chores.filter((c) => c.areaId === null).sort((x, y) => x.id - y.id);
  if (loose.length > 0) {
    countries.push({ id: null, name: "Errands", islands: true, chores: loose });
  }

  const cap = Math.acos(1 - 0.92 / Math.max(3, countries.length));
  const mean = chores.length / Math.max(1, countries.length);
  const sizes = countries.map((c) =>
    Math.min(0.66, cap * Math.max(0.78, Math.min(1.18, 0.7 + (0.35 * c.chores.length) / mean))),
  );
  const centres = countryCentres(sizes);
  const airports = new Map();

  countries.forEach((c, i) => {
    const rand = seeded(hash(c.name) + (c.id ?? 0) * 977);
    c.index = i;
    c.centre = centres[i];
    c.size = sizes[i];
    c.lands = [];
    const others = countries
      .map((_, j) => ({ centre: centres[j], size: sizes[j] }))
      .filter((_, j) => j !== i);

    if (c.islands) {
      c.chores.forEach((chore, k) => {
        const n = c.chores.length;
        const at = travel(c.centre, k * 2.4 + rand(), c.size * (0.2 + 0.72 * Math.sqrt(k / n)));
        const size = 0.1 + rand() * 0.05;
        c.lands.push({ centre: at, coast: coastline(at, size, [], rand) });
        airports.set(chore.id, { chore, country: c, code: codes.get(chore.id), at });
      });
      return;
    }

    const coast = coastline(c.centre, c.size, others, rand);
    c.lands.push({ centre: c.centre, coast });
    for (let k = 0; k < 3; k++) {
      const p = coast[Math.floor(rand() * coast.length)];
      const at = travel(c.centre, p.b, p.d + 0.09 + rand() * 0.04);
      const clear = others.every((o) => angle(at, o.centre) / o.size > 1.25);
      const size = 0.03 + rand() * 0.035;
      if (clear) c.lands.push({ centre: at, coast: coastline(at, size, [], rand) });
    }

    // Airports: of many random spots, keep the one furthest from the rest.
    const placed = [];
    const reach = (b) => {
      const near = coast.reduce((m, p) => {
        const off = Math.abs(Math.atan2(Math.sin(p.b - b), Math.cos(p.b - b)));
        return off < 0.4 ? Math.min(m, p.d) : m;
      }, c.size);
      return near * 0.84;
    };
    for (const chore of c.chores) {
      let best = null;
      let far = -1;
      for (let k = 0; k < 60; k++) {
        const b = rand() * TAU;
        const at = travel(c.centre, b, reach(b) * Math.sqrt(rand()));
        // The middle belongs to the country's name.
        const [, lat] = lonLat(at);
        const [, mid] = lonLat(c.centre);
        const name = Math.abs(lat - mid) < 0.075 ? 0.12 : 1;
        const d = Math.min(c.size, ...placed.map((q) => angle(q, at))) * name;
        if (d > far) {
          far = d;
          best = at;
        }
      }
      placed.push(best);
      airports.set(chore.id, { chore, country: c, code: codes.get(chore.id), at: best });
    }
  });

  return { countries, airports };
}
