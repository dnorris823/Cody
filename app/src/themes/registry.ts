import { DEFAULT_THEME, isThemeId, type Mode, THEMES, type ThemeId } from "../../shared/themes.ts";
import { plainTouches } from "./plain.ts";
import { pnwTouches } from "./pnw/pnw.tsx";
import type { ThemeTouches } from "./touches.ts";

// Every theme, one entry each. See "Add a theme" in app/DESIGN.md.

export interface ThemeEntry {
  /**
   * The phone's status bar and browser bar, in each mode. Usually the canvas
   * colour, so the bar and the page read as one surface.
   */
  themeColor: Record<Mode, string>;
  /** What the theme draws with code. */
  touches: ThemeTouches;
  /**
   * It has no picture, and its first page is only boxes to tick. Nothing celebrates, and the
   * Themes page leaves out what is set for a picture.
   */
  bare?: true;
}

export const THEME_REGISTRY: Record<ThemeId, ThemeEntry> = {
  // Rainier. A trail map on kraft paper, with the mountain over Summary. The
  // family default. It shares its paper, its scenes and its touches with the
  // next two: src/themes/pnw/.
  rainier: {
    themeColor: { light: "#e9dcc2", dark: "#1f2a25" },
    touches: pnwTouches,
  },

  // Orcas Island. A chart on linen, and the golden Sound with its orcas.
  "orcas-island": {
    themeColor: { light: "#e4eae6", dark: "#1b3342" },
    touches: pnwTouches,
  },

  // Bainbridge. Painted steel and a timetable, and the evening ferry.
  bainbridge: {
    themeColor: { light: "#f1ebdf", dark: "#0f3439" },
    touches: pnwTouches,
  },

  // Just a list. A sheet of paper with boxes to tick, and nothing else.
  "just-a-list": {
    themeColor: { light: "#ffffff", dark: "#1b1b1b" },
    touches: plainTouches,
    bare: true,
  },
};

export interface Theme extends ThemeEntry {
  id: ThemeId;
}

/** The themes the picker offers, in their order in shared/themes.ts. */
export const allThemes = (): Theme[] =>
  THEMES.map(({ value }) => ({ id: value, ...THEME_REGISTRY[value] }));

/**
 * The theme to show for a chosen id. An id that has retired, or one from another
 * version of Cody, shows the default instead.
 */
export function themeFor(id: string): Theme {
  const known = isThemeId(id) ? id : DEFAULT_THEME;
  return { id: known, ...THEME_REGISTRY[known] };
}
