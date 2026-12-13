// Builds docs/guide.html from app/guide/guide.md and its screenshots.
//
//   npm run guide
//
// Run it after any change to the guide. A test fails while the page is out of
// date. Take screenshots only from a copy running on invented seed data, never
// from the live copy.

import { readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { type LoadImage, renderGuide } from "./guideHtml.ts";

const APP = join(import.meta.dirname, "..");
export const GUIDE_MD = join(APP, "guide", "guide.md");
export const GUIDE_HTML = join(APP, "..", "docs", "guide.html");

const MIME: Record<string, string> = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

/** A screenshot named in the guide, relative to app/guide. */
export const loadGuideImage: LoadImage = (path) => {
  const mime = MIME[extname(path).toLowerCase()];
  if (!mime) throw new Error(`The guide can't inline ${path}. Use .webp, .png or .jpg.`);
  return { mime, base64: readFileSync(join(APP, "guide", path)).toString("base64") };
};

/** The page as it should be now. */
export function buildGuide(): string {
  return renderGuide(readFileSync(GUIDE_MD, "utf8"), loadGuideImage);
}

if (import.meta.main) {
  writeFileSync(GUIDE_HTML, buildGuide());
  console.log(`Wrote ${GUIDE_HTML}`);
}
