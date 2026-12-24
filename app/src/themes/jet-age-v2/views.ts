// Where the globe sits in the window on each page. The window is tall where the
// globe tells you something, and a thin slice of sky where the page is for
// reading.

import { matchPath } from "react-router";
import type { View } from "./globe.ts";

export type Scene =
  /** The first page: it rests on your next chore. */
  | "home"
  /** The list: it turns to the country you are reading. */
  | "list"
  /** The crew: everyone's routes. */
  | "crew"
  /** One chore, area or plan. */
  | "detail"
  /** Just one: one airport, and nothing else to look at. */
  | "one"
  /** Everything else. */
  | "slice";

/** At this width the window stands on the left, and the page beside it. */
export const DESKTOP = "(min-width: 1040px)";

export interface Place {
  scene: Scene;
  /** What a details page is about. */
  chore: number | null;
  area: number | null;
  plan: number | null;
}

/** What the address says the page is about. */
export function placeOf(path: string): Place {
  const id = (pattern: string) => Number(matchPath(pattern, path)?.params.id) || null;
  const area = id("/chores/areas/:id");
  const chore = id("/chores/:id");
  const plan = id("/plans/:id");
  const about = { chore, area, plan };
  if (area || chore || plan) return { scene: "detail", ...about };
  const scene: Scene =
    path === "/"
      ? "home"
      : path === "/list"
        ? "list"
        : path === "/family"
          ? "crew"
          : path === "/one"
            ? "one"
            : "slice";
  return { scene, ...about };
}

/** How far the mountains are drawn up the window, so they are the same size on every page. */
export const SCENE_HEIGHT = 330;

/** The strip over Cody's machine: the top of the globe, with the target near the top. */
function strip(w: number, h: number, desktop: boolean, sill: number): View {
  if (desktop) {
    const r = w * 0.5;
    return { r, x: w * 0.56, y: h - sill + 98 + r, dip: 0.98, sink: h * 0.27 };
  }
  const r = Math.min(240, Math.max(180, w * 0.53));
  return { r, x: w * 0.5, y: h - sill + 60 + r, dip: 0.98, sink: 96 };
}

/** The camera for a page. `sill` is the height of the strip while Cody is open. */
export function viewOf(
  scene: Scene,
  w: number,
  h: number,
  desktop: boolean,
  sill: number | null,
): View {
  if (sill !== null) return strip(w, h, desktop, sill);
  if (desktop) {
    const r = Math.min(h * 0.345, w * 0.4);
    return { r, x: w * 0.485, y: h - r * 1.375, dip: 0, sink: 0 };
  }
  const flat = { dip: 0, sink: 0 };
  switch (scene) {
    case "home":
      return { r: 158, x: w * 0.52, y: h - 74, ...flat };
    case "list":
      return { r: 146, x: w * 0.6, y: h - 70, ...flat };
    case "crew":
      return { r: 148, x: w * 0.5, y: h - 128, ...flat };
    case "one": {
      const r = Math.min(w * 0.44, h * 0.56);
      return { r, x: w * 0.5, y: h * 0.56, ...flat };
    }
    case "detail":
      return { r: 205, x: w * 0.5, y: 52 + 205, dip: 0.86, sink: 90 };
    case "slice":
      return { r: 240, x: w * 0.62, y: h - 44 + 240, dip: 1.05, sink: 120 };
  }
}
