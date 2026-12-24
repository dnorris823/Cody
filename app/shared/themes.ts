// The ten themes and the three appearances, by id. Both sides use these: the
// server checks a saved setting against them, and the frontend's registry in
// src/themes/registry.ts says which themes are built. See app/DESIGN.md.

export const THEMES = [
  { value: "rainier", label: "Rainier" },
  { value: "orcas-island", label: "Orcas Island" },
  { value: "bainbridge", label: "Bainbridge" },
  { value: "warm-paper", label: "Warm paper" },
  { value: "nordic", label: "Nordic" },
  { value: "garden", label: "Garden" },
  { value: "ink", label: "Ink" },
  { value: "sunny", label: "Sunny" },
  { value: "pastel", label: "Pastel" },
  { value: "black-mesa", label: "Black Mesa" },
  { value: "black-mesa-v2", label: "Black Mesa v2" },
  { value: "jet-age", label: "Jet Age" },
  { value: "jet-age-v2", label: "Jet Age v2" },
] as const;

export type ThemeId = (typeof THEMES)[number]["value"];

export const DEFAULT_THEME: ThemeId = "warm-paper";

/** Auto follows the phone. Light and Dark ignore it. */
export const APPEARANCES = [
  { value: "auto", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;

export type Appearance = (typeof APPEARANCES)[number]["value"];

/** What a theme shows in one moment: the appearance, resolved against the phone. */
export type Mode = "light" | "dark";

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((t) => t.value === value);
}

export function isAppearance(value: unknown): value is Appearance {
  return APPEARANCES.some((a) => a.value === value);
}

export function themeLabel(id: ThemeId): string {
  return THEMES.find((t) => t.value === id)?.label ?? id;
}
