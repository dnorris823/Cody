import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router";
import type { Mode } from "../../../shared/themes.ts";
import type { SkyNow } from "../../../shared/weather.ts";
import { sceneTime, useSceneTime } from "../hour.ts";
import { setStatusBar, useReducedMotion, useWide } from "../look.ts";
import { useSceneWeather } from "../sceneWeather.ts";
import type {
  AmbientProps,
  DoneMarkProps,
  PrintProps,
  RestProps,
  ThemeTouches,
} from "../touches.ts";
import { useHost } from "../useHost.ts";
import { WeatherWords } from "../WeatherWords.tsx";
import { type Air, airClass, airOf } from "./air.ts";
import { DayLine, dayMarkDrop } from "./DayLine.tsx";
import { HolidayContext } from "./holidays/holidays.ts";
import { useHolidayArt } from "./holidays/useHolidayArt.ts";
import { LOWS, Middle, OpenAir } from "./Land.tsx";
import { groundOf, hazeOn, inkOn, type Light, lightAt, type PnwTheme, skyOf } from "./light.ts";
import { loadAll, print, wipe } from "./print.ts";
import { emptyPrint, headPrint, placeOf } from "./prints.ts";
import { Art, Festive, Rest, Scene } from "./Scene.tsx";
import { Falling } from "./Weather.tsx";
import "./pnw.css";
import "./today.css";
import "./land.css";

// Rainier, Orcas Island and Bainbridge. One set of touches for all three. One tall
// picture hangs behind every page. The plan is docs/themes/pnw/PLAN.md.

/** The page and its scene load first. The pictures for later wait this long. */
const LATER_MS = 3000;
/** When a picture didn't load, the scene tries again after this. Each time it waits twice as long. */
const RETRY_MS = 2000;
const RETRY_MAX_MS = 60_000;

/** The light over Puget Sound, at the hour and in the weather the picture shows. */
interface Sight extends Light {
  air: Air;
  weather: SkyNow | null;
}
function useSight(): Sight {
  const time = useSceneTime();
  const weather = useSceneWeather();
  return useMemo(() => ({ ...lightAt(time.at), air: airOf(weather), weather }), [time, weather]);
}

const VARS = [
  "sky",
  "sky2",
  "near",
  "deep",
  "on-sky",
  "haze",
  "disc",
  "dx",
  "dy",
  "night",
  "lit",
  "see",
  "fall",
] as const;

/** Sets the sky for pnw.css. Every scene on the page reads it. */
function useSky(theme: PnwTheme, mode: Mode, { mix, disc, air }: Sight): string {
  const [top, horizon, round] = skyOf(theme, mode, mix, air);
  const [near, deep] = groundOf(theme, mode, mix, air);
  useLayoutEffect(() => {
    const root = document.documentElement;
    // The lamps come on under dark clouds too.
    const lamps = mix.night + 0.7 * air.dark + (disc.y < 0.25 ? mix.dusk + mix.dawn * 0.6 : 0);
    const values: Record<(typeof VARS)[number], string> = {
      sky: top,
      sky2: horizon,
      near,
      deep,
      "on-sky": inkOn(top),
      haze: hazeOn(top),
      disc: round,
      // The sun keeps to the right half. The left is where the eye starts.
      dx: (0.5 + disc.x * 0.42).toFixed(3),
      dy: (disc.moon ? 0.5 + disc.y * 0.3 : 0.24 + disc.y * 0.62).toFixed(3),
      night: mix.night.toFixed(3),
      lit: Math.min(1, lamps).toFixed(3),
      // How much of the sun, the moon and the stars comes through.
      see: Math.max(0, 1 - 1.35 * air.gray).toFixed(3),
      // Rain is dark ink by day and pale at night.
      fall: inkOn(horizon),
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

/** Wipes the pictures inside `ref` when it leaves the page. */
function useWiped(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (el) wipe(el);
    };
  }, [ref]);
}

/** Prints the layers inside `ref`, and stops them moving while they are out of sight. */
function usePrinted(ref: RefObject<HTMLElement | null>, theme: PnwTheme, mode: Mode, light: Sight) {
  useWiped(ref);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    // It fades in whole. Without its layers a scene is a bare strip of sky.
    const go = (wait: number) =>
      print(el, theme, mode, light.mix, light.air).then((all) => {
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

/** One part of the picture, printed and moving on its own. */
function Part({
  theme,
  mode,
  sight,
  className,
  children,
}: {
  theme: PnwTheme;
  mode: Mode;
  sight: Sight;
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  usePrinted(ref, theme, mode, sight);
  return (
    <div ref={ref} className={`${className} ${airClass(sight.weather)}`} aria-hidden="true">
      {children}
    </div>
  );
}

/** The page's own small print. It stands in the header, in the light of the hour. */
function PnwHeadPrint({ theme: id, mode }: RestProps) {
  const theme = id as PnwTheme;
  const sight = useSight();
  const place = placeOf(useLocation().pathname);
  const holiday = useHolidayArt();
  const art = place && headPrint(theme, place, holiday?.prints);
  if (!art) return null;
  return (
    <Part key={art} theme={theme} mode={mode} sight={sight} className="pnw-page-print">
      <Art name={art} />
    </Part>
  );
}

/** Rain, snow and leaves fall over the whole picture. Under water there are none. */
const falls = (theme: PnwTheme) => theme !== "orcas-island";

/** The page's words come first. The pictures wait for them, but not longer than this. */
const WORDS_MS = 1500;
const LOOK_MS = 40;
function useWords(): boolean {
  const [come, setCome] = useState(false);
  useEffect(() => {
    const until = Date.now() + WORDS_MS;
    let timer: ReturnType<typeof setTimeout>;
    let gone = false;
    // Two frames on, the words are on the screen.
    const start = () =>
      requestAnimationFrame(() => requestAnimationFrame(() => !gone && setCome(true)));
    const look = () => {
      const here = document.querySelector(".page-body > *, .one-body");
      if (here || Date.now() > until) start();
      else timer = setTimeout(look, LOOK_MS);
    };
    look();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, []);
  return come;
}

const TURN_MS = 900;
/** Going to another page moves the picture a little, as if the reader took a step. */
function useTurn() {
  const { pathname } = useLocation();
  const last = useRef(pathname);
  const still = useReducedMotion();
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    if (still) return;
    const how = { duration: TURN_MS, easing: "cubic-bezier(0.16, 0.8, 0.3, 1)" };
    document.querySelectorAll(".pnw-top .pnw-layer > canvas, .pnw-low .view").forEach((el, n) => {
      // What is near moves more than what is far.
      el.animate({ translate: [`${6 + (n % 6) * 5}px 0`, "0 0"] }, how);
    });
  }, [pathname, still]);
}

function PnwAmbient({ mode, theme: id }: AmbientProps) {
  const theme = id as PnwTheme;
  const shell = useHost(".shell");
  const wide = useWide();
  const sight = useSight();
  const top = useSky(theme, mode, sight);
  const words = useWords();
  const holiday = useHolidayArt();
  // On a phone the haze behind the date reaches far across. So what a holiday puts nearest
  // goes in the header itself, in front of the haze and behind the words.
  const today = useHost(".today-top");
  const inHead = wide ? null : today;
  useTurn();
  useEffect(() => {
    const timer = setTimeout(() => loadAll(theme), LATER_MS);
    return () => clearTimeout(timer);
  }, [theme]);
  // The status bar runs into the sky while the sky is there.
  useEffect(() => {
    setStatusBar(shell ? top : null);
    return () => setStatusBar(null);
  }, [shell, top]);
  if (!shell) return null;
  const all = { theme, mode, sight };
  const land = createPortal(
    <HolidayContext value={holiday}>
      <div className="pnw-land" aria-hidden="true">
        {/* On a phone the sheet covers all of it but the edges. */}
        {wide && words && (
          <Part {...all} className="pnw-between">
            <Middle theme={theme} />
          </Part>
        )}
        {words && <OpenAir theme={theme} wide={wide} />}
        {words && (
          <Part {...all} className="pnw-scene pnw-low">
            {LOWS[theme]}
          </Part>
        )}
        {words ? (
          <Part {...all} className="pnw-scene pnw-top">
            <Scene
              theme={theme}
              wide={wide}
              weather={sight.weather}
              falling={!falls(theme)}
              near={!inHead}
            />
          </Part>
        ) : (
          <div className="pnw-bare-sky" />
        )}
      </div>
    </HolidayContext>,
    shell,
  );
  const near =
    inHead &&
    words &&
    holiday?.Near &&
    createPortal(
      <HolidayContext value={holiday}>
        <Part {...all} className="pnw-scene pnw-near">
          <Festive at="Near" theme={theme} wide={false} />
        </Part>
      </HolidayContext>,
      inHead,
    );
  return (
    <>
      {land}
      {near}
      {falls(theme) &&
        createPortal(
          <Part {...all} className="pnw-fall">
            <Falling now={sight.weather} />
          </Part>,
          shell,
        )}
    </>
  );
}

function PnwRest({ mode, theme: id }: RestProps) {
  const theme = id as PnwTheme;
  const ref = useRef<HTMLDivElement>(null);
  usePrinted(ref, theme, mode, useSight());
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
  useWiped(ref);
  useLayoutEffect(() => {
    if (ref.current) print(ref.current, theme, mode, lightAt(sceneTime().at).mix);
  }, [theme, mode]);
  if (reducedMotion) return null;
  return (
    <span ref={ref} className="pnw-done" aria-hidden="true">
      {MARKS[theme]}
    </span>
  );
}

/** A small print for an empty list. It lies on the page, so it doesn't follow the clock. */
function PnwPrint({ mode, theme: id, name, n }: PrintProps) {
  const theme = id as PnwTheme;
  const ref = useRef<HTMLSpanElement>(null);
  useWiped(ref);
  const holiday = useHolidayArt();
  const art = emptyPrint(theme, name, n, holiday?.prints);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another picture is printed too
  useEffect(() => {
    if (ref.current) print(ref.current, theme, mode, lightAt(sceneTime().at).mix);
  }, [theme, mode, art]);
  return (
    <span ref={ref} className={`pnw-print pnw-print-${name}`} aria-hidden="true">
      <Art key={art} name={art} still />
    </span>
  );
}

/** A small piece of the scene over the controls on the Themes page. It shows what each one does. */
function PnwHourView({ mode, theme: id }: RestProps) {
  const theme = id as PnwTheme;
  const ref = useRef<HTMLDivElement>(null);
  const light = useSight();
  const holiday = useHolidayArt();
  usePrinted(ref, theme, mode, light);
  return (
    <div ref={ref} className={`pnw-scene pnw-hour ${airClass(light.weather)}`} aria-hidden="true">
      <HolidayContext value={holiday}>
        <Scene theme={theme} wide={false} weather={light.weather} falling />
      </HolidayContext>
    </div>
  );
}

/** The sun over the ridge, an orca on the water, or the ferry on its route. */
function PnwDayMark({ mode, theme: id }: RestProps) {
  const theme = id as PnwTheme;
  const ref = useRef<HTMLElement>(null);
  useWiped(ref);
  useEffect(() => {
    if (ref.current) print(ref.current, theme, mode, lightAt(sceneTime().at).mix);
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
  skyAt: (theme, mode, { at }) => skyOf(theme as PnwTheme, mode, lightAt(at).mix)[0],
  HourView: PnwHourView,
  Weather: WeatherWords,
  Ambient: PnwAmbient,
  DoneMark: PnwDone,
  Rest: PnwRest,
  DayLine,
  DayMark: PnwDayMark,
  markDrop: dayMarkDrop,
  Print: PnwPrint,
  HeadPrint: PnwHeadPrint,
  holidays: true,
};
