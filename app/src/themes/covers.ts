import type { Mode, ThemeId } from "../../shared/themes.ts";

// The first page in each theme, on a phone, in light and in dark. The Themes page shows them.
// They are pictures of Cody with invented people. DESIGN.md says how to take one.

const FILES = import.meta.glob<string>("./covers/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});

export const coverOf = (theme: ThemeId, mode: Mode): string | undefined =>
  FILES[`./covers/${theme}-${mode}.webp`];
