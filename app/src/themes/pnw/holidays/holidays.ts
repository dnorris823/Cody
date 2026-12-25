import { type ComponentType, createContext, type ReactNode } from "react";
import type { HolidayId } from "../../../../shared/holidays.ts";
import type { PnwTheme } from "../light.ts";

// What a holiday adds to the scenes. Its art lies over the pictures that are there already,
// so a tree keeps its lights wherever the tree stands, on a phone and on a wide screen. Each
// holiday is a file of its own, and it loads only while it shows.

/** What lies over one picture. */
export interface Over {
  /** The picture's own size. Everything in `draw` counts in these pixels. */
  box: readonly [width: number, height: number];
  /** Only on a wide screen. On a phone `Near` shows the same thing larger. */
  wide?: true;
  /** `cut` is the part of the picture that shows, from 0 to 1. */
  draw: (cut: readonly [number, number]) => ReactNode;
}
export interface HolidayArt {
  /** In the sky of the header, behind the land and in front of the sun. */
  Sky?: ComponentType<{ theme: PnwTheme; wide: boolean }>;
  /** In the header too, in front of the land and behind the haze, such as a branch. */
  Front?: ComponentType<{ theme: PnwTheme; wide: boolean }>;
  /**
   * In the header, in front of everything, and on a phone in front of the haze behind the words
   * too. So it stays under the words there: at the right, or in the lower half.
   */
  Near?: ComponentType<{ theme: PnwTheme; wide: boolean }>;
  /** In the open air between the page and the view at the foot. Under water there is none. */
  Air?: ComponentType<{ theme: PnwTheme; wide: boolean }>;
  /** How the moon looks after dark. */
  moon?: "crooked";
  /** What rises through the water in Orcas Island in place of the bubbles: a path, 10 by 10. */
  bubble?: { d: string; colors: readonly string[] };
  /** By the name of the picture in art/, such as "r-firs". */
  over: Partial<Record<string, Over>>;
  /** Small prints. They take turns in the headers and in the empty lists. */
  prints: readonly string[];
}

export const HOLIDAY_ART: Record<HolidayId, () => Promise<{ art: HolidayArt }>> = {
  "new-year": () => import("./new-year.tsx"),
  "mlk-day": () => import("./mlk-day.tsx"),
  valentines: () => import("./valentines.tsx"),
  "st-patricks": () => import("./st-patricks.tsx"),
  easter: () => import("./easter.tsx"),
  "mothers-day": () => import("./mothers-day.tsx"),
  "memorial-day": () => import("./memorial-day.tsx"),
  juneteenth: () => import("./juneteenth.tsx"),
  "fathers-day": () => import("./fathers-day.tsx"),
  "independence-day": () => import("./independence-day.tsx"),
  "labor-day": () => import("./labor-day.tsx"),
  halloween: () => import("./halloween.tsx"),
  "veterans-day": () => import("./veterans-day.tsx"),
  thanksgiving: () => import("./thanksgiving.tsx"),
  christmas: () => import("./christmas.tsx"),
};

/** The art that shows now, or null. */
export const HolidayContext = createContext<HolidayArt | null>(null);
