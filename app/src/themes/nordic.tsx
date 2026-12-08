import { useEffect } from "react";
import type { AmbientProps } from "./touches.ts";

// Nordic's window. The sky over the page title follows the time of day, and
// the moon follows the real moon. This hook only says which part of the day it
// is and where the moon is. nordic.css holds every colour and draws the sky.
// The plan is docs/themes/nordic.md.

export type Daylight = "morning" | "afternoon" | "evening" | "night";

/** Each part of the day, by the hour it starts. Night runs past midnight. */
const PARTS: { part: Daylight; from: number; to: number }[] = [
  { part: "morning", from: 6, to: 11 },
  { part: "afternoon", from: 11, to: 16 },
  { part: "evening", from: 16, to: 22 },
  { part: "night", from: 22, to: 30 },
];

/** How often the window checks the clock. A part of the day lasts hours. */
const TICK_MS = 5 * 60_000;

/** The hour and minute on the wall clock. No time zone means the phone's own. */
export function clockAt(now: Date, timeZone?: string): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { hour: part("hour"), minute: part("minute") };
}

/**
 * The part of the day, and how far through it the clock is, from 0 to 1.
 * Fixed hours, not sunrise and sunset: real sun times need a location, and
 * they would leave the window dark for most of a northern winter.
 */
export function daylightAt(hour: number, minute = 0): { part: Daylight; progress: number } {
  // Night starts at 22 and ends at 6, so hours before 6 count as 24 to 29.
  const h = (hour < 6 ? hour + 24 : hour) + minute / 60;
  const found = PARTS.find((p) => h >= p.from && h < p.to) ?? (PARTS[3] as (typeof PARTS)[number]);
  return { part: found.part, progress: (h - found.from) / (found.to - found.from) };
}

/** A new moon on 6 January 2000 at 18:14 UTC, and the mean synodic month. */
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);
const SYNODIC_DAYS = 29.530588853;

/** Where the moon is in its cycle: 0 is new, 0.5 is full. */
export function moonPhase(now: Date): number {
  const days = (now.getTime() - NEW_MOON_MS) / 86_400_000;
  const cycles = days / SYNODIC_DAYS;
  return cycles - Math.floor(cycles);
}

/**
 * How far to slide the moon's dark side, in moon widths. Negative slides it
 * left, which lights the right side: a waxing moon, as seen from the north.
 * At 1 the dark side is gone and the moon is full. A new moon keeps a thin
 * crescent, so the window never loses its moon.
 */
export function moonShift(phase: number): number {
  const lit = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  const shift = Math.max(lit, 0.18);
  return phase < 0.5 ? -shift : shift;
}

const VARS = ["--nordic-progress", "--nordic-moon-shift"] as const;

/**
 * Sets data-daylight, --nordic-progress and --nordic-moon-shift on <html>,
 * and the status bar colour to the top of the sky. Everything goes when the
 * theme changes.
 *
 * The family's time zone is not sent to the browser yet, so the window uses
 * the phone's own clock. For anyone at home the two are the same.
 */
export function NordicWindow({ mode }: AmbientProps) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new mode has a new sky colour for the status bar
  useEffect(() => {
    const root = document.documentElement;

    function update() {
      const now = new Date();
      const { hour, minute } = clockAt(now);
      const { part, progress } = daylightAt(hour, minute);
      root.dataset.daylight = part;
      root.style.setProperty("--nordic-progress", progress.toFixed(3));
      root.style.setProperty("--nordic-moon-shift", moonShift(moonPhase(now)).toFixed(3));
      // The status bar runs into the sky. The colour comes from nordic.css.
      const top = getComputedStyle(root).getPropertyValue("--nordic-air-top").trim();
      if (top) {
        for (const tag of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
          tag.setAttribute("content", top);
        }
      }
    }

    update();
    const timer = setInterval(update, TICK_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      delete root.dataset.daylight;
      for (const name of VARS) root.style.removeProperty(name);
      // The next theme's applyLook has already set its own status bar colour.
    };
  }, [mode]);

  return null;
}
