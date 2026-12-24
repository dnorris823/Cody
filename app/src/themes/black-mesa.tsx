import { type CSSProperties, useEffect, useRef, useState } from "react";
import type { AmbientProps, CelebrationProps, DayBrief, DoneMarkProps } from "./touches.ts";

// Black Mesa's touches. The plan is docs/themes/black-mesa.md. Every colour
// and shape lives in black-mesa.css except the cascade, which draws on a
// canvas and so keeps its colours here.

// ---------------------------------------------------------------- greeting

/** "Rise and shine" before 9 in the morning. Otherwise the app's own. */
export function blackMesaGreeting(hour: number): string | null {
  return hour >= 4 && hour < 9 ? "Rise and shine" : null;
}

// ---------------------------------------------------------------- crowbar

/**
 * The done mark: a forged red crowbar swings down and comes to rest across
 * the lamp, sparks, and leaves. With less motion it rests there, still.
 */
export function BlackMesaCrowbar({ reducedMotion }: DoneMarkProps) {
  return (
    <span className={`bm-crowbar${reducedMotion ? " still" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 120 44" aria-hidden="true">
        <g fill="none" strokeLinejoin="miter">
          <path d="M12 30 H96" stroke="#260804" strokeWidth="9" />
          <path d="M12 30 H96" stroke="#a3241a" strokeWidth="6.5" />
          <path d="M14 28.2 H95" stroke="#e2654a" strokeWidth="1.3" />
          <path
            d="M95 30 C110 30 113 12 101 8.5 C96 7 92 9.5 91 13"
            stroke="#260804"
            strokeWidth="9"
          />
          <path
            d="M95 30 C110 30 113 12 101 8.5 C97.5 7.6 95 8.4 93.5 10"
            stroke="#a3241a"
            strokeWidth="6.5"
          />
          <path d="M93.8 9.8 C92.4 11 91.6 12 91.2 13.6" stroke="#bcc5c7" strokeWidth="6.5" />
          <path d="M91.2 13 L95 16.4" stroke="#260804" strokeWidth="2.6" />
          <path d="M13 30 L4 34" stroke="#260804" strokeWidth="9" />
          <path d="M13 30 L4 34" stroke="#bcc5c7" strokeWidth="6.5" />
          <path d="M3.2 33.6 L6 31.8" stroke="#260804" strokeWidth="1.6" />
        </g>
        <g className="bm-spark">
          <line x1="40" y1="20" x2="36" y2="8" />
          <line x1="46" y1="21" x2="54" y2="11" />
          <line x1="34" y1="24" x2="24" y2="17" />
          <line x1="50" y1="26" x2="60" y2="22" />
        </g>
      </svg>
    </span>
  );
}

// ---------------------------------------------------------------- cascade

type Point = [number, number];

/** A jagged bolt from one point to another, by midpoint displacement. */
function bolt(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  rough: number,
  edge: string | null,
) {
  let pts: Point[] = [from, to];
  for (let pass = 0; pass < 5; pass++) {
    const next: Point[] = [pts[0] as Point];
    for (let j = 1; j < pts.length; j++) {
      const [ax, ay] = pts[j - 1] as Point;
      const [bx, by] = pts[j] as Point;
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const off = (Math.random() - 0.5) * len * rough;
      next.push([
        (ax + bx) / 2 + (-(by - ay) / len) * off,
        (ay + by) / 2 + ((bx - ax) / len) * off,
      ]);
      next.push([bx, by]);
    }
    pts = next;
  }
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(...(pts[0] as Point));
    for (const p of pts.slice(1)) ctx.lineTo(...p);
  };
  if (edge) {
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = edge;
    ctx.lineWidth += 2.4;
    trace();
    ctx.stroke();
    ctx.restore();
  }
  trace();
  ctx.stroke();
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));

/**
 * One frame of the cascade, at t from 0 to 1. First the spectrometer beam,
 * with rings riding it. It fails at about a quarter of the way and blows out
 * into a portal sphere, which collapses with a flash at the end.
 */
function drawCascade(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  light: boolean,
) {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h * 0.46;
  const beam = clamp(t / 0.1) * (1 - clamp((t - 0.3) / 0.12));
  const grow = clamp((t - 0.26) / 0.16);
  const R = 74 * (1 - (1 - grow) ** 3) * (1 - clamp((t - 0.8) / 0.1));
  const wash = clamp(t / 0.15) * (1 - clamp((t - 0.9) / 0.1));

  // The room dims, so the cascade plays against dark in both modes.
  ctx.fillStyle = light ? `rgba(16, 24, 14, ${0.58 * wash})` : `rgba(18, 44, 12, ${0.46 * wash})`;
  ctx.fillRect(0, 0, w, h);

  if (beam > 0) {
    const pulse = 1 + Math.sin(t * 90) * 0.25 * clamp(t / 0.3);
    const bw = (6 + 22 * clamp(t / 0.3)) * pulse * beam;
    const halo = ctx.createLinearGradient(cx - bw * 3, 0, cx + bw * 3, 0);
    halo.addColorStop(0, "rgba(108, 255, 90, 0)");
    halo.addColorStop(0.5, `rgba(150, 255, 90, ${0.55 * beam})`);
    halo.addColorStop(1, "rgba(108, 255, 90, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(cx - bw * 3, 0, bw * 6, h);
    const core = ctx.createLinearGradient(cx - bw / 2, 0, cx + bw / 2, 0);
    core.addColorStop(0, "rgba(216, 255, 74, 0)");
    core.addColorStop(0.3, `rgba(216, 255, 74, ${beam})`);
    core.addColorStop(0.5, `rgba(255, 255, 240, ${beam})`);
    core.addColorStop(0.7, `rgba(216, 255, 74, ${beam})`);
    core.addColorStop(1, "rgba(216, 255, 74, 0)");
    ctx.fillStyle = core;
    ctx.fillRect(cx - bw / 2, 0, bw, h);
    ctx.shadowColor = "#b6f04a";
    ctx.shadowBlur = 12;
    ctx.strokeStyle = `rgba(233, 255, 166, ${0.85 * beam})`;
    ctx.lineWidth = 2.2;
    for (let k = 0; k < 4; k++) {
      const y = ((k / 4 + t * 2.2) % 1) * h;
      ctx.beginPath();
      ctx.ellipse(cx, y, bw * 1.9 + 14, 6 + bw * 0.25, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }

  if (R > 1) {
    const st = clamp((t - 0.28) / 0.5);
    ctx.strokeStyle = `rgba(214, 255, 122, ${0.55 * (1 - st)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, st * w * 1.05, 0, Math.PI * 2);
    ctx.stroke();
    if (light) {
      const dim = ctx.createRadialGradient(cx, cy, R * 0.5, cx, cy, R * 4);
      dim.addColorStop(0, "rgba(14, 24, 8, 0.7)");
      dim.addColorStop(0.6, "rgba(14, 24, 8, 0.35)");
      dim.addColorStop(1, "rgba(14, 24, 8, 0)");
      ctx.fillStyle = dim;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.6);
    glow.addColorStop(0, "rgba(255, 255, 236, 1)");
    glow.addColorStop(0.22, "rgba(226, 255, 140, 0.95)");
    glow.addColorStop(0.4, "rgba(150, 236, 80, 0.55)");
    glow.addColorStop(1, "rgba(60, 150, 50, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 2.6, 0, Math.PI * 2);
    ctx.fill();

    const edge = light ? "rgba(40, 70, 0, 0.75)" : null;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const a2 = a + (Math.random() - 0.5) * 1.6;
      const r1 = R * (0.55 + Math.random() * 0.3);
      const r2 = R * (1.15 + Math.random() * 0.9);
      const blue = i % 4 === 0;
      ctx.shadowColor = blue ? "#9ed6ff" : "#b6f04a";
      ctx.shadowBlur = 10;
      ctx.strokeStyle = blue ? "rgba(214, 240, 255, 0.95)" : "rgba(244, 255, 210, 0.95)";
      ctx.lineWidth = 1.6;
      bolt(
        ctx,
        [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1],
        [cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2],
        0.55,
        edge,
      );
    }
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = R * (3 + Math.random() * 1.6);
      ctx.shadowColor = "#b6f04a";
      ctx.shadowBlur = 14;
      ctx.strokeStyle = "rgba(240, 255, 200, 0.9)";
      ctx.lineWidth = 2;
      bolt(ctx, [cx, cy], [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.2], 0.38, edge);
    }
    for (let k = 0; k < 2; k++) {
      ctx.strokeStyle = k ? "rgba(158, 214, 255, 0.85)" : "rgba(214, 255, 122, 0.9)";
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2.5;
      for (let s = 0; s < 3; s++) {
        const a0 = s * 2.1 + t * (k ? -7 : 6);
        ctx.beginPath();
        ctx.ellipse(cx, cy, R * 1.5, R * 0.42, k ? 0.5 : -0.35, a0, a0 + 1.2);
        ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;
  }

  if (t > 0.26) {
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2 + i;
      const d = (50 + ((i * 53) % 240)) * clamp(t - 0.26) + R;
      const alpha = Math.max(0, 1 - t * (0.7 + (i % 5) * 0.1));
      ctx.fillStyle =
        i % 4 === 0 ? `rgba(158, 214, 255, ${alpha})` : `rgba(214, 255, 122, ${alpha})`;
      ctx.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2 + (i % 3), 2 + (i % 3));
    }
  }

  if (t > 0.86 && t < 0.98) {
    const flash = 1 - Math.abs(t - 0.9) / 0.08;
    ctx.fillStyle = `rgba(240, 255, 210, ${Math.max(0, flash) * (light ? 0.45 : 0.7)})`;
    ctx.fillRect(0, 0, w, h);
  }
}

/** The celebration: the resonance cascade, on one canvas. */
export function BlackMesaCascade({ mode, durationMs }: CelebrationProps) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    el.width = w * dpr;
    el.height = h * dpr;
    ctx.scale(dpr, dpr);
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      drawCascade(ctx, w, h, t, mode === "light");
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [mode, durationMs]);

  return (
    <div className="bm-cascade" aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  );
}

// ---------------------------------------------------------------- boot

const BOOT_KEY = "cody.black-mesa.boot";
/** How long the boot stays before it lifts on its own. A tap ends it sooner. */
const BOOT_MS = 3400;
const LIFT_MS = 340;

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const count = (n: number) => WORDS[n] ?? String(n);

function today(now = new Date()): string {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function bootedToday(): boolean {
  try {
    return localStorage.getItem(BOOT_KEY) === today();
  } catch {
    return false;
  }
}

function markBooted() {
  try {
    localStorage.setItem(BOOT_KEY, today());
  } catch {
    // No storage. The boot may show again today, which is harmless.
  }
}

/** "7:02 a.m." */
function clock(now: Date): string {
  const h = now.getHours();
  const m = String(now.getMinutes()).padStart(2, "0");
  return `${h % 12 || 12}:${m} ${h < 12 ? "a.m." : "p.m."}`;
}

function hello(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** The tram's welcome, with the time and what is waiting. */
export function announce(day: DayBrief, now: Date): string {
  const waiting =
    day.dueTonight === 0
      ? "Nothing is waiting in Sector C"
      : `${count(day.dueTonight)} ${day.dueTonight === 1 ? "chore is" : "chores are"} waiting in Sector C`;
  const { total, done } = day.minimum;
  const minimum =
    total === 0
      ? "."
      : done >= total
        ? ", and the minimum is done."
        : `, and the minimum tonight is ${count(total).toLowerCase()}.`;
  return `${hello(now.getHours())}, ${day.name}. The time is ${clock(now)} ${waiting}${minimum}`;
}

/**
 * The first open of the day: the suit boots over the app. Once a day, never
 * with less motion, and any tap or key ends it.
 */
export function BlackMesaBoot({ reducedMotion, loadDay }: AmbientProps) {
  const [day, setDay] = useState<DayBrief | null>(null);
  const [lifting, setLifting] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (reducedMotion || bootedToday()) return;
    let live = true;
    loadDay()
      .then((d) => {
        if (!live) return;
        markBooted();
        setDay(d);
      })
      .catch(() => {
        // No day, no boot. The app works the same without it.
      });
    return () => {
      live = false;
    };
  }, [reducedMotion, loadDay]);

  useEffect(() => {
    if (!day || gone) return;
    const lift = () => setLifting(true);
    const auto = setTimeout(lift, BOOT_MS);
    window.addEventListener("keydown", lift);
    return () => {
      clearTimeout(auto);
      window.removeEventListener("keydown", lift);
    };
  }, [day, gone]);

  useEffect(() => {
    if (!lifting) return;
    const timer = setTimeout(() => setGone(true), LIFT_MS);
    return () => clearTimeout(timer);
  }, [lifting]);

  if (!day || gone || reducedMotion) return null;

  const { total, done } = day.minimum;
  const stops = Math.min(total, 8);
  const lines: [string, string][] = [
    ["Chore monitoring", "On"],
    ...(day.points === null ? [] : [["Points ledger", "On"] satisfies [string, string]]),
    ["Calendar link", "Read-only"],
    ["Cody", "Standing by"],
  ];
  const cells = (lit: number) =>
    Array.from({ length: 8 }, (_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: eight fixed cells that never reorder
      <i key={i} className={i < lit ? "on" : undefined} />
    ));
  const step = (i: number) => ({ "--i": i }) as CSSProperties;

  return (
    <div
      className={`bm-boot${lifting ? " lifting" : ""}`}
      aria-hidden="true"
      onPointerDown={() => setLifting(true)}
    >
      <div className="bm-boot-top">
        <div className="bm-boot-sweep" />
        <p className="bm-boot-announce" style={step(1)}>
          {announce(day, new Date())}
        </p>
        <p className="bm-boot-title" style={step(2)}>
          Household protective system
        </p>
        <ol className="bm-boot-list">
          {lines.map(([label, value], i) => (
            <li key={label} style={step(3 + i)}>
              <span>{label}</span>
              <b>{value}</b>
            </li>
          ))}
        </ol>
        {stops > 0 && (
          <div className="bm-boot-route" style={step(8)}>
            <div className="bm-boot-line" style={{ "--lit": done / total } as CSSProperties}>
              {Array.from({ length: stops }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: stops never reorder
                <span key={i} className={i < done ? "lit" : undefined} />
              ))}
            </div>
            <p>
              <span>Tonight's minimum</span>
              <span>
                {Math.min(done, total)} of {total} done
              </span>
            </p>
          </div>
        )}
        <p className="bm-boot-bye" style={step(9)}>
          Have a very safe day.
        </p>
      </div>
      <div className="bm-boot-hud" style={step(10)}>
        <div className="bm-hudbox">
          <small>Due</small>
          <span>{day.dueTonight}</span>
          <div className="bm-cells">{cells(Math.min(8, day.dueTonight))}</div>
        </div>
        {day.points !== null && (
          <div className="bm-hudbox">
            <small>Points</small>
            <span>{day.points}</span>
            <div className="bm-cells">{cells(Math.min(8, Math.ceil(day.points / 10)))}</div>
          </div>
        )}
        <span className="bm-boot-skip">Tap to skip</span>
      </div>
    </div>
  );
}
