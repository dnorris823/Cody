// Writes the three theme files in the shape app/DESIGN.md asks for: every token in the
// contract from the palettes in docs/redesign/src/themes.js, then the rules in details/.
//
//   node make.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { THEMES } from "../../redesign/src/themes.js";
import { checkFor } from "./src/art.js";

const FONTS = {
  rainier: ['"@fontsource-variable/signika"', '"Signika Variable", "Trebuchet MS", sans-serif', "15.6px"],
  "orcas-island": ['"@fontsource-variable/piazzolla"', '"Piazzolla Variable", Georgia, serif', "15.4px"],
  "bainbridge": ['"@fontsource/barlow-semi-condensed/400.css"', '"Barlow Semi Condensed", "Arial Narrow", sans-serif', "16.6px"],
};
const GOOD = { rainier: ["#2f6140", "#9ccf9d"], "orcas-island": ["#2f5f45", "#a3cf9a"], "bainbridge": ["#1f5f4a", "#9fd1ab"] };
const mix = (a, b, t) => `#${[1, 3, 5].map((n) => Math.round(Number.parseInt(a.slice(n, n + 2), 16) * (1 - t) + Number.parseInt(b.slice(n, n + 2), 16) * t).toString(16).padStart(2, "0")).join("")}`;
const HUSH = { rainier: "46%", "orcas-island": "34%", bainbridge: "42%" };
const LETTER = { rainier: "r", "orcas-island": "o", bainbridge: "b" };
/** A check from src/art.js as an image, with this theme's colors in it. */
const check = (id, c, sun, done) => {
  const line = "stroke-linecap:round;stroke-linejoin:round";
  const css = {
    rainier: `.sun{display:none}.box{fill:${done ? c.accent : c.raised};stroke:${c.accent};stroke-width:2;stroke-linejoin:round}.tick{fill:none;stroke:${done ? c.onAccent : "none"};stroke-width:2.6;${line}}`,
    "orcas-island": `.box{fill:${c.raised};stroke:${c.accent};stroke-width:1.7}.petals path{fill:${done ? c.mark : "none"};stroke:${done ? c.ink : c.accent};stroke-width:${done ? 0.8 : 1};opacity:${done ? 1 : 0.55}}`,
    bainbridge: `.box{fill:none;stroke:${c.accent};stroke-width:4.4}.bands{stroke:${sun};stroke-width:3.6;fill:none}.mid{fill:${done ? c.accent : "none"}}.tick{fill:none;stroke:${done ? c.onAccent : "none"};stroke-width:2.6;${line}}`,
  }[id];
  return `url("data:image/svg+xml,${checkFor[id].replace("<svg ", "<svg xmlns='http://www.w3.org/2000/svg' ").replace(">", `><style>${css}</style>`).replace(/"/g, "'").replace(/%/g, "%25").replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E")}")`;
};
const tokens = (id, mode) => {
  const c = THEMES[id][mode];
  const sun = THEMES[id].sun;
  const good = GOOD[id][mode === "dark" ? 1 : 0];
  const shade = mode === "dark" ? "0 0 0" : "16 32 32";
  return Object.entries({
    canvas: c.page, surface: c.raised, "surface-sunk": c.sunk, text: c.ink, "text-muted": c.soft, line: c.hair,
    accent: c.accent, "on-accent": c.onAccent, "accent-soft": c.pick, cody: c.cody, "on-cody": mode === "dark" ? c.page : c.raised, "cody-soft": mix(c.raised, sun, 0.22),
    good, "on-good": mode === "dark" ? c.page : c.raised, bad: c.warn, "on-bad": mode === "dark" ? c.page : c.raised, "on-person": "#0a0d0e", "calendar-chores": good,
    "celebrate-1": c.accent, "celebrate-2": sun, "celebrate-3": good, "celebrate-4": c.sign, "celebrate-5": c.soft,
    "shadow-pressed": `0 0 0 1px ${c.hair}`, "shadow-float": `0 6px 18px rgb(${shade} / .22)`, "shadow-fab": "none", "shadow-sheet": `0 -10px 30px rgb(${shade} / .2)`, "shadow-dialog": `0 12px 40px rgb(${shade} / .28)`, "shadow-panel": `-8px 0 24px rgb(${shade} / .16)`, scrim: `rgb(${shade} / .5)`,
    "pnw-sun": sun, "pnw-bar": c.bar, "pnw-on-bar": c.onBar, "pnw-bar-soft": c.barSoft, "pnw-sign": c.sign, "pnw-on-sign": c.onSign, "pnw-band": c.band, "pnw-on-band": c.onBand,
    "pnw-check": check(id, c, sun, false), "pnw-checked": check(id, c, sun, true), hush: mode === "dark" ? "70%" : HUSH[id], hushdeep: mode === "dark" ? "74%" : "66%",
  }).map(([k, v]) => `  --${k}: ${v};`).join("\n");
};
for (const id of Object.keys(THEMES)) {
  const [pkg, family, base] = FONTS[id];
  const css = `/* ${THEMES[id].name}. ${THEMES[id].about}. The plan is in PLAN.md.
   make.mjs writes this file. Change the palette in docs/redesign/src/themes.js and the
   rules in details/, not here. */

@import ${pkg};

[data-theme="${id}"] {
${tokens(id, "light")}
  --font-body: ${family};
  --font-display: var(--font-body);
  --type-base: ${base};
  --density: .86;
  --pnw-paper: url("art/${LETTER[id]}-paper.webp");
  --pnw-ink: url("art/${LETTER[id]}-ink.webp");
  --pnw-edge: url("art/${id === "rainier" ? "r-trees" : `${LETTER[id]}-edge`}.webp");
  --pnw-edge-size: ${id === "rainier" ? "156px 17px" : "330px 16px"};
  --pnw-sunshape: url("art/sun.webp");
}
[data-theme="${id}"][data-mode="dark"] {
${tokens(id, "dark")}
}

${readFileSync(new URL("details/shared.css", import.meta.url), "utf8").replaceAll("THEME", `[data-theme="${id}"]`)}
${readFileSync(new URL(`details/${id}.css`, import.meta.url), "utf8").replaceAll("THEME", `[data-theme="${id}"]`)}`;
  writeFileSync(new URL(`${id}.css`, import.meta.url), css);
}
console.log("Wrote", Object.keys(THEMES).join(", "));
