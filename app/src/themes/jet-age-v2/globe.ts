// The globe. sphere.ts draws the ball and the view. This file moves the camera,
// and draws the airports, routes and planes on a second canvas on top, so their
// type stays sharp. Nothing draws while nothing changes.

import type { Mode } from "../../../shared/themes.ts";
import { INKS, type Inks, LIT } from "./inks.ts";
import { JET_LINE, JET_SMALL_LINE } from "./jet.ts";
import { landInk, wrapLon } from "./printMap.ts";
import { type Camera, createSphere } from "./sphere.ts";
import {
  add,
  angle,
  type Country,
  cross,
  lonLat,
  norm,
  RAD,
  slerp,
  TAU,
  travel,
  type Vec,
  vec,
  type World,
} from "./world.ts";

export interface Route {
  a: Vec;
  b: Vec;
  by: number;
  colour: string;
  /** Today's routes are drawn heavier. */
  today: boolean;
  /** Bends repeat trips apart, so each one shows. */
  bow: number;
  /** The long way, once round the world, for the end of the minimum. */
  around: boolean;
}

export interface AirportState {
  due: boolean;
  done: boolean;
  by: number | null;
  colour: string | null;
}

export interface Plane {
  by: number;
  colour: string;
  at: Vec;
  /** On a chore now, so it circles over it. */
  air: boolean;
  /** Its place beside other planes parked at the same airport. */
  slot: number;
}

export interface GlobeState {
  airports: ReadonlyMap<number, AirportState>;
  routes: readonly Route[];
  planes: readonly Plane[];
  /** The airport drawn big. */
  focus: number | null;
  /** Show only this person's routes. */
  only: number | null;
}

export interface Flight {
  from: Vec;
  to: Vec;
  by: number;
  colour: string;
  around?: boolean;
  /** Above 1 is faster, for several chores ticked in a row. */
  hurry?: number;
  /** Turn the globe to follow it. Off for someone else's chore. */
  follow?: boolean;
}

interface FlightNow extends Required<Flight> {
  t: number;
  settle: number;
  lift: number;
}

interface Point {
  x: number;
  y: number;
  z: number;
}

interface Anim {
  name: string | null;
  ms: number;
  step: (eased: number, t: number) => void;
  ease: (t: number) => number;
  done: (() => void) | undefined;
  start: number;
}

export type View = Pick<Camera, "r" | "x" | "y" | "dip" | "sink">;

const BOW = 0.05;
/** How far from its chore a circling plane flies, and how long one round takes. */
const HOLD_RADIUS = 0.13;
const HOLD_MS = 7000;
/** The camera never looks closer to a pole than this. */
const LAT_MAX = 0.7;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 4;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A point on a leg. `bow` bends it sideways. `around` goes east all the way
 * round the world, near a parallel, before it lands.
 */
function along(a: Vec, b: Vec, t: number, bow: number, around: boolean): Vec {
  if (around) {
    const [lonA, latA] = lonLat(a);
    const [lonB, latB] = lonLat(b);
    const turn = TAU + wrapLon(lonB - lonA);
    return vec(lonA + turn * t, latA + (latB - latA) * t + Math.sin(TAU * t) * 0.16);
  }
  return norm(add(slerp(a, b, t), norm(cross(a, b)), Math.sin(Math.PI * t) * bow));
}

export type Globe = ReturnType<typeof createGlobe>;

export function createGlobe({
  canvas,
  overlay,
  holding,
  onTap,
}: {
  canvas: HTMLCanvasElement;
  overlay: HTMLCanvasElement;
  /** Holds the circling planes while the globe is still. They are CSS, so they cost no frames. */
  holding: HTMLElement;
  onTap: (hit: { chore: number } | { country: Country }) => void;
}) {
  const g = overlay.getContext("2d") as CanvasRenderingContext2D;
  const jet = new Path2D(JET_LINE);
  const jetSmall = new Path2D(JET_SMALL_LINE);
  let world: World = { countries: [], airports: new Map() };
  let W = 0;
  let H = 0;
  let sceneH = 1;
  let dpr = 1;
  let mount = false;
  let mode: Mode = "light";
  let stopped = false;

  const cam: Camera = { lon: 0, lat: 0, r: 1, x: 0, y: 0, lamp: 0, tilt: -0.2, dip: 0, sink: 0 };
  let state: GlobeState = {
    airports: new Map(),
    routes: [],
    planes: [],
    focus: null,
    only: null,
  };
  const anims = new Set<Anim>();
  const flights: FlightNow[] = [];
  let dirty = true;
  let running = false;
  // The aurora moves only while something else does, so it costs nothing at rest.
  let wind = 0;
  let before = 0;
  let frames = 0;
  const born = performance.now();

  const sphere = createSphere(canvas, () => wake());

  // The map is printed as sharp as the biggest globe in this window needs, and no
  // sharper. A phone's is a quarter of the memory a full-size one would take.
  let largest = 160;
  const fitMap = () => {
    const wanted = Math.ceil((largest * dpr * TAU) / 512) * 512;
    sphere.setWorld(world, clamp(wanted, 2048, 4096));
  };

  // ------------------------------------------------------------ camera

  type Row = [number, number, number];
  let M: [Row, Row, Row] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const turn = new Float32Array(9);
  function matrix() {
    // Object to view: spin about the axis, look down by latitude, lean the axis.
    const [sl, cl] = [Math.sin(-cam.lon), Math.cos(-cam.lon)];
    const [sp, cp] = [Math.sin(cam.lat - cam.dip), Math.cos(cam.lat - cam.dip)];
    const [st, ct] = [Math.sin(cam.tilt), Math.cos(cam.tilt)];
    const pitched: [Row, Row, Row] = [
      [cl, 0, sl],
      [sp * sl, cp, -sp * cl],
      [-cp * sl, sp, cp * cl],
    ];
    const lean = (k: number) => [
      ct * (pitched[0][k] as number) - st * (pitched[1][k] as number),
      st * (pitched[0][k] as number) + ct * (pitched[1][k] as number),
    ];
    const [a, b, c] = [lean(0), lean(1), lean(2)];
    M = [
      [a[0] as number, b[0] as number, c[0] as number],
      [a[1] as number, b[1] as number, c[1] as number],
      pitched[2],
    ];
    // The shader needs view to object, which is the transpose, read by columns.
    turn.set(M.flat());
  }
  const place = (v: Vec, lift = 1): Point => {
    const [x, y, z] = M.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as Row;
    return { x: cam.x + x * lift * cam.r, y: cam.y - y * lift * cam.r, z };
  };
  const seen = (p: Point) => p.z > 0.02 || Math.hypot(p.x - cam.x, p.y - cam.y) > cam.r;

  // ------------------------------------------------------------ drawing

  /** Draws the part of a line in view. Under `least` px, a scrap at the edge of the globe is left out. */
  function strokePath(points: readonly Point[], width: number, colour: string, least = 0) {
    g.beginPath();
    let run: Point[] = [];
    const lay = () => {
      const [first, last] = [run[0], run.at(-1)];
      const whole = run.length === points.length;
      if (first && last && run.length > 1) {
        if (whole || Math.hypot(first.x - last.x, first.y - last.y) >= least) {
          g.moveTo(first.x, first.y);
          for (const p of run) g.lineTo(p.x, p.y);
        }
      }
      run = [];
    };
    for (const p of points) {
      if (seen(p)) run.push(p);
      else lay();
    }
    lay();
    g.lineWidth = width;
    g.strokeStyle = colour;
    g.stroke();
  }

  /** The points of a leg. `lift` raises it off the paper. */
  function leg(
    a: Vec,
    b: Vec,
    { bow = 0, lift = 0, from = 0, to = 1, steps = 40, around = false } = {},
  ): Point[] {
    return Array.from({ length: steps + 1 }, (_, i) => {
      const t = from + ((to - from) * i) / steps;
      return place(along(a, b, t, bow, around), 1 + Math.sin(Math.PI * t) ** 0.7 * lift);
    });
  }

  /** The steel meridian that holds the globe, marked in degrees, and its foot. */
  function drawMount(ink: Inks) {
    const { x, y, r } = cam;
    const inner = r * 1.035;
    const outer = r * 1.095;
    const [hi, middle, lo] = ink.steel;

    // The foot: a stem from the low end of the ring to a disc on the counter.
    const base = y + r * 1.33;
    const foot = g.createLinearGradient(x - r * 0.42, 0, x + r * 0.42, 0);
    for (const [stop, tone] of [
      [0, lo],
      [0.32, hi],
      [0.6, middle],
      [1, lo],
    ] as const) {
      foot.addColorStop(stop, tone);
    }
    g.fillStyle = ink.shadow;
    g.globalAlpha = 0.16;
    g.beginPath();
    g.ellipse(x + r * 0.09, base + r * 0.05, r * 0.52, r * 0.075, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = foot;
    g.beginPath();
    g.moveTo(x - r * 0.026, y + r * 1.06);
    g.lineTo(x + r * 0.026, y + r * 1.06);
    g.bezierCurveTo(x + r * 0.03, y + r * 1.24, x + r * 0.12, base - r * 0.03, x + r * 0.42, base);
    g.bezierCurveTo(
      x + r * 0.42,
      base + r * 0.055,
      x - r * 0.42,
      base + r * 0.055,
      x - r * 0.42,
      base,
    );
    g.bezierCurveTo(
      x - r * 0.12,
      base - r * 0.03,
      x - r * 0.03,
      y + r * 1.24,
      x - r * 0.026,
      y + r * 1.06,
    );
    g.fill();

    g.save();
    g.translate(x, y);
    g.rotate(-Math.PI / 2 - cam.tilt);
    const steel = g.createConicGradient(-0.2, 0, 0);
    for (const [stop, tone] of [
      [0, middle],
      [0.1, hi],
      [0.24, middle],
      [0.36, lo],
      [0.46, hi],
      [0.56, middle],
      [1, middle],
    ] as const) {
      steel.addColorStop(stop, tone);
    }
    g.beginPath();
    g.arc(0, 0, outer, -0.07, Math.PI + 0.07);
    g.arc(0, 0, inner, Math.PI + 0.07, -0.07, true);
    g.closePath();
    g.fillStyle = steel;
    g.fill();
    g.strokeStyle = ink.tick;
    g.fillStyle = ink.tick;
    g.lineCap = "butt";
    for (let deg = 0; deg <= 180; deg += 2) {
      const a = deg * RAD;
      const ten = deg % 10 === 0;
      g.lineWidth = ten ? 1.2 : 0.6;
      g.beginPath();
      g.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      const end = inner + (outer - inner) * (ten ? 0.42 : 0.24);
      g.lineTo(Math.cos(a) * end, Math.sin(a) * end);
      g.stroke();
      if (deg % 30 === 0 && deg > 0 && deg < 180) {
        g.save();
        g.translate(Math.cos(a) * (outer - r * 0.018), Math.sin(a) * (outer - r * 0.018));
        g.rotate(a + Math.PI / 2);
        g.font = `600 ${r * 0.03}px 'Special Gothic Variable'`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(String(Math.abs(90 - deg)), 0, 0);
        g.restore();
      }
    }
    for (const end of [1, -1]) {
      g.fillStyle = end === 1 ? hi : middle;
      g.beginPath();
      g.arc(end * r * 1.045, 0, r * 0.03, 0, TAU);
      g.fill();
      g.lineWidth = 1;
      g.stroke();
    }
    g.restore();
    g.lineCap = "round";
  }

  /** The window with no WebGL: a plain sky, and the same map drawn flat on a disc. */
  function drawFlat(ink: Inks) {
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, ink.sky[0]);
    sky.addColorStop(1, ink.sky[1]);
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    g.fillStyle = ink.sea;
    g.beginPath();
    g.arc(cam.x, cam.y, cam.r, 0, TAU);
    g.fill();
    for (const country of world.countries) {
      g.fillStyle = landInk(ink, country);
      for (const land of country.lands) {
        const points = land.coast.map((p) => place(travel(land.centre, p.b, p.d)));
        if (points.every((p) => p.z < 0)) continue;
        g.beginPath();
        points.forEach((p, i) => {
          // A point behind the globe slides out to its edge.
          const [dx, dy] = [p.x - cam.x, p.y - cam.y];
          const k = p.z < 0 ? cam.r / (Math.hypot(dx, dy) || 1) : 1;
          if (i === 0) g.moveTo(cam.x + dx * k, cam.y + dy * k);
          else g.lineTo(cam.x + dx * k, cam.y + dy * k);
        });
        g.closePath();
        g.fill();
      }
    }
  }

  function drawJet(
    p: Pick<Point, "x" | "y">,
    heading: number,
    size: number,
    colour: string,
    edge?: string,
  ) {
    g.save();
    g.translate(p.x, p.y);
    g.rotate(heading);
    g.scale(size / 100, size / 100);
    g.lineJoin = "round";
    const shape = size < 40 ? jetSmall : jet;
    if (edge) {
      g.lineWidth = 420 / size;
      g.strokeStyle = edge;
      g.stroke(shape);
    }
    g.fillStyle = colour;
    g.fill(shape);
    g.restore();
  }

  const sizeOf = () => clamp(cam.r / 230, 0.8, 1.35);

  /** Where a circling plane is, `ahead` radians further round than now. */
  function holdSpot(plane: Plane, turned: number): Point & { heading: number; under: Point } {
    const spot = (d: number) => place(travel(plane.at, turned + d, HOLD_RADIUS), 1.07);
    const [here, next] = [spot(0), spot(0.12)];
    return {
      ...here,
      heading: Math.atan2(next.y - here.y, next.x - here.x),
      under: place(travel(plane.at, turned, HOLD_RADIUS)),
    };
  }
  const holdTurn = (plane: Plane) =>
    (((performance.now() - born) % HOLD_MS) / HOLD_MS) * TAU + plane.by * 2;

  function drawAirports(ink: Inks, size: number) {
    // Back to front, so the nearest label wins.
    const dots = [...world.airports.values()]
      .map((a) => ({ a, p: place(a.at), s: state.airports.get(a.id) }))
      .filter((d) => d.p.z >= 0.06)
      .sort(
        (x, y) => Number(x.a.id === state.focus) - Number(y.a.id === state.focus) || x.p.z - y.p.z,
      );
    type Box = { x: number; y: number; w: number; h: number };
    const boxes: Box[] = [];
    const labels = new Map<number, { size: number; box: Box }>();
    for (const { a, p } of [...dots].reverse()) {
      // Decide which labels fit, nearest first.
      const big = a.id === state.focus;
      const h = (big ? 25 : 16) * size;
      g.font = `${h}px 'Special Gothic Condensed One'`;
      const w = g.measureText(a.code).width + 4;
      const gap = (big ? 13 : 10) * size;
      const right = { x: p.x + gap, y: p.y - h / 2, w, h };
      const left = { ...right, x: p.x - gap - w };
      const free = (box: Box) =>
        (big || box.x + box.w < W - 4) &&
        !boxes.some(
          (b) =>
            box.x < b.x + b.w && b.x < box.x + box.w && box.y < b.y + b.h && b.y < box.y + box.h,
        );
      const box = free(right) ? right : free(left) ? left : null;
      if (!box) continue;
      if (p.z > (mount ? 0.42 : 0.2)) labels.set(a.id, { size: h, box });
      boxes.push(box, { x: p.x - 7, y: p.y - 7, w: 14, h: 14 });
    }
    for (const { a, p, s } of dots) {
      const hidden = state.only !== null && s?.by !== state.only && !s?.due;
      const strength = Math.min(1, (p.z - 0.06) / 0.2) * (hidden ? 0.4 : 1);
      g.globalAlpha = strength;
      const big = a.id === state.focus;
      const r = (big ? 7.5 : s?.due || s?.done ? 5.4 : 3) * size;
      const disc = (radius: number, fill: string | CanvasGradient) => {
        g.beginPath();
        g.arc(p.x, p.y, radius, 0, TAU);
        g.fillStyle = fill;
        g.fill();
      };
      const code = a.country.islands
        ? ink.pin
        : (ink.code[a.country.index % ink.code.length] as string);
      if (s?.done) {
        if (mode === "dark") {
          const glow = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.6);
          glow.addColorStop(0, LIT.core);
          glow.addColorStop(1, LIT.edge);
          disc(r * 3.6, glow);
        }
        // Landed: a solid disc in the person's colour, ringed twice.
        disc(r + 3.4 * size, ink.pin);
        disc(r + 1.8 * size, mode === "dark" ? ink.hole : ink.casing);
        disc(r - 0.6 * size, s.colour ?? ink.pin);
      } else if (s?.due) {
        disc(r, ink.hole);
        g.lineWidth = (big ? 3.4 : 2.6) * size;
        g.strokeStyle = ink.pin;
        g.stroke();
      } else {
        disc(r, code);
      }
      const label = labels.get(a.id);
      if (label) {
        g.font = `${label.size}px 'Special Gothic Condensed One'`;
        g.textBaseline = "middle";
        g.textAlign = "left";
        // A halo in the land's own ink cuts any route that crosses the letters.
        g.lineWidth = 3 * size;
        g.strokeStyle = a.country.islands ? ink.sea : landInk(ink, a.country);
        g.globalAlpha = strength * 0.8;
        if (mode === "light" || !big) g.strokeText(a.code, label.box.x, p.y + 1);
        g.globalAlpha = strength;
        g.fillStyle = a.country.islands ? ink.seaCode : code;
        g.fillText(a.code, label.box.x, p.y + 1);
      }
      g.globalAlpha = 1;
    }
  }

  function drawFlight(f: FlightNow, ink: Inks, size: number) {
    const path = { bow: BOW, around: f.around, steps: f.around ? 120 : 40, to: f.t };
    if (f.settle < 1) {
      g.globalAlpha = 0.16 * (1 - f.settle);
      strokePath(leg(f.from, f.to, path), 4 * size, ink.shadow);
      g.globalAlpha = 1;
    }
    const trail = leg(f.from, f.to, { ...path, lift: f.lift * (1 - f.settle) });
    strokePath(trail, 6.2 * size, ink.casing);
    strokePath(trail, 3.4 * size, f.colour);
    if (f.t >= 1 && f.settle >= 1) return;
    const up = Math.sin(Math.PI * f.t);
    const nose = {
      bow: BOW,
      around: f.around,
      from: Math.max(0, f.t - 0.02),
      to: Math.min(1, f.t + 0.004),
      steps: 1,
    };
    const [p0, p1] = leg(f.from, f.to, { ...nose, lift: f.lift }) as [Point, Point];
    const [s0, s1] = leg(f.from, f.to, nose) as [Point, Point];
    const wide = (26 + 40 * up) * size;
    g.globalAlpha = 0.2;
    drawJet(
      { x: s1.x + 3 + up * 10, y: s1.y + 4 + up * 14 },
      Math.atan2(s1.y - s0.y, s1.x - s0.x),
      wide,
      ink.shadow,
    );
    g.globalAlpha = 1;
    if (seen(p1)) drawJet(p1, Math.atan2(p1.y - p0.y, p1.x - p0.x), wide, f.colour, ink.casing);
  }

  function draw() {
    frames++;
    matrix();
    const ink = INKS[mode];
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (sphere.ready) sphere.draw(cam, turn, dpr, [W, sceneH], wind);
    else drawFlat(ink);
    if (mount) drawMount(ink);
    const size = sizeOf();
    g.lineCap = "round";
    g.lineJoin = "round";

    for (const r of state.routes) {
      const points = leg(r.a, r.b, { bow: r.bow, around: r.around, steps: r.around ? 120 : 32 });
      g.globalAlpha = state.only !== null && r.by !== state.only ? 0.12 : 1;
      strokePath(points, (r.today ? 6.2 : 4.4) * size, ink.casing, 34);
      strokePath(points, (r.today ? 3.4 : 2.2) * size, r.colour, 34);
      g.globalAlpha = 1;
    }
    drawAirports(ink, size);
    for (const plane of state.planes) {
      if (flights.some((f) => f.by === plane.by)) continue;
      g.globalAlpha = state.only !== null && plane.by !== state.only ? 0.3 : 1;
      if (plane.air) {
        // Still: the CSS planes take over. See park().
        if (anims.size > 0 || calm()) {
          const p = holdSpot(plane, holdTurn(plane));
          if (p.z > 0.1) {
            const alpha = g.globalAlpha;
            g.globalAlpha = alpha * 0.22;
            drawJet({ x: p.under.x + 5, y: p.under.y + 8 }, p.heading, 34 * size, ink.shadow);
            g.globalAlpha = alpha;
            drawJet(p, p.heading, 36 * size, plane.colour, ink.casing);
          }
        }
      } else {
        const p = place(plane.at);
        if (p.z > 0.1) {
          const x = p.x - plane.slot * 15 * size;
          drawJet({ x, y: p.y - 17 * size }, -0.7, 25 * size, plane.colour, ink.casing);
        }
      }
      g.globalAlpha = 1;
    }
    for (const f of flights) drawFlight(f, ink, size);
  }

  /**
   * Once the globe is still, each circling plane becomes one small element that
   * CSS moves along the circle. The browser moves it without this code, so
   * someone else's chore costs the phone almost nothing.
   */
  function park() {
    holding.replaceChildren();
    if (calm()) return;
    const ink = INKS[mode];
    const size = 36 * sizeOf();
    for (const plane of state.planes) {
      if (!plane.air || flights.some((f) => f.by === plane.by)) continue;
      const from = holdTurn(plane);
      const steps = 24;
      const spots = Array.from({ length: steps + 1 }, (_, i) =>
        holdSpot(plane, from + (i / steps) * TAU),
      );
      if (spots.some((p) => p.z < 0.1)) continue;
      let last = spots[0]?.heading ?? 0;
      const frames = spots.map((p) => {
        // Turn the short way, so the plane never spins round at the seam.
        last += wrapLon(p.heading - last);
        return {
          transform: `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) rotate(${last.toFixed(3)}rad)`,
        };
      });
      const el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      el.setAttribute("viewBox", "-55 -55 110 110");
      el.style.cssText = `width:${size * 1.1}px;height:${size * 1.1}px;margin:${-size * 0.55}px;opacity:${state.only !== null && plane.by !== state.only ? 0.3 : 1}`;
      const body = document.createElementNS("http://www.w3.org/2000/svg", "path");
      body.setAttribute("d", JET_SMALL_LINE);
      body.setAttribute("fill", plane.colour);
      body.setAttribute("stroke", ink.casing);
      el.append(body);
      holding.append(el);
      el.animate(frames, { duration: HOLD_MS, iterations: Number.POSITIVE_INFINITY });
    }
  }

  // ------------------------------------------------------------ motion

  function tick(now: number) {
    if (stopped) return;
    wind += Math.min(60, now - before) / 1000;
    before = now;
    // A set, because an animation that ends may start the next one from here.
    for (const a of anims) {
      const t = a.ms === 0 ? 1 : clamp((now - a.start) / a.ms, 0, 1);
      a.step(a.ease(t), t);
      dirty = true;
      if (t < 1) continue;
      anims.delete(a);
      a.done?.();
    }
    if (dirty) {
      dirty = false;
      draw();
    }
    if (anims.size > 0 || dirty) requestAnimationFrame(tick);
    else {
      running = false;
      park();
    }
  }

  function wake() {
    dirty = true;
    if (running || stopped) return;
    running = true;
    holding.replaceChildren();
    requestAnimationFrame(tick);
  }

  function animate(
    name: string | null,
    ms: number,
    step: Anim["step"],
    { ease = easeInOut, done }: { ease?: Anim["ease"]; done?: () => void } = {},
  ) {
    if (name) for (const a of anims) if (a.name === name) anims.delete(a);
    anims.add({ name, ms, step, ease, done, start: performance.now() });
    wake();
  }

  function turnTo(v: Vec, ms = 900, ease = easeInOut) {
    const [lon, lat] = lonLat(v);
    const from = { lon: cam.lon, lat: cam.lat };
    const dLon = wrapLon(lon - from.lon);
    const dLat = clamp(lat, -LAT_MAX, LAT_MAX) - from.lat;
    animate(
      "turn",
      calm() ? 0 : ms,
      (e) => {
        cam.lon = from.lon + dLon * e;
        cam.lat = from.lat + dLat * e;
      },
      { ease },
    );
  }

  /** One leg: take off, cross, land. Resolves when the wheels touch. */
  function fly({
    from,
    to,
    by,
    colour,
    around = false,
    hurry = 1,
    follow = true,
  }: Flight): Promise<void> {
    const w = angle(from, to);
    if (calm() || (w < 0.01 && !around)) {
      if (follow) turnTo(to, 0);
      return Promise.resolve();
    }
    return new Promise((land) => {
      const f: FlightNow = {
        from,
        to,
        by,
        colour,
        around,
        hurry,
        follow,
        t: 0,
        settle: 0,
        lift: around ? 0.16 : 0.08 + w * 0.12,
      };
      flights.push(f);
      const ms = (around ? 3400 : 950 + Math.min(1, w / 2) * 650) / hurry;
      if (follow) {
        const start = { lon: cam.lon, lat: cam.lat };
        const finish = lonLat(to);
        let last = cam.lon + wrapLon(lonLat(from)[0] - cam.lon);
        animate("turn", ms, (e, t) => {
          if (around) {
            // The camera sits a little ahead of the plane, so you see where it is going.
            const at = lonLat(along(from, to, e, BOW, true));
            last += wrapLon(at[0] - last);
            const on = Math.min(1, t * 4);
            const ahead = 0.42 * Math.sin(Math.PI * t);
            cam.lon = mix(start.lon, last + ahead, on * on * (3 - 2 * on));
            cam.lat = mix(start.lat, clamp(at[1], -LAT_MAX, LAT_MAX), on);
            return;
          }
          cam.lon = start.lon + wrapLon(finish[0] - start.lon) * e;
          cam.lat = mix(start.lat, clamp(finish[1], -LAT_MAX, LAT_MAX), e);
        });
      }
      animate(
        null,
        ms,
        (e, t) => {
          f.t = around ? e : mix(t * t * (3 - 2 * t), t, 0.35);
        },
        {
          done: () => {
            land();
            animate(
              null,
              260,
              (e) => {
                f.settle = e;
              },
              { done: () => flights.splice(flights.indexOf(f), 1) },
            );
          },
        },
      );
    });
  }

  // ------------------------------------------------------------ hands

  let grab: {
    x: number;
    y: number;
    x0: number;
    y0: number;
    vx: number;
    moved: boolean;
    at: number;
  } | null = null;
  const down = (e: PointerEvent) => {
    for (const a of anims) if (a.name === "turn") anims.delete(a);
    grab = {
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      vx: 0,
      moved: false,
      at: performance.now(),
    };
  };
  const move = (e: PointerEvent) => {
    if (!grab) return;
    if (!grab.moved && Math.hypot(e.clientX - grab.x0, e.clientY - grab.y0) < 6) return;
    if (!grab.moved) overlay.setPointerCapture(e.pointerId);
    grab.moved = true;
    const dx = (e.clientX - grab.x) / cam.r;
    cam.lon -= dx;
    cam.lat = clamp(cam.lat + (e.clientY - grab.y) / cam.r, -0.8, 0.8);
    const now = performance.now();
    grab.vx = mix(grab.vx, -dx / Math.max(1, now - grab.at), 0.5);
    grab.at = now;
    grab.x = e.clientX;
    grab.y = e.clientY;
    wake();
  };
  const up = (e: PointerEvent) => {
    if (!grab) return;
    const { moved, vx } = grab;
    grab = null;
    if (moved) {
      // It coasts to a stop, never more than a quarter turn or so.
      const from = cam.lon;
      const thrown = clamp(vx * 420, -1.5, 1.5);
      if (!calm()) {
        animate(
          "turn",
          1300,
          (t) => {
            cam.lon = from + thrown * t;
          },
          { ease: easeOut },
        );
      }
      return;
    }
    const box = overlay.getBoundingClientRect();
    tap(e.clientX - box.left, e.clientY - box.top);
  };
  const drop = () => {
    grab = null;
  };

  function tap(x: number, y: number) {
    matrix();
    let hit: number | null = null;
    let near = 26;
    for (const a of world.airports.values()) {
      const p = place(a.at);
      if (p.z < 0.15) continue;
      const d = Math.min(Math.hypot(p.x - x, p.y - y), Math.hypot(p.x + 18 - x, p.y - y));
      if (d < near) {
        near = d;
        hit = a.id;
      }
    }
    if (hit !== null) return onTap({ chore: hit });
    const px = (x - cam.x) / cam.r;
    const py = -(y - cam.y) / cam.r;
    const rr = px * px + py * py;
    if (rr >= 1) return;
    const view: Row = [px, py, Math.sqrt(1 - rr)];
    const at = [0, 1, 2].map(
      (i) =>
        (M[0][i] as number) * view[0] +
        (M[1][i] as number) * view[1] +
        (M[2][i] as number) * view[2],
    ) as unknown as Vec;
    let best: Country | null = null;
    let least = 1.16;
    for (const country of world.countries) {
      const d = angle(at, country.centre) / country.size;
      if (d < least) {
        least = d;
        best = country;
      }
    }
    if (best) onTap({ country: best });
  }

  overlay.addEventListener("pointerdown", down);
  overlay.addEventListener("pointermove", move);
  overlay.addEventListener("pointerup", up);
  overlay.addEventListener("pointercancel", drop);

  // ------------------------------------------------------------

  return {
    cam,
    get frames() {
      return frames;
    },
    /** How many airports, routes and planes are up, for a test page to read. */
    get state() {
      return state;
    },
    setWorld(next: World) {
      world = next;
      fitMap();
      wake();
    },
    setState(next: GlobeState) {
      state = next;
      wake();
    },
    /** The size of the window, and how much of it the mountains are drawn for. */
    resize(w: number, h: number, scene: number, stand: boolean) {
      W = w;
      H = h;
      sceneH = scene;
      mount = stand;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      largest = Math.min(300, w * (stand ? 0.5 : 0.55));
      fitMap();
      for (const c of [canvas, overlay]) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      wake();
    },
    /** Moves the camera to a view, from wherever it is. */
    see(view: View, ms: number) {
      const from = { ...cam };
      const glide = calm() || cam.r === 1 ? 0 : ms;
      animate("view", glide, (e) => {
        for (const k of ["r", "x", "y", "dip", "sink"] as const) cam[k] = mix(from[k], view[k], e);
      });
    },
    /** The lamp comes on like a filament: past full, then back. */
    lamp(next: Mode, ms = 620) {
      mode = next;
      sphere.need(next);
      const from = cam.lamp;
      const to = next === "dark" ? 1 : 0;
      animate("lamp", calm() ? 0 : ms, (e, t) => {
        cam.lamp = mix(from, to, e) + (to ? Math.sin(Math.PI * t) * 0.12 : 0);
      });
    },
    turnTo,
    /** Spins in and comes to rest, for the first moment. */
    arrive(v: Vec) {
      const [lon, lat] = lonLat(v);
      cam.lat = clamp(lat, -LAT_MAX, LAT_MAX);
      cam.lon = calm() ? lon : lon - 2.4;
      if (!calm()) turnTo(v, 1700, easeOut);
    },
    fly,
    wake,
    stop() {
      stopped = true;
      anims.clear();
      holding.replaceChildren();
      overlay.removeEventListener("pointerdown", down);
      overlay.removeEventListener("pointermove", move);
      overlay.removeEventListener("pointerup", up);
      overlay.removeEventListener("pointercancel", drop);
      sphere.stop();
    },
  };
}
