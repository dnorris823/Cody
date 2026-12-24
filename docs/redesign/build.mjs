// Puts the mocks into one file, mocks.html, that opens from disk.
//
//   node build.mjs
//
// The fonts are in fonts/, with their licences.

import { readFileSync, writeFileSync, existsSync } from "node:fs";

const here = new URL("./", import.meta.url);
const read = (path) => readFileSync(new URL(path, here), "utf8");
const FILES = ["household", "looks", "model", "art", "state", "week", "parts", "a-days", "b-sides", "c-list", "words", "compare", "app"];

// Each file is a module. In one script they share a scope, so the imports and
// the word "export" go, and names that repeat are kept inside their own file.
const js = FILES.map((name) => {
  const code = read(`src/${name}.js`)
    .replace(/^import [\s\S]*?;\n/gm, "")
    .replace(/^export \{[^}]*\};?\n/gm, "");
  const out = [...code.matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => m[1]);
  const body = code.replace(/^export /gm, "");
  return `// ---- ${name}.js\nconst { ${out.join(", ")} } = (() => {\n${body}\nreturn { ${out.join(", ")} };\n})();`;
}).join("\n\n");

const font = (path) => readFileSync(new URL(`fonts/${path}`, here)).toString("base64");
const face = (family, weight, path, style = "normal") =>
  `@font-face{font-family:"${family}";font-weight:${weight};font-style:${style};font-display:swap;src:url(data:font/woff2;base64,${font(path)}) format("woff2")}`;
const fonts = [
  face("Signika Variable", "300 700", "signika.woff2"),
  face("Piazzolla Variable", "100 900", "piazzolla.woff2"),
  face("Piazzolla Variable", "100 900", "piazzolla-italic.woff2", "italic"),
  ...[400, 500, 600, 700].map((w) => face("Barlow Semi Condensed", w, `barlow-${w}.woff2`)),
].join("\n");

const results = existsSync(new URL("measure/results.json", here)) ? read("measure/results.json") : "null";
const html = read("page.html")
  .replace("/*FONTS*/", () => fonts)
  .replace("/*CSS*/", () => read("src/mocks.css"))
  .replace("/*JS*/", () => js.replace("/*RESULTS*/null", () => results));
writeFileSync(new URL("mocks.html", here), html);

// The tables in README.md, from the same words and numbers.
const { DECIDE, DIRECTIONS, GOOD, HOMES_TABLE, MERGES, QUESTIONS, THEMES } = await import("./src/words.js");
const R = JSON.parse(results);
const taps = (r) => `${r.taps}${r.screens ? `, then ${r.screens} screens down` : ""}`;
const line = (cells) => `| ${cells.join(" | ")} |`;
const sum = (r) => `${r.chores + r.events}`;
const cols = ["today", "a", "b", "c"];
const parts = {
  numbers: [
    line(["", "Today's app", "Days", "Side by side", "One list"]),
    line(["---", "---", "---", "---", "---"]),
    line(["Chores, tasks and events named on the first phone screen", ...cols.map((k) => sum(R[k].home))]),
    line(["The same on a computer, 1280 by 800", ...cols.map((k) => sum(R[k].desk))]),
    line(["Rows on the full list's first screen", ...cols.map((k) => R[k].list.chores)]),
    ...QUESTIONS.map(([q, t]) => line([`Taps: ${t}`, ...cols.map((k) => (q === "late" && k === "today" ? "No screen says it" : taps(R[k][q])))])),
  ],
  three: DIRECTIONS.map(([, n, w], x) => `- **${n}.** ${w} Good at: ${GOOD[x][1]} Weak at: ${GOOD[x][2]}`),
  decide: DECIDE.map(([t, w]) => `- **${t}.** ${w}`),
  merges: MERGES.map(([t, w]) => `- **${t}.** ${w}`),
  homes: [line(["Today", "Days", "Side by side", "One list"]), line(["---", "---", "---", "---"]), ...HOMES_TABLE.map(([f, a, b, c]) => line(c === undefined ? [f, a, "The same", "The same"] : [f, a, b, c]))],
  themes: THEMES.map(([t, w]) => `- **${t}.** ${w}`),
};
let readme = read("README.md");
for (const [name, lines] of Object.entries(parts)) {
  readme = readme.replace(new RegExp(`(<!-- ${name} -->\\n)[\\s\\S]*?(<!-- end ${name} -->)`), (_, a, b) => `${a}${lines.join("\n")}\n${b}`);
}
writeFileSync(new URL("README.md", here), readme);
console.log(`mocks.html: ${Math.round(html.length / 1024)} KB`);
