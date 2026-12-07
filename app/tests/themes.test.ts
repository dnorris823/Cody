import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SETTINGS } from "../shared/settings.ts";
import { DEFAULT_THEME, type Mode, THEMES, type ThemeId } from "../shared/themes.ts";
import { builtThemes, THEME_REGISTRY } from "../src/themes/registry.ts";

// Every built theme, in light and dark, against the token contract in
// app/DESIGN.md. A new theme is checked as soon as its registry entry lands.

const ROOT = join(import.meta.dirname, "..");
const THEMES_DIR = join(ROOT, "src", "themes");

/** Every colour token a theme defines in its light block. */
const COLOUR_TOKENS = [
  "canvas",
  "surface",
  "surface-sunk",
  "text",
  "text-muted",
  "line",
  "accent",
  "on-accent",
  "accent-soft",
  "cody",
  "on-cody",
  "cody-soft",
  "good",
  "on-good",
  "bad",
  "on-bad",
  "on-person",
  "calendar-chores",
  "celebrate-1",
  "celebrate-2",
  "celebrate-3",
  "celebrate-4",
  "celebrate-5",
] as const;

const OTHER_THEME_TOKENS = [
  "shadow-pressed",
  "shadow-float",
  "shadow-fab",
  "shadow-sheet",
  "shadow-dialog",
  "shadow-panel",
  "scrim",
] as const;

/** Text needs 4.5:1. An icon or a control's edge needs 3:1 (WCAG 1.4.3 and 1.4.11). */
const TEXT = 4.5;
const ICON = 3;

const PAIRS: [fg: string, bg: string, min: number][] = [
  ["text", "canvas", TEXT],
  ["text", "surface", TEXT],
  ["text", "surface-sunk", TEXT],
  ["text", "accent-soft", TEXT],
  ["text-muted", "canvas", TEXT],
  ["text-muted", "surface", TEXT],
  ["text-muted", "surface-sunk", TEXT],
  ["accent", "canvas", TEXT],
  ["accent", "surface", TEXT],
  ["accent", "accent-soft", TEXT],
  ["on-accent", "accent", TEXT],
  ["cody", "cody-soft", TEXT],
  ["on-cody", "cody", TEXT],
  ["cody", "surface", ICON],
  ["good", "surface", TEXT],
  ["bad", "canvas", TEXT],
  ["bad", "surface", TEXT],
  ["on-bad", "bad", TEXT],
  ["on-good", "good", ICON],
];

/**
 * The Cody tint must not sit close to the accent, so a button that costs money
 * never passes for an ordinary one. Distance in OKLab, where 0.02 is about the
 * smallest difference a person can see.
 */
const CODY_ACCENT_MIN_DISTANCE = 0.15;

/**
 * Pairs that fail today and are on record. Only the colours Cody had before
 * themes may be listed. The Warm paper pull request replaces them and empties
 * this list. A listed pair that starts to pass fails the test, so the list
 * can't go stale.
 */
const KNOWN_FAILURES: Partial<Record<ThemeId, string[]>> = {
  "warm-paper": [
    "light accent on canvas",
    "light accent on surface",
    "light accent on accent-soft",
    "light on-accent on accent",
    "light good on surface",
    "dark on-accent on accent",
    "dark on-bad on bad",
    "dark on-good on good",
  ],
};

// ---------------------------------------------------------------- CSS

interface Rule {
  selector: string;
  body: string;
}

/** Top-level rules only. At-rules such as @media and @import are skipped. */
function topLevelRules(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i);
    const semi = text.indexOf(";", i);
    if (open === -1) break;
    if (semi !== -1 && semi < open) {
      i = semi + 1;
      continue;
    }
    let depth = 1;
    let j = open + 1;
    while (j < text.length && depth > 0) {
      if (text[j] === "{") depth++;
      if (text[j] === "}") depth--;
      j++;
    }
    const selector = text.slice(i, open).trim();
    if (!selector.startsWith("@")) rules.push({ selector, body: text.slice(open + 1, j - 1) });
    i = j;
  }
  return rules;
}

function declarations(body: string): Map<string, string> {
  const props = new Map<string, string>();
  for (const m of body.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    props.set(m[1] as string, (m[2] as string).trim());
  }
  return props;
}

function themeCss(id: string): string {
  return readFileSync(join(THEMES_DIR, `${id}.css`), "utf8");
}

function block(id: string, mode: Mode): Map<string, string> {
  const selector =
    mode === "light" ? `[data-theme="${id}"]` : `[data-theme="${id}"][data-mode="dark"]`;
  const rule = topLevelRules(themeCss(id)).find((r) => r.selector === selector);
  return rule ? declarations(rule.body) : new Map();
}

/** The tokens a theme sets in one mode: the light block, with dark on top. */
function tokens(id: string, mode: Mode): Map<string, string> {
  const light = block(id, "light");
  return mode === "light" ? light : new Map([...light, ...block(id, "dark")]);
}

function resolve(props: Map<string, string>, name: string, seen = new Set<string>()): string {
  const value = props.get(name);
  if (value === undefined) throw new Error(`--${name} is not set`);
  const ref = /^var\(--([\w-]+)\)$/.exec(value);
  if (!ref) return value;
  if (seen.has(name)) throw new Error(`--${name} refers to itself`);
  return resolve(props, ref[1] as string, new Set([...seen, name]));
}

// ---------------------------------------------------------------- colour

function rgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`${hex} is not a #rgb or #rrggbb colour`);
  const full =
    (m[1] as string).length === 3 ? [...(m[1] as string)].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => Number.parseInt((full as string).slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
}

function linear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map(linear) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

function oklab(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map(linear) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabDistance(a: string, b: string): number {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

// ---------------------------------------------------------------- tests

const built = builtThemes();
const cases = built.flatMap(({ id }) => (["light", "dark"] as const).map((mode) => ({ id, mode })));

describe("the colour maths", () => {
  it("matches known WCAG ratios", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });

  it("puts black and white one OKLab unit apart", () => {
    expect(oklabDistance("#000000", "#ffffff")).toBeCloseTo(1, 3);
  });
});

describe("the theme registry", () => {
  it("lists every theme in the setting, and nothing else", () => {
    expect(Object.keys(THEME_REGISTRY).sort()).toEqual(THEMES.map((t) => t.value).sort());
  });

  it("has the default theme built", () => {
    expect(THEME_REGISTRY[DEFAULT_THEME]).not.toBeNull();
    expect(SETTINGS.theme.default).toBe(DEFAULT_THEME);
  });

  it("has a CSS file for every built theme, and an entry for every CSS file", () => {
    const files = readdirSync(THEMES_DIR)
      .filter((f) => f.endsWith(".css"))
      .map((f) => f.replace(/\.css$/, ""))
      .sort();
    expect(files).toEqual(built.map((t) => t.id).sort());
  });

  it("matches index.html's fallback for a first visit", () => {
    const html = readFileSync(join(ROOT, "index.html"), "utf8");
    expect(html).toContain(`look.theme || "${DEFAULT_THEME}"`);
  });

  it("matches the web app manifest for the default theme", () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, "public", "manifest.webmanifest"), "utf8"));
    const entry = THEME_REGISTRY[DEFAULT_THEME];
    expect(manifest.theme_color).toBe(entry?.themeColor.light);
    expect(manifest.background_color).toBe(resolve(tokens(DEFAULT_THEME, "light"), "canvas"));
  });
});

describe.each(built.map((t) => t.id))("theme %s", (id) => {
  it("sets every token in its light block", () => {
    const light = block(id, "light");
    const missing = [...COLOUR_TOKENS, ...OTHER_THEME_TOKENS].filter((t) => !light.has(t));
    expect(missing).toEqual([]);
  });

  it("uses hex for every colour token, so contrast can be checked", () => {
    for (const mode of ["light", "dark"] as const) {
      const props = tokens(id, mode);
      for (const name of COLOUR_TOKENS) expect(() => rgb(resolve(props, name))).not.toThrow();
    }
  });

  it("has a theme-color for each mode", () => {
    const entry = THEME_REGISTRY[id];
    for (const mode of ["light", "dark"] as const) {
      expect(() => rgb(entry?.themeColor[mode] ?? "")).not.toThrow();
    }
  });
});

describe.each(cases)("theme $id in $mode", ({ id, mode }) => {
  const props = tokens(id, mode);
  const color = (name: string) => resolve(props, name);
  const known = new Set(KNOWN_FAILURES[id] ?? []);

  it.each(PAIRS)("%s on %s reaches %s:1", (fg, bg, min) => {
    const ratio = contrast(color(fg), color(bg));
    const label = `${mode} ${fg} on ${bg}`;
    if (known.has(label)) {
      expect(ratio, `${label} passes now. Take it off KNOWN_FAILURES.`).toBeLessThan(min);
    } else {
      expect(ratio, `${id} ${label} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(min);
    }
  });

  it("keeps the Cody tint well away from the accent", () => {
    expect(oklabDistance(color("cody"), color("accent"))).toBeGreaterThanOrEqual(
      CODY_ACCENT_MIN_DISTANCE,
    );
  });
});

describe("known failures", () => {
  it("are listed only for the colours Cody had before themes", () => {
    expect(Object.keys(KNOWN_FAILURES)).toEqual(["warm-paper"]);
  });
});

describe("the token contract", () => {
  it("defines every token the components use", () => {
    const styles = readFileSync(join(ROOT, "src", "styles.css"), "utf8");
    const defaults = new Set([...styles.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    const themeTokens = new Set([...COLOUR_TOKENS, ...OTHER_THEME_TOKENS].map((t) => `--${t}`));
    // Set per element at run time: confetti pieces, calendar chips, health bars.
    const runtime = new Set(["--x", "--drift", "--spin", "--delay", "--cal", "--health"]);
    const used = new Set([...styles.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1] as string));
    const undefinedTokens = [...used].filter(
      (t) => !defaults.has(t) && !themeTokens.has(t) && !runtime.has(t),
    );
    expect(undefinedTokens).toEqual([]);
  });

  it("keeps the old colour names out of the components", () => {
    const styles = readFileSync(join(ROOT, "src", "styles.css"), "utf8");
    const old = styles.match(/var\(--(?:bg|sunk|ink|muted|accent-ink|cody-ink|radius)\)/g);
    expect(old).toBeNull();
  });
});
