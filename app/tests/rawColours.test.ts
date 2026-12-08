import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Colours belong to themes. Outside src/themes/, the frontend names a colour
// only through a token such as var(--accent). See app/DESIGN.md.

const ROOT = join(import.meta.dirname, "..");
const THEMES_DIR = join("src", "themes") + sep;

const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;
const COLOUR_FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/gi;

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return filesUnder(path);
    return /\.(css|tsx?)$/.test(name) ? [path] : [];
  });
}

function rawColours(text: string): string[] {
  return [...(text.match(HEX) ?? []), ...(text.match(COLOUR_FUNCTION) ?? [])];
}

describe("raw colours", () => {
  it("finds hex values and colour functions", () => {
    expect(rawColours("color: #fff; background: #1d1a18aa")).toEqual(["#fff", "#1d1a18aa"]);
    expect(rawColours("box-shadow: 0 1px 2px rgb(0 0 0 / 0.1)")).toEqual(["rgb("]);
    expect(rawColours("color-mix(in oklab, var(--good) 40%, var(--line))")).toEqual([]);
    expect(rawColours('href="#how-points"')).toEqual([]);
  });

  it("appear only in theme files", () => {
    const files = [...filesUnder(join(ROOT, "src")), join(ROOT, "index.html")];
    const found = files
      .map((path) => relative(ROOT, path))
      .filter((path) => !path.startsWith(THEMES_DIR))
      .flatMap((path) =>
        rawColours(readFileSync(join(ROOT, path), "utf8")).map((c) => `${path}: ${c}`),
      );
    expect(found, "Use a token from app/DESIGN.md instead").toEqual([]);
  });
});
