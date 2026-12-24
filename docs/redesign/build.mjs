// Puts the mock into one file, mocks.html, that opens from disk.
//
//   node build.mjs
//
// The fonts are in fonts/, with their licences.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

const here = new URL("./", import.meta.url);
// Git on Windows can write these files with its own line endings.
const read = (path) => readFileSync(new URL(path, here), "utf8").replaceAll("\r\n", "\n");
const ART = "scenes/";
const FILES = [`${ART}light.ts`, `${ART}print.js`, `${ART}draw.ts`, `${ART}art.js`, "src/themes.js", "src/household.js", "src/model.js", "src/state.js", "src/ui.js", "src/pages.js", "src/cody.js", "src/app.js"];

/**
 * Each file is a module. In one script they share a scope, so the imports and the
 * word "export" go, and names that repeat are kept inside their own file.
 */
export function bundle(files = FILES) {
  return files.map((path) => {
    const code = (path.endsWith(".ts") ? stripTypeScriptTypes(read(path)) : read(path)).replace(/^import [\s\S]*?;\n/gm, "");
    const out = [...code.matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => m[1]);
    return `// ---- ${path}\nconst { ${out.join(", ")} } = (() => {\n${code.replace(/^export /gm, "")}\nreturn { ${out.join(", ")} };\n})();`;
  }).join("\n\n");
}

// The printed layers go in as data, so the file opens from disk. Paper, ink and edges are
// for the styles. The rest are for the pictures.
const image = (name) => `data:image/webp;base64,${readFileSync(new URL(`../../app/src/themes/pnw/art/${name}.webp`, here)).toString("base64")}`;
const names = readdirSync(new URL("../../app/src/themes/pnw/art/", here)).filter((n) => n.endsWith(".webp")).map((n) => n.slice(0, -5));
const inStyles = (n) => /^(fade|sun)$|-(paper|ink|edge|trees)$/.test(n);
export const layers = Object.fromEntries(names.filter((n) => !inStyles(n) && !/-(cut|rings)$/.test(n)).map((n) => [n, image(n)]));
const url = (n) => `url(${image(n)})`;
export const papers = `:root{--fade:${url("fade")};--sunshape:${url("sun")}}
${[["rainier", "r"], ["orcas-island", "o"], ["bainbridge", "b"]].map(([id, k]) => `[data-theme="${id}"]{--paper:${url(`${k}-paper`)};--uneven:${url(`${k}-ink`)};--lip:${url(`${k}-edge`)};--edge:${k === "r" ? url("r-trees") : `var(--lip)`}}`).join("\n")}`;

const font = (path) => readFileSync(new URL(`fonts/${path}`, here)).toString("base64");
const face = (family, weight, path, style = "normal") =>
  `@font-face{font-family:"${family}";font-weight:${weight};font-style:${style};font-display:swap;src:url(data:font/woff2;base64,${font(path)}) format("woff2")}`;
export const fonts = [
  face("Signika Variable", "300 700", "signika.woff2"),
  face("Piazzolla Variable", "100 900", "piazzolla.woff2"),
  face("Piazzolla Variable", "100 900", "piazzolla-italic.woff2", "italic"),
  ...[400, 500, 600, 700].map((w) => face("Barlow Semi Condensed", w, `barlow-${w}.woff2`)),
].join("\n");

if (process.argv[1]?.endsWith("build.mjs")) {
  const results = existsSync(new URL("measure/results.json", here)) ? read("measure/results.json") : "null";
  const summary = existsSync(new URL("summary/summary.json", here)) ? read("summary/summary.json") : "null";
  const html = read("page.html")
    .replace("/*FONTS*/", () => `${fonts}\n${papers}`)
    .replace("/*CSS*/", () => `${read("src/scene.css")}\n${read("src/mock.css")}`)
    .replace("/*JS*/", () => bundle().replace("/*LAYERS*/{}", () => JSON.stringify(layers)).replace("/*RESULTS*/null", () => results).replace("/*SUMMARY*/null", () => summary.replace(/<\//g, "<\\/")));
  writeFileSync(new URL("mocks.html", here), html);
  console.log(`mocks.html: ${Math.round(html.length / 1024)} KB`);
}
