import { DEFAULT_THEME, type Mode, type ThemeId } from "../../shared/themes.ts";
import {
  BlackMesaBoot,
  BlackMesaCascade,
  BlackMesaCrowbar,
  blackMesaGreeting,
} from "./black-mesa.tsx";
import { ResonanceCascade } from "./black-mesa-v2.tsx";
import { JetAgeAmbient, JetAgeCelebration, JetAgeTear, jetAgeGreeting } from "./jet-age.tsx";
import type { ThemeOption } from "./options.ts";
import type { ThemeParts } from "./parts.ts";
import { pnwTouches } from "./pnw/pnw.tsx";
import type { ThemeTouches } from "./touches.ts";

// Every theme, one entry each. A theme that isn't built yet is null, and the
// picker hides it. Its pull request replaces its own null with an entry, adds
// src/themes/<id>.css, and adds its fonts. Keep the blank line and comment
// between entries: they let two theme pull requests merge without a conflict.
// See "Add a theme" in app/DESIGN.md.

export interface ThemeEntry {
  /**
   * The phone's status bar and browser bar, in each mode. Usually the canvas
   * colour, so the bar and the page read as one surface.
   */
  themeColor: Record<Mode, string>;
  /** Code-driven touches. Leave out any the theme doesn't change. */
  touches?: ThemeTouches;
  /**
   * Loads what the theme draws its own way: the frame, some pages, the chore
   * row. It runs only while the theme is on screen. See parts.ts.
   */
  parts?: () => Promise<ThemeParts>;
  /** The theme's own switches, for the Theme card in Settings. All start off. */
  options?: readonly ThemeOption[];
}

export const THEME_REGISTRY: Record<ThemeId, ThemeEntry | null> = {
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

  // Black Mesa. The facility by day, the same facility at night through the
  // suit's visor. The crowbar, the cascade, the morning boot and the greeting.
  "black-mesa": {
    themeColor: { light: "#d7d1c1", dark: "#1b2527" },
    touches: {
      Ambient: BlackMesaBoot,
      Celebration: BlackMesaCascade,
      DoneMark: BlackMesaCrowbar,
      greeting: blackMesaGreeting,
    },
  },

  // Black Mesa v2. The facility as a 1998 game would draw it, with a room for
  // each area of the home. It brings its own layout, which loads when it is on.
  "black-mesa-v2": {
    themeColor: { light: "#c3c4af", dark: "#292d25" },
    touches: { Celebration: ResonanceCascade },
    parts: () => import("./black-mesa-v2/parts.ts").then((m) => m.parts),
    options: [
      {
        key: "sound",
        label: "Sounds",
        help: "A switch, the lights and the tram, on this device.",
      },
      {
        key: "smooth",
        label: "Smooth graphics",
        help: "Softer and sharper, like a graphics card from the time. It uses more battery.",
      },
    ],
  },

  // Jet Age. A small airline around 1960: the terminal at noon, a night flight.
  // The status bar matches the roof at the top of every page. The board, the
  // windows and the pass are CSS; the roof, the lounge clocks, the tear, the
  // jet and the greeting are code.
  "jet-age": {
    themeColor: { light: "#ffffff", dark: "#1b2a43" },
    touches: {
      Ambient: JetAgeAmbient,
      Celebration: JetAgeCelebration,
      DoneMark: JetAgeTear,
      greeting: jetAgeGreeting,
    },
  },

  // Jet Age v2. The house is a small globe on a 1960s dispatch desk: areas are
  // countries, chores are airports, and doing one flies your plane there. It has
  // a layout of its own, so nearly all of it is in src/themes/jet-age-v2/.
  "jet-age-v2": {
    themeColor: { light: "#d9ecf4", dark: "#03141f" },
    parts: () => import("./jet-age-v2/parts.ts").then((m) => m.parts),
    options: [
      {
        key: "sound",
        label: "Sounds",
        help: "A jet going over, the board turning, and Cody's teleprinter. On this device only.",
      },
    ],
  },
};

export interface BuiltTheme extends ThemeEntry {
  id: ThemeId;
}

/** The themes the picker offers, in the order of the registry. */
export function builtThemes(): BuiltTheme[] {
  return (Object.entries(THEME_REGISTRY) as [ThemeId, ThemeEntry | null][]).flatMap(
    ([id, entry]) => (entry ? [{ id, ...entry }] : []),
  );
}

/**
 * The theme to show for a chosen id. A theme that isn't built yet, or an id
 * from a newer or older version of Cody, shows the default instead.
 */
export function builtTheme(id: string): BuiltTheme {
  const entry = THEME_REGISTRY[id as ThemeId];
  if (entry) return { id: id as ThemeId, ...entry };
  const fallback = THEME_REGISTRY[DEFAULT_THEME];
  if (!fallback) throw new Error(`The default theme ${DEFAULT_THEME} has no registry entry`);
  return { id: DEFAULT_THEME, ...fallback };
}
