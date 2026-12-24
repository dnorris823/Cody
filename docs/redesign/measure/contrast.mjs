// Checks every look in light and dark. Text reaches 4.5 to 1 on everything it
// sits on, and each person's color can be told from the page and from the other.
//
//   node contrast.mjs

import { LOOKS } from "../src/looks.js";
import { PEOPLE } from "../src/household.js";

const rgb = (hex) => [1, 3, 5].map((n) => Number.parseInt(hex.slice(n, n + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const lum = (hex) => { const [r, g, b] = rgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const lab = (hex) => {
  const [r, g, b] = rgb(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const apart = (a, b) => Math.hypot(...lab(a).map((v, n) => v - lab(b)[n]));

let bad = 0;
const rows = [];
for (const [id, look] of Object.entries(LOOKS)) {
  for (const mode of ["light", "dark"]) {
    const c = look[mode];
    const pages = { canvas: c.canvas, surface: c.surface, sunk: c.sunk, accentSoft: c.accentSoft };
    const pairs = [
      ...Object.entries(pages).flatMap(([n, bg]) => [["text", c.text], ["muted", c.muted], ["accent", c.accent]].map(([t, fg]) => [`${t} on ${n}`, fg, bg, 4.5])),
      ...["canvas", "surface"].flatMap((n) => [["cody", c.cody], ["good", c.good], ["bad", c.bad]].map(([t, fg]) => [`${t} on ${n}`, fg, c[n], 4.5])),
      ...c.bands.flatMap((bg, n) => [["onBand", c.onBand], ["mutedBand", c.mutedBand], ["badBand", c.badBand]].map(([t, fg]) => [`${t} on band ${n + 1}`, fg, bg, 4.5])),
      ["onAccent on accent", c.onAccent, c.accent, 4.5], ["onCody on codyFill", c.onCody, c.codyFill, 4.5], ["onBar on bar", c.onBar, c.bar, 4.5], ["onBarOn on bar", c.onBarOn, c.bar, 4.5], ["onSign on sign", c.onSign, c.sign, 4.5],
      ["check box on canvas", c.muted, c.canvas, 3],
    ];
    const low = pairs.filter(([, a, b, need]) => contrast(a, b) < need);
    for (const [name, a, b, need] of low) { bad++; console.log(`${id} ${mode}: ${name} is ${contrast(a, b).toFixed(2)}, needs ${need}`); }
    const cody = apart(c.codyFill, c.accent);
    if (cody < 0.15) { bad++; console.log(`${id} ${mode}: Cody and the accent are ${cody.toFixed(2)} apart, need 0.15`); }
    // A face is a filled circle with an initial and a pale ring. Its color has to
    // differ from the page as much as Cody's has to differ from the accent.
    for (const p of PEOPLE) for (const bg of [c.canvas, c.surface, ...c.bands]) {
      if (apart(p.color, bg) < 0.15) { bad++; console.log(`${id} ${mode}: ${p.name}'s color on ${bg} is ${apart(p.color, bg).toFixed(2)} apart`); }
    }
    rows.push([id, mode, Math.min(...pairs.filter((p) => p[3] === 4.5).map(([, a, b]) => contrast(a, b))).toFixed(2), cody.toFixed(2)]);
  }
}
console.log(rows.map(([l, m, low, cody]) => `${l} ${m}: lowest text pair ${low}, Cody and accent ${cody} apart`).join("\n"));
console.log(`Alex and Sam are ${apart(PEOPLE[0].color, PEOPLE[1].color).toFixed(2)} apart.`);
if (bad) process.exitCode = 1;
