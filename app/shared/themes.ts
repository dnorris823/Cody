// The four themes and the three appearances, by id. Both sides use these: the
// server checks a new setting against them, and the frontend's registry in
// src/themes/registry.ts holds what each one brings. index.html holds the same
// ids, for the first paint. See app/DESIGN.md.
//
// Six themes retired on 2026-12-23: warm-paper, nordic, garden, ink, sunny and
// pastel. Four more did on 2026-12-26: black-mesa, black-mesa-v2, jet-age and
// jet-age-v2. A setting saved with one of them stays as it is, and everything
// that reads it shows the default. Don't give a new theme one of those ids.

export const THEMES = [
  { value: "rainier", label: "Rainier" },
  { value: "orcas-island", label: "Orcas Island" },
  { value: "bainbridge", label: "Bainbridge" },
  { value: "just-a-list", label: "Just a list" },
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
