// Checks every theme in light and dark. Text reaches 4.5 to 1 on everything it sits on,
// Cody's color can be told from the accent, and each person's color from the page.
//
//   node measure/contrast.mjs

import { THEMES } from "../src/themes.js";
import { CALENDARS, PEOPLE } from "../src/household.js";
import { blendAll, lightAt, PHASES } from "../../themes/pnw/src/light.ts";

const rgb = (hex) => [1, 3, 5].map((n) => Number.parseInt(hex.slice(n, n + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const lum = (hex) => { const [r, g, b] = rgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const lab = (hex) => {
  const [r, g, b] = rgb(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const apart = (a, b) => Math.hypot(...lab(a).map((v, n) => v - lab(b)[n]));
const mix = (a, b, t) => `#${[1, 3, 5].map((n) => Math.round(Number.parseInt(a.slice(n, n + 2), 16) * (1 - t) + Number.parseInt(b.slice(n, n + 2), 16) * t).toString(16).padStart(2, "0")).join("")}`;

let bad = 0;
const fail = (text) => { bad++; console.log(text); };
for (const [id, theme] of Object.entries(THEMES)) {
  for (const mode of ["light", "dark"]) {
    const c = theme[mode];
    const sun = id === "haro-strait" ? c.mark : theme.inks.day[id === "rich-passage" ? "leafLit" : "disc"];
    const on = (names, grounds) => grounds.flatMap((g) => names.map((n) => [`${n} on ${g}`, c[n], c[g], 4.5]));
    const pairs = [
      ...on(["ink", "soft", "accent", "warn"], ["page", "raised", "sunk"]),
      ...on(["ink", "accent"], ["pick"]), ...on(["cody"], ["raised", "page"]),
      ...on(["onNext", "nextSoft"], ["next", "nextLit"]),
      ...on(["onBand", "bandSoft"], ["band"]), ...on(["onBar", "barSoft"], ["bar"]),
      ["onAccent on accent", c.onAccent, c.accent, 4.5], ["onSign on sign", c.onSign, c.sign, 4.5], ["next on onNext", c.next, c.onNext, 4.5],
      ["ink on a marked word", c.ink, mix(c.page, sun, 0.42), 4.5], ["ink on its button", c.ink, mix(c.raised, sun, 0.24), 4.5],
      ["Cody's mark on the sun", id === "rich-passage" ? c.onBar : c.onMark, id === "rich-passage" ? c.band : sun, 3],
      ["a check on the page", c.accent, c.page, 3], ["a check below the line", c.onNext, c.next, 3],
      ["a calendar's line", CALENDARS[0].color, c.page, 2],
    ];
    for (const [name, a, b, need] of pairs) if (contrast(a, b) < need) fail(`${id} ${mode}: ${name} is ${contrast(a, b).toFixed(2)}, needs ${need}`);
    if (apart(sun, c.accent) < 0.15) fail(`${id} ${mode}: the sun and the accent are ${apart(sun, c.accent).toFixed(2)} apart, need 0.15`);
    for (const p of PEOPLE) {
      for (const bg of [c.page, c.next, c.nextLit, c.raised]) if (apart(p.color, bg) < 0.15 && contrast(c.ring, bg) < 3) fail(`${id} ${mode}: ${p.name}'s color on ${bg} is ${apart(p.color, bg).toFixed(2)} apart`);
      if (contrast("#0a0d0e", p.color) < 4.5) fail(`${p.name}'s initial is ${contrast("#0a0d0e", p.color).toFixed(2)}`);
    }
    // The date over the sky, at every half hour of the day.
    let worst = 99;
    for (let t = 0; t < 1440; t += 30) {
      const { mix: m } = lightAt(new Date(Date.parse("2027-04-13T00:00:00-07:00") + t * 60_000));
      const sky = (n) => { const hex = blendAll(PHASES.map((p) => [theme.inks[p][n], m[p]])); return mode === "dark" ? blendAll([[hex, 0.86], [c.page, 0.14]]) : hex; };
      worst = Math.min(worst, Math.max(contrast("#1d2723", sky("sky")), contrast("#fbf0da", sky("sky"))));
    }
    // It is 24 pixels tall, so 3 to 1 is enough.
    if (worst < 3) fail(`${id} ${mode}: the date over the sky drops to ${worst.toFixed(2)}`);
    console.log(`${id} ${mode}: lowest text pair ${Math.min(...pairs.filter((p) => p[3] === 4.5).map(([, a, b]) => contrast(a, b))).toFixed(2)}, the date ${worst.toFixed(2)}`);
  }
}
console.log(bad ? `${bad} to fix` : "Everything passes");
if (bad) process.exitCode = 1;
