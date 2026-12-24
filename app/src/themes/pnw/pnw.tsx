import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router";
import type { Mode } from "../../../shared/themes.ts";
import { setStatusBar, useWide } from "../look.ts";
import type { AmbientProps, DoneMarkProps, RestProps, ThemeTouches } from "../touches.ts";
import { useHost } from "../useHost.ts";
import { DayLine, dayMarkDrop } from "./DayLine.tsx";
import { inkOn, type Light, lightAt, type PnwTheme, skyOf } from "./light.ts";
import { loadAll, print } from "./print.ts";
import { Art, Foot, Rest, Scene } from "./Scene.tsx";
import "./pnw.css";
import "./today.css";

// Rainier, Orcas Island and Bainbridge. One set of touches for all three. The
// scene hangs over the first page only, so no other page gets longer. The
// plan is docs/themes/pnw/PLAN.md.

/** Summary, and the page that takes its place. */
const FIRST_PAGES = new Set(["/", "/today"]);

/** The light changes slowly. At dusk the sun moves about one degree in this time. */
const TICK_MS = 5 * 60_000;
/** The page and its scene load first. The pictures for later wait this long. */
const LATER_MS = 3000;
/** When a picture didn't load, the scene tries again after this. Each time it waits twice as long. */
const RETRY_MS = 2000;
const RETRY_MAX_MS = 60_000;

/** The light over Puget Sound, now and every five minutes, and at once after a nap. */
function useLight(): Light {
  const [light, setLight] = useState(() => lightAt(new Date()));
  useEffect(() => {
    const update = () => setLight(lightAt(new Date()));
    const timer = setInterval(update, TICK_MS);
    const onVisible = () => document.visibilityState === "visible" && update();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return light;
}

const VARS = ["sky", "sky2", "on-sky", "disc", "dx", "dy", "night", "lit"] as const;

/** Sets the sky for pnw.css. Every scene on the page reads it. */
function useSky(theme: PnwTheme, mode: Mode, { mix, disc }: Light): string {
  const [top, horizon, round] = skyOf(theme, mode, mix);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const lamps = mix.night + (disc.y < 0.25 ? mix.dusk + mix.dawn * 0.6 : 0);
    const values: Record<(typeof VARS)[number], string> = {
      sky: top,
      sky2: horizon,
      "on-sky": inkOn(top),
      disc: round,
      // The sun keeps to the right half. The left is where the eye starts.
      dx: (0.5 + disc.x * 0.42).toFixed(3),
      dy: (disc.moon ? 0.5 + disc.y * 0.3 : 0.24 + disc.y * 0.62).toFixed(3),
      night: mix.night.toFixed(3),
      lit: Math.min(1, lamps).toFixed(3),
    };
    for (const name of VARS) root.style.setProperty(`--pnw-${name}`, values[name]);
  });
  useEffect(
    () => () => {
      for (const name of VARS) document.documentElement.style.removeProperty(`--pnw-${name}`);
    },
    [],
  );
  return top;
}

/** Prints the layers inside `ref`, and stops them moving while they are out of sight. */
function usePrinted(ref: RefObject<HTMLElement | null>, theme: PnwTheme, mode: Mode, light: Light) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    // It fades in whole. Without its layers a scene is a bare strip of sky.
    const go = (wait: number) =>
      print(el, theme, mode, light.mix).then((all) => {
        if (gone) return;
        if (all) el.classList.add("ready");
        else timer = setTimeout(() => go(Math.min(wait * 2, RETRY_MAX_MS)), wait);
      });
    go(RETRY_MS);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const seen = new IntersectionObserver(([e]) => el.classList.toggle("off", !e?.isIntersecting));
    seen.observe(el);
    return () => seen.disconnect();
  }, [ref]);
}

function Header({ theme, mode, light }: { theme: PnwTheme; mode: Mode; light: Light }) {
  const ref = useRef<HTMLDivElement>(null);
  const wide = useWide();
  usePrinted(ref, theme, mode, light);
  return (
    <div ref={ref} className="pnw-scene pnw-top" aria-hidden="true">
      <Scene theme={theme} wide={wide} />
    </div>
  );
}

function PnwAmbient({ mode, theme: id }: AmbientProps) {
  const theme = id as PnwTheme;
  const shell = useHost(".shell");
  const first = FIRST_PAGES.has(useLocation().pathname);
  const light = useLight();
  const top = useSky(theme, mode, light);
  useEffect(() => {
    const timer = setTimeout(() => loadAll(theme), LATER_MS);
    return () => clearTimeout(timer);
  }, [theme]);
  // The status bar runs into the sky while the sky is there.
  useEffect(() => {
    setStatusBar(first && shell ? top : null);
    return () => setStatusBar(null);
  }, [first, shell, top]);
  if (!shell || !first) return null;
  return createPortal(<Header theme={theme} mode={mode} light={light} />, shell);
}

function PnwRest({ mode, theme: id }: RestProps) {
  const theme = id as PnwTheme;
  const ref = useRef<HTMLDivElement>(null);
  usePrinted(ref, theme, mode, useLight());
  return (
    <div ref={ref} className="pnw-scene pnw-rest" aria-hidden="true">
      <Rest theme={theme} />
    </div>
  );
}

/** What crosses a chore when it is done. With less motion the check says it alone. */
const MARKS: Record<PnwTheme, ReactNode> = {
  rainier: <i className="pnw-trail" />,
  "orcas-island": (
    <>
      <i className="pnw-leap">
        <b>
          <Art name="o-leap" still />
        </b>
      </i>
      <i className="pnw-splash" />
    </>
  ),
  bainbridge: (
    <>
      <i className="pnw-trail wake" />
      <i className="pnw-sail">
        <Art name="b-ferry" still />
      </i>
    </>
  ),
};
function PnwDone({ mode, theme: id, reducedMotion }: DoneMarkProps) {
  const theme = id as PnwTheme;
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (ref.current) print(ref.current, theme, mode, lightAt(new Date()).mix);
  }, [theme, mode]);
  if (reducedMotion) return null;
  return (
    <span ref={ref} className="pnw-done" aria-hidden="true">
      {MARKS[theme]}
    </span>
  );
}

function PnwFoot({ mode, theme: id }: RestProps) {
  const theme = id as PnwTheme;
  const ref = useRef<HTMLDivElement>(null);
  usePrinted(ref, theme, mode, useLight());
  return (
    <div ref={ref} className="pnw-scene pnw-foot" aria-hidden="true">
      <Foot theme={theme} />
    </div>
  );
}

/** The sun over the ridge, an orca on the water, or the ferry on its route. */
function PnwDayMark({ mode, theme: id }: RestProps) {
  const theme = id as PnwTheme;
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (ref.current) print(ref.current, theme, mode, lightAt(new Date()).mix);
  }, [theme, mode]);
  return (
    <i ref={ref} className="pnw-mark">
      {theme === "orcas-island" && <Art name="o-orca" still />}
      {theme === "bainbridge" && <Art name="b-ferry" still />}
    </i>
  );
}

/** One set for all three. `theme` says which one is on. */
export const pnwTouches: ThemeTouches = {
  Ambient: PnwAmbient,
  DoneMark: PnwDone,
  Rest: PnwRest,
  DayLine,
  DayMark: PnwDayMark,
  markDrop: dayMarkDrop,
  Foot: PnwFoot,
};
