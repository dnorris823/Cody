import { createContext, type ReactNode } from "react";
import type { HolidayId } from "../../../../shared/holidays.ts";

// What a holiday adds to the scenes. Its art lies over the pictures that are there already,
// so a tree keeps its lights wherever the tree stands, on a phone and on a wide screen. Each
// holiday is a file of its own, and it loads only while it shows.

/** What lies over one picture. */
export interface Over {
  /** The picture's own size. Everything in `draw` counts in these pixels. */
  box: readonly [width: number, height: number];
  /** `cut` is the part of the picture that shows, from 0 to 1. */
  draw: (cut: readonly [number, number]) => ReactNode;
}
export interface HolidayArt {
  /** By the name of the picture in art/, such as "r-firs". */
  over: Partial<Record<string, Over>>;
  /** Small prints. They take turns in the headers and in the empty lists. */
  prints: readonly string[];
}

export const HOLIDAY_ART: Record<HolidayId, () => Promise<{ art: HolidayArt }>> = {
  christmas: () => import("./christmas.tsx"),
};

/** The art that shows now, or null. */
export const HolidayContext = createContext<HolidayArt | null>(null);
