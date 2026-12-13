// The family's user guide, as Cody's chat reads it.
//
// app/guide/guide.md is the one source. Cody's read_guide tool returns it, and
// scripts/build-guide.ts turns the same file into docs/guide.html for people.
// The guide holds no family data: its examples are invented, like the seed.

import { readFileSync } from "node:fs";

const GUIDE_PATH = new URL("../guide/guide.md", import.meta.url);

let cached: string | null = null;

/** The guide's Markdown, read once. */
export function guideMarkdown(): string {
  cached ??= readFileSync(GUIDE_PATH, "utf8");
  return cached;
}

/**
 * The guide for the model: the Markdown without its screenshots. A
 * screenshot line is an image path the model can't open, so it only costs
 * tokens.
 */
export function guideForAgent(markdown = guideMarkdown()): string {
  return markdown
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) => !/^!\[[^\]]*\]\([^)]*\)\s*$/.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}
