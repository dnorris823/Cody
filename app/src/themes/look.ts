import { useSyncExternalStore } from "react";
import {
  type Appearance,
  DEFAULT_THEME,
  isAppearance,
  isThemeId,
  type Mode,
  type ThemeId,
} from "../../shared/themes.ts";
import { builtTheme } from "./registry.ts";

// A person's look: their theme and Light, Dark or Auto. The server's settings
// are the source of truth. This file puts the look on <html> and keeps a copy
// in localStorage, which the inline script in index.html reads before the
// first paint so the page never flashes the wrong theme.

/** The localStorage key. index.html reads the same key. */
export const LOOK_KEY = "cody.look";

export interface Look {
  theme: ThemeId;
  appearance: Appearance;
}

export const DEFAULT_LOOK: Look = { theme: DEFAULT_THEME, appearance: "auto" };

/** What index.html needs to paint the right theme before the app loads. */
interface CachedLook extends Look {
  themeColor: Record<Mode, string>;
}

export function resolveMode(appearance: Appearance, systemDark: boolean): Mode {
  if (appearance === "auto") return systemDark ? "dark" : "light";
  return appearance;
}

/** A look from settings or storage, with anything unknown replaced by the default. */
export function toLook(theme: unknown, appearance: unknown): Look {
  return {
    theme: isThemeId(theme) ? theme : DEFAULT_LOOK.theme,
    appearance: isAppearance(appearance) ? appearance : DEFAULT_LOOK.appearance,
  };
}

export function readCachedLook(): Look {
  try {
    const cached = JSON.parse(localStorage.getItem(LOOK_KEY) ?? "null") as Partial<Look> | null;
    return toLook(cached?.theme, cached?.appearance);
  } catch {
    return DEFAULT_LOOK;
  }
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

function systemPrefersDark(): boolean {
  return window.matchMedia?.(DARK_QUERY).matches ?? false;
}

/**
 * Put a look on <html>: data-theme, data-appearance and data-mode, and the
 * two theme-color tags. Then save it for the next page load.
 */
export function applyLook(look: Look, systemDark = systemPrefersDark()): void {
  const theme = builtTheme(look.theme);
  const mode = resolveMode(look.appearance, systemDark);
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.dataset.appearance = look.appearance;
  root.dataset.mode = mode;
  setThemeColor(look.appearance === "auto" ? theme.themeColor : forced(theme.themeColor[mode]));
  try {
    const cached: CachedLook = { ...look, theme: theme.id, themeColor: theme.themeColor };
    localStorage.setItem(LOOK_KEY, JSON.stringify(cached));
  } catch {
    // Private mode or full storage. The page still works, it just may flash.
  }
}

function forced(color: string): Record<Mode, string> {
  return { light: color, dark: color };
}

/**
 * index.html has one theme-color tag per phone mode. A forced Light or Dark
 * sets both to the same colour, because the tags follow the phone, not Cody.
 */
function setThemeColor(color: Record<Mode, string>): void {
  ownColor = color;
  paintStatusBar();
}

/** The theme's own colour, and what a touch shows in place of it for now. */
let ownColor: Record<Mode, string> | null = null;
let statusBar: string | null = null;

/**
 * Lets a theme's `Ambient` colour the status bar while something meets the top
 * of the page, such as a sky. Null gives it back. This file is the only one
 * that writes the tags, so a change of look can't overwrite the sky.
 */
export function setStatusBar(color: string | null): void {
  statusBar = color;
  paintStatusBar();
}

function paintStatusBar(): void {
  const color = statusBar ? forced(statusBar) : ownColor;
  if (!color) return;
  for (const mode of ["light", "dark"] as const) {
    const tag = document.querySelector<HTMLMetaElement>(
      `meta[name="theme-color"][media="(prefers-color-scheme: ${mode})"]`,
    );
    tag?.setAttribute("content", color[mode]);
  }
}

function subscribeQuery(query: string) {
  return (onChange: () => void) => {
    const list = window.matchMedia?.(query);
    list?.addEventListener("change", onChange);
    return () => list?.removeEventListener("change", onChange);
  };
}

const subscribeDark = subscribeQuery(DARK_QUERY);
const subscribeReducedMotion = subscribeQuery("(prefers-reduced-motion: reduce)");
/** Where styles.css swaps the bottom bar for the sidebar. */
const WIDE_QUERY = "(min-width: 900px)";
const subscribeWide = subscribeQuery(WIDE_QUERY);

/** Whether the phone is in dark mode right now. */
export function useSystemDark(): boolean {
  return useSyncExternalStore(subscribeDark, systemPrefersDark, () => false);
}

/** Whether the person asked their device for less motion. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
    () => false,
  );
}

/** Whether the page has the desktop layout, with the sidebar. */
export function useWide(): boolean {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia?.(WIDE_QUERY).matches ?? false,
    () => false,
  );
}
