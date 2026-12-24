// The seven themes and the three appearances, by id. Both sides use these: the
// server checks a new setting against them, and the frontend's registry in
// src/themes/registry.ts says which themes are built. index.html holds the same
// ids, for the first paint. See app/DESIGN.md.
//
// Six themes retired on 2026-12-23: warm-paper, nordic, garden, ink, sunny and
// pastel. A setting saved with one of them stays as it is, and everything that
// reads it shows the default. Don't give a new theme one of those ids.

export const THEMES = [
  { value: "rainier", label: "Rainier" },
  { value: "orcas-island", label: "Orcas Island" },
  { value: "bainbridge", label: "Bainbridge" },
  { value: "black-mesa", label: "Black Mesa" },
  { value: "black-mesa-v2", label: "Black Mesa v2" },
  { value: "jet-age", label: "Jet Age" },
  { value: "jet-age-v2", label: "Jet Age v2" },
] as const;

export type ThemeId = (typeof THEMES)[number]["value"];

export const DEFAULT_THEME: ThemeId = "rainier";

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
