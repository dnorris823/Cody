import { between, createScene, LAYOUT, type Lamp, type SceneOptions, STRIKE_MS } from "./engine.ts";
import { createFlat, type Stage } from "./flat.ts";
import {
  type Eye,
  FAR,
  type Place,
  type Rect,
  ROOMS,
  type Room,
  roomEye,
  roomRect,
  type View,
} from "./rooms.ts";
import { cascadeSound, tramGo, tubes } from "./sound.ts";

// Moves the camera and works the lights. React says which page is on screen and
// what is left to do. This decides what the picture does about it, and puts the
// names back over their rooms after each frame.

/** The page's own background, in each mode. The picture runs straight into it. */
const GROUND = { light: "#c3c4af", dark: "#292d25" } as const;

/** The lowest rock in the level, in metres. */
const ROCK_BOTTOM = -33.4;

/** The narrowest the page gets beside the picture. theme.css sets the real width. */
const PANEL = { min: 400 };

/** Where the picture turns to page on a desktop: under the row of links. */
const BAR = 64;
/** The picture beside the page: a desktop, or a phone on its side. theme.css has the same line. */
export const WIDE = "(min-width: 900px), (min-width: 700px) and (max-height: 500px)";

export interface Els {
  /** The window the picture shows through. */
  view: HTMLElement;
  /** The picture and everything on it. */
  glass: HTMLElement;
  /** Takes the canvas, or the flat picture. */
  screen: HTMLElement;
  /** Gets the sizes as CSS variables. */
  root: HTMLElement;
}

export interface DirectorOptions {
  dark: boolean;
  afternoon: boolean;
  soft: boolean;
  calm: boolean;
  /** The room the Chores page is walking through. */
  onHere: (room: Room | null) => void;
  /** The phone took the picture away. Build a new one. */
  onLost: () => void;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function createDirector(els: Els, opts: DirectorOptions) {
  const { view, glass, screen, root } = els;
  const go = (ms: number) => (opts.calm ? 0 : ms);

  // ------------------------------------------------------------------ sizes
  let wide = false;
  /** How much of the picture shows beside a desktop's panel. */
  let across = 1;
  /** The whole mountain, the strip it shrinks to, and the height on other pages. */
  let tall = 1;
  let short = 1;
  let small = 1;
  /** Metres of sky above the rock, and pixels to a metre, on a phone. */
  let sky = 19;
  let far = 1;
  let measured = { w: 0, h: 0 };

  /** One drawn pixel, in CSS pixels. Whole screen pixels, so the grid stays even. */
  function pixel(soft: boolean): number {
    const dpr = window.devicePixelRatio || 1;
    return soft ? 1 / Math.min(2, dpr) : Math.max(1, Math.round((wide ? 2 : 1.1) * dpr)) / dpr;
  }

  // ------------------------------------------------------------------ scene
  const options: SceneOptions = {
    dark: opts.dark,
    afternoon: opts.afternoon,
    ground: GROUND[opts.dark ? "dark" : "light"],
    soft: opts.soft,
    calm: opts.calm,
    px: 1,
    onDraw: label,
    onLost: opts.onLost,
  };
  wide = window.matchMedia(WIDE).matches;
  options.px = pixel(opts.soft);
  let scene: Stage;
  let ended = false;
  const canvas = document.createElement("canvas");
  screen.append(canvas);
  try {
    scene = await createScene(canvas, options);
  } catch {
    canvas.remove();
    scene = createFlat(screen, options);
  }

  // ------------------------------------------------------------------- state
  let place: Place = { kind: "whole" };
  let here: Room | null = null;
  let busy = false;
  /** The camera is on its way back to the whole mountain. */
  let opening = false;
  /** The camera's latest errand. An older one stops when it sees a newer number. */
  let errand = 0;
  let levels: ReadonlyMap<Room, number> | null = null;
  let silo = 0.45;
  let allDone = false;
  /** The lights in this room wait until the camera is there. */
  let hold: { room: Room; until: number } | null = null;
  const today = new Date().getDay();
  let bay = today;

  // ------------------------------------------------------------------- views
  const scrolled = () => Math.max(0, window.scrollY);
  const heightNow = () => {
    if (wide) return measured.h;
    if (place.kind !== "whole" || !tallPage()) return small;
    return tall - Math.min(scrolled(), tall - short);
  };
  /** Summary is the only page with the whole mountain at full height. */
  const tallPage = () => root.dataset.place === "summary";

  function fit([x0, x1, z0, z1]: Rect, h: number, eye: Eye, cover = false): View {
    const w = wide ? across : scene.S.w;
    const top = wide && place.kind !== "whole" ? BAR : 0;
    const ppu = (cover ? Math.max : Math.min)(w / (x1 - x0), (h - top) / (z1 - z0));
    return {
      ppu,
      x: (x0 + x1) / 2 - (w / 2 - scene.S.w / 2) / ppu,
      z: (z0 + z1) / 2 + ((top + h) / 2 - scene.S.h / 2) / ppu,
      ...eye,
    };
  }
  /** The mountain from across the desert. On a phone it gives up sky as the page scrolls. */
  function over(h: number): View {
    if (wide) return fit([-21.6, 35, -32.6, 17], h, FAR);
    const t = Math.min(1, (tall - h) / Math.max(1, tall - short));
    const top = sky - (sky - 1) * t;
    return { ppu: far, x: 1, z: top - tall / far / 2, ...FAR };
  }
  function inRoom(room: Room, h: number): View {
    const v = fit(roomRect(LAYOUT, room, wide), h, roomEye(LAYOUT, room, wide));
    // The lowest rooms sit low in a tall window, or half of it would be bare page.
    return wide ? { ...v, z: Math.max(v.z, ROCK_BOTTOM + scene.S.h / v.ppu / 2) } : v;
  }
  const bayX = (i: number) => (i - 3) * LAYOUT.bay;
  function platform(i: number | null, h: number): View {
    if (wide) {
      const ppu = across / 46;
      const eye = { d: 40, ex: 0, ez: -14 };
      return {
        ppu,
        x: (scene.S.w / 2 - across / 2) / ppu,
        z: -34.2 + h / ppu - scene.S.h / ppu / 2,
        ...eye,
      };
    }
    if (i === null) return fit([-22, 22, -25.6, -14.9], h, { d: 34, ex: 0, ez: -17 });
    const x = bayX(i);
    return fit([x - 9.2, x + 9.2, -25.6, -14.9], h, { d: 20, ex: x, ez: -19.2 });
  }
  function inSilo(h: number): View {
    const [x0, x1, z0] = LAYOUT.silo;
    const eye = { d: 26, ex: (x0 + x1) / 2, ez: -18 };
    if (wide) return fit([x0 - 6, x1 + 6, z0 - 1.5, -5], h, eye);
    return fit([x0 - 4.4, x1 + 4.4, -24.6, -14.4], h, eye);
  }
  /** Down the lift as the page scrolls. A long history takes you to the bottom. */
  function inShaft(h: number): View {
    const [x0, x1] = LAYOUT.shaft;
    const room = document.documentElement.scrollHeight - window.innerHeight;
    const t = room > 0 ? Math.min(1, scrolled() / Math.max(room, 900)) : 0;
    const z = 1 - 15 * t;
    const x = (x0 + x1) / 2;
    return wide
      ? fit([x - 9, x + 9, z - 9, z + 5], h, { d: 24, ex: x, ez: z })
      : fit([x - 6.6, x + 6.6, z - 3.4, z + 4], h, { d: 20, ex: x, ez: z });
  }
  function target(h = heightNow()): View {
    switch (place.kind) {
      case "whole":
        return over(h);
      case "walk":
        return inRoom(here ?? "topside", h);
      case "platform":
        return platform(place.bay, h);
      case "room":
      case "alone":
        return inRoom(place.room, h);
      case "silo":
        return inSilo(h);
      case "shaft":
        return inShaft(h);
    }
  }

  // ------------------------------------------------------------------- names
  function label() {
    const s = scene?.S;
    if (!s) return;
    if (opening) frame();
    const away = place.kind !== "whole" || Math.abs(s.view.ppu - over(heightNow()).ppu) > 0.6;
    root.classList.toggle("bm-flying", away);
    if (!away) {
      for (const el of glass.querySelectorAll<HTMLElement>("[data-room]")) {
        const room = el.dataset.room as Room | "silo";
        const r: Rect =
          room === "topside"
            ? [-17, 17, -0.6, 4.7]
            : room === "silo"
              ? [LAYOUT.silo[0], LAYOUT.silo[1], LAYOUT.silo[2], LAYOUT.silo[3] + 1.9]
              : LAYOUT.rooms[room];
        const [x0, y0] = scene.toPx(r[0], r[3]);
        const [x1, y1] = scene.toPx(r[1], r[2]);
        el.style.transform = `translate(${x0}px, ${y0}px)`;
        el.style.width = `${x1 - x0}px`;
        // A name with no room under it would hang off the edge of the picture.
        const off = y0 > heightNow() - 14 || (room === "silo" && x1 > across + 4);
        el.style.visibility = off ? "hidden" : "";
        el.style.height = `${y1 - y0}px`;
        el.style.setProperty("--gap", `${(room === "topside" ? 0.15 : 0.56) * s.view.ppu}px`);
      }
    }
    if (!wide || place.kind !== "platform") return;
    const steady = Math.abs(s.view.ppu - platform(place.bay, measured.h).ppu) < 0.6;
    root.classList.toggle("bm-parked", steady);
    glass.querySelectorAll<HTMLElement>("[data-bay]").forEach((el, i) => {
      const [x, y] = scene.toPx(bayX(i), -22.75);
      el.style.transform = `translate(${x - 45}px, ${y}px)`;
    });
  }

  // ------------------------------------------------------------------ lights
  function lampOf(room: Room): number {
    // Dark until the chores load, so nothing looks done before it is known.
    const level = levels ? (levels.get(room) ?? 1) : 0;
    if (place.kind === "alone") return room === place.room ? 1 : 0;
    if (place.kind === "room" && place.on && place.room === room) return 1;
    return level;
  }
  /** Set every room to its level. `strike` makes the ones that change flicker on. */
  function light(strike: boolean) {
    for (const room of ROOMS) {
      const to = lampOf(room);
      const from = scene.S.lamps[room as Lamp];
      if (from === to) continue;
      if (!strike || opts.calm || levels === null) {
        scene.setLamp(room, to);
        continue;
      }
      const late = hold?.room === room ? Math.max(0, hold.until - performance.now()) : 0;
      setTimeout(() => {
        if (ended) return;
        void scene.strike(room, lampOf(room));
        if (to > from) tubes();
      }, late);
    }
    scene.setLamp("silo", silo);
  }

  // ------------------------------------------------------------------ layout
  /** While the camera pulls back from a low room, the page starts where the rock ends. */
  function covered(h: number): number {
    if (!opening) return h;
    const [, y] = scene.toPx(0, ROCK_BOTTOM);
    return Math.round(Math.min(h, Math.max(small, y)));
  }
  /** On a desktop, the links keep their bar until there is sky behind them. */
  function bar(): number {
    if (place.kind !== "whole") return BAR;
    if (!opening) return 0;
    const end = over(measured.h);
    const settled = scene.S.h / 2 - (4 - end.z) * end.ppu;
    const [, y] = scene.toPx(0, 4);
    return BAR * (1 - Math.min(1, Math.max(0, (y - BAR) / Math.max(1, settled - BAR))));
  }
  function frame() {
    const h = covered(heightNow());
    scene.S.edge = wide ? [bar(), 1e5, across] : [0, h, 1e5];
    if (wide) {
      view.style.height = "";
      glass.style.transform = "";
      return;
    }
    const full = place.kind === "whole" && tallPage();
    view.style.height = `${full ? covered(tall) : small}px`;
    view.style.top = `${full ? short - tall : 0}px`;
    glass.style.transform = full ? `translateY(${Math.min(scrolled(), tall - short)}px)` : "";
    root.style.setProperty("--bm-hello", String(full ? Math.max(0, 1 - scrolled() / 70) : 0));
  }

  /** Read the window again. A phone's address bar coming and going changes nothing. */
  function measure(force = false) {
    const w = document.documentElement.clientWidth;
    const h = window.innerHeight;
    const nowWide = window.matchMedia(WIDE).matches;
    const jitter = !nowWide && w === measured.w && Math.abs(h - measured.h) < 140;
    if (!force && jitter) return;
    wide = nowWide;
    measured = { w, h };
    across = wide ? view.clientWidth : w;
    if (wide) {
      tall = short = small = h;
    } else {
      // The picture never takes more than 57% of the screen. A short screen
      // loses sky first, then the camera steps back.
      const cap = h * 0.57;
      sky = (w / 46) * 51.6 <= cap ? 19 : 17.4;
      far = Math.min(w / 46, cap / (sky + 32.6));
      tall = Math.round(far * (sky + 32.6));
      short = Math.min(196, Math.round(tall * 0.6));
      small = Math.round(Math.min(238, h * 0.3));
    }
    root.style.setProperty("--bm-small", `${small}px`);
    root.classList.toggle("bm-short", !wide && sky < 19);
    root.classList.toggle("bm-slim", w < 376);
    root.classList.toggle("bm-tight", wide && across < 640);
    frame();
    const px = pixel(scene.S.soft);
    // A desktop's picture runs under the widest panel, so changing pages never
    // makes a new one.
    scene.resize(wide ? w - PANEL.min : w, tall, px);
    void scene.look(target());
  }

  // -------------------------------------------------------------------- walk
  /** On Chores, the camera walks down the building as the list scrolls. */
  function follow() {
    if (place.kind !== "walk") return;
    const areas = [...document.querySelectorAll<HTMLElement>(".bm-area[data-room]")];
    const first = areas[0];
    if (!first) {
      if (here !== null) opts.onHere(null);
      here = null;
      if (!busy) void scene.look(inRoom("topside", heightNow()));
      return;
    }
    const line = (wide ? 0 : small) + (wide ? 90 : 60);
    const tops = areas.map((el) => el.getBoundingClientRect().top);
    let i = 0;
    while (i < areas.length - 1 && (tops[i + 1] ?? 0) <= line) i++;
    const now = areas[i]?.dataset.room as Room;
    if (now !== here) {
      here = now;
      opts.onHere(now);
    }
    if (busy) return;
    const a = inRoom(now, heightNow());
    const next = areas[i + 1];
    const away = (tops[i + 1] ?? Number.POSITIVE_INFINITY) - line;
    // A short list turns late, so its own room gets the screen first.
    const run = Math.min(170, ((tops[i + 1] ?? 0) - (tops[i] ?? 0)) * 0.42);
    if (!next || opts.calm || away >= run) {
      void scene.look(a);
      return;
    }
    const t = Math.min(1, Math.max(0, (run - away) / run));
    const b = inRoom(next.dataset.room as Room, heightNow());
    void scene.look(between(a, b, t * t * (3 - 2 * t)));
  }

  // --------------------------------------------------------------------- api
  const api = {
    /** Go to a page's place. */
    async setPlace(to: Place, first = false) {
      place = to;
      const mine = ++errand;
      hold = null;
      opening = to.kind === "whole" && (wide || tallPage()) && !first && !opts.calm;
      root.classList.remove("bm-inside");
      root.classList.remove("bm-parked");
      if (to.kind !== "walk") {
        here = null;
        opts.onHere(null);
      }
      if (wide) {
        across = view.clientWidth;
        root.classList.toggle("bm-tight", across < 640);
      }
      frame();
      light(false);
      const park = to.kind === "platform" ? (to.bay ?? today) : allDone ? today + 1 : today;
      if (first) {
        // The tram comes in from the dark, once.
        scene.S.tram = opts.calm ? bayX(park) : -40;
        void scene.tramTo(bayX(park), go(2600));
      } else if (park !== bay) {
        const ms = go(700 + Math.abs(park - bay) * 260);
        void scene.tramTo(bayX(park), ms);
      }
      bay = park;
      if (to.kind === "walk") {
        // Where the list is now, so the camera goes straight to the right room.
        busy = true;
        follow();
      }
      busy = true;
      await scene.look(target(), first ? 0 : go(900));
      if (mine !== errand) return;
      busy = false;
      if (opening) {
        opening = false;
        frame();
      }
      follow();
    },
    /** The tram goes to another day. */
    toBay(i: number) {
      if (place.kind !== "platform" || i === place.bay) return;
      const ms = go(700 + Math.abs(i - bay) * 260);
      place = { kind: "platform", bay: i };
      bay = i;
      if (ms) tramGo(ms / 1000);
      void scene.tramTo(bayX(i), ms);
      if (!wide) void scene.look(platform(i, heightNow()), ms);
    },
    /** What is left in each room, and how far along the next plan is. */
    setWork(next: ReadonlyMap<Room, number>, plan: number | null) {
      const first = levels === null;
      levels = next;
      silo = plan ?? 0.45;
      light(!first);
      // The names may have only just arrived.
      scene.wake();
    },
    setBays(list: number[]) {
      scene.setBays(list);
    },
    /** When the last of the person's own is done, the tram leaves for tomorrow. */
    async setAllDone(done: boolean) {
      const left = done && !allDone && levels !== null;
      allDone = done;
      if (!left || opts.calm || place.kind !== "whole") return;
      const mine = errand;
      await wait(STRIKE_MS + 1500);
      if (ended || mine > errand || place.kind !== "whole") return;
      bay = today + 1;
      tramGo(2.4);
      void scene.tramTo(bayX(bay), 2400);
    },
    /** A chore was just done here: go and see the light come on, then step back. */
    async choreDone(room: Room | null) {
      if (!room || opts.calm || wide || place.kind !== "whole" || !tallPage()) return;
      const mine = ++errand;
      busy = true;
      hold = { room, until: performance.now() + 480 };
      opening = false;
      frame();
      root.classList.add("bm-inside");
      const h = heightNow();
      const [x0, x1, z0, z1] = roomRect(LAYOUT, room, false);
      const near = fit([x0 - 4, x1 + 4, z0 - 3, z1 + 3], h, {
        ...roomEye(LAYOUT, room, false),
        d: 22,
      });
      // Stay above the page's own rock.
      near.z = Math.max(near.z, -32.8 + h / near.ppu - tall / near.ppu / 2);
      await wait(150);
      if (mine !== errand) return;
      void scene.look(near, 560);
      await wait(1600);
      if (mine !== errand) return;
      root.classList.remove("bm-inside");
      await scene.look(over(heightNow()), 700);
      if (mine === errand) busy = false;
    },
    scroll() {
      if (place.kind === "walk") {
        follow();
        return;
      }
      if (place.kind === "whole" && !wide) {
        frame();
        if (!busy) void scene.look(over(heightNow()));
      }
      if (place.kind === "shaft" && !busy) void scene.look(inShaft(heightNow()));
    },
    /** The list changed under the camera. */
    follow,
    measure,
    async cascade() {
      if (opts.calm) return;
      cascadeSound();
      await scene.cascade();
      light(false);
    },
    /** The rocket in its silo, as a picture for the cards. */
    rocket(): string | null {
      const [x0, x1, z0] = LAYOUT.silo;
      const [w, h] = [148, 302];
      const rect: Rect = [x0 - 0.8, x1 + 0.8, z0 - 0.5, z0 + 17.7];
      const ppu = Math.max(w / (rect[1] - rect[0]), h / (rect[3] - rect[2]));
      return scene.still(
        {
          ppu,
          x: (rect[0] + rect[1]) / 2,
          z: (rect[2] + rect[3]) / 2,
          d: 34,
          ex: (x0 + x1) / 2,
          ez: -20,
        },
        w,
        h,
        { silo: 1 },
      );
    },
    async setHour(dark: boolean, afternoon: boolean) {
      await scene.setHour(dark, afternoon, GROUND[dark ? "dark" : "light"]);
    },
    setSoft: (soft: boolean) => scene.setSoft(soft, pixel(soft)),
    stir: () => scene.stir(),
    show: (on: boolean) => scene.show(on),
    destroy() {
      ended = true;
      errand++;
      scene.destroy();
      canvas.remove();
    },
  };
  measure(true);
  return api;
}

export type Director = Awaited<ReturnType<typeof createDirector>>;
