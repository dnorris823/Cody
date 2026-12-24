// Writes the three theme files in the shape app/DESIGN.md asks for: every token in the
// contract from the palettes in docs/redesign/src/themes.js, then the rules in details/.
//
//   node make.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { THEMES } from "../../redesign/src/themes.js";

const FONTS = {
  wonderland: ['"@fontsource-variable/signika"', '"Signika Variable", "Trebuchet MS", sans-serif', "15.6px"],
  "haro-strait": ['"@fontsource-variable/piazzolla"', '"Piazzolla Variable", Georgia, serif', "15.4px"],
  "rich-passage": ['"@fontsource/barlow-semi-condensed/400.css"', '"Barlow Semi Condensed", "Arial Narrow", sans-serif', "16.6px"],
};
const GOOD = { wonderland: ["#2f6140", "#9ccf9d"], "haro-strait": ["#2f5f45", "#a3cf9a"], "rich-passage": ["#1f5f4a", "#9fd1ab"] };
const mix = (a, b, t) => `#${[1, 3, 5].map((n) => Math.round(Number.parseInt(a.slice(n, n + 2), 16) * (1 - t) + Number.parseInt(b.slice(n, n + 2), 16) * t).toString(16).padStart(2, "0")).join("")}`;
const tokens = (id, mode) => {
  const c = THEMES[id][mode];
  const sun = id === "haro-strait" ? c.mark : THEMES[id].inks.day[id === "rich-passage" ? "leafLit" : "disc"];
  const good = GOOD[id][mode === "dark" ? 1 : 0];
  const shade = mode === "dark" ? "0 0 0" : "16 32 32";
  return Object.entries({
    canvas: c.page, surface: c.raised, "surface-sunk": c.sunk, text: c.ink, "text-muted": c.soft, line: c.hair,
    accent: c.accent, "on-accent": c.onAccent, "accent-soft": c.pick, cody: c.cody, "on-cody": mode === "dark" ? c.page : c.raised, "cody-soft": mix(c.raised, sun, 0.22),
    good, "on-good": mode === "dark" ? c.page : c.raised, bad: c.warn, "on-bad": mode === "dark" ? c.page : c.raised, "on-person": "#0a0d0e", "calendar-chores": good,
    "celebrate-1": c.accent, "celebrate-2": sun, "celebrate-3": good, "celebrate-4": c.sign, "celebrate-5": c.soft,
    "shadow-pressed": `0 0 0 1px ${c.hair}`, "shadow-float": `0 6px 18px rgb(${shade} / .22)`, "shadow-fab": "none", "shadow-sheet": `0 -10px 30px rgb(${shade} / .2)`, "shadow-dialog": `0 12px 40px rgb(${shade} / .28)`, "shadow-panel": `-8px 0 24px rgb(${shade} / .16)`, scrim: `rgb(${shade} / .5)`,
    "pnw-sun": sun, "pnw-bar": c.bar, "pnw-on-bar": c.onBar, "pnw-bar-soft": c.barSoft, "pnw-sign": c.sign, "pnw-on-sign": c.onSign, "pnw-band": c.band, "pnw-on-band": c.onBand,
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
}
[data-theme="${id}"][data-mode="dark"] {
${tokens(id, "dark")}
}

${readFileSync(new URL("details/shared.css", import.meta.url), "utf8").replaceAll("THEME", `[data-theme="${id}"]`)}
${readFileSync(new URL(`details/${id}.css`, import.meta.url), "utf8").replaceAll("THEME", `[data-theme="${id}"]`)}`;
  writeFileSync(new URL(`${id}.css`, import.meta.url), css);
}
console.log("Wrote", Object.keys(THEMES).join(", "));
