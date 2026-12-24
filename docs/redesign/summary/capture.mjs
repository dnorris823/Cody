// Takes today's Summary as the real app draws it, for the preview of the three themes.
// The page and its styles.css come from the running app. The theme files
// come from docs/themes/pnw. Writes summary.json, which build.mjs puts in the mock.
//
//   node summary/capture.mjs <port from measure/serve.mjs> <path to playwright-core>

import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const [port, playwright] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(playwright).href);
const b = await chromium.launch({ channel: "chrome" });
const out = { themes: {} };
for (const [name, width, height] of [["phone", 390, 844], ["wide", 1180, 800]]) {
  const ctx = await b.newContext({ viewport: { width, height }, timezoneId: "America/Los_Angeles", reducedMotion: "reduce", hasTouch: name === "phone", isMobile: name === "phone" });
  await ctx.addInitScript(() => localStorage.setItem("cody.gettingStarted.hidden.1", "1"));
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date("2027-04-13T17:40:00-07:00") });
  await p.goto(`http://127.0.0.1:${port}/`);
  await p.waitForTimeout(1200);
  out[name] = await p.evaluate(() => {
    // Only the app's own rules. The other themes' rules and their fonts stay out.
    const keep = (rules) => [...rules].map((r) => {
      if (r instanceof CSSFontFaceRule || /data-theme=/.test(r.selectorText ?? "")) return "";
      if (r.cssRules && r.conditionText !== undefined) return `@${r instanceof CSSMediaRule ? "media" : "supports"} ${r.conditionText}{${keep(r.cssRules)}}`;
      return r.cssText;
    }).join("");
    const css = [...document.styleSheets].map((s) => keep(s.cssRules)).join("");
    for (const x of document.querySelectorAll("script, link, style, meta")) x.remove();
    for (const a of document.querySelectorAll("a[href]")) a.removeAttribute("href");
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${css}</style><style>/*THEME*/</style></head><body>${document.body.innerHTML.replace(/(<div class="shell[^>]*>)/, "$1<!--SCENE-->").replace(/<img[^>]*icon\.svg[^>]*>/, "<!--BADGE-->")}</body></html>`;
  });
  await ctx.close();
}
await b.close();
for (const id of ["wonderland", "haro-strait", "rich-passage"]) out.themes[id] = readFileSync(new URL(`../../themes/pnw/${id}.css`, import.meta.url), "utf8").replace(/@import .*;\n/, "");
writeFileSync(new URL("summary.json", import.meta.url), JSON.stringify(out));
console.log(Object.entries(out).map(([k, v]) => `${k} ${Math.round(JSON.stringify(v).length / 1024)} KB`).join(", "), /class="shell/.test(out.phone));
