// Checks text against what is really behind it: the printed paper, the fibers, the uneven
// ink and the picture under the date, not the flat color in themes.js. It draws the steps
// of the mock twice, today's Summary too, with the words and without them, and reads the pixels.
//
// For each piece of text it takes the ground around the letters and leaves out the 5% that
// is hardest to read on, which are single fibers thinner than a letter. What is left has to
// reach 4.5 to 1, or 3 to 1 for text of 24 pixels, or 18.7 bold.
//
//   node measure/paper.mjs <path to playwright-core> [theme]

import { pathToFileURL } from "node:url";

const [playwright, only] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(playwright).href);
const b = await chromium.launch({ channel: "chrome" });
const page = new URL("../mocks.html", import.meta.url).href;
// Step and time of day. A third number moves everything in the scene to that part of its way,
// because clouds, boats and birds pass near the date.
const STEPS = [[1, 1060], [1, 390], [1, 780], [1, 1185], [1, 1225], [1, 1380], [1, 780, 0], [1, 780, 0.99], [1, 1185, 0], [1, 1185, 0.99], [1, 1380, 0], [1, 1380, 0.99], [2, 1060], [3, 1060], [4, 1060], [5, 1060], [7, 1200], [8, 1060], [9, 1060], [10, 1060], [11, 1060], [13, 1060], [14, 420], [15, 1060], [15, 1380]];
const jobs = [];
for (const theme of only ? [only] : ["rainier", "orcas-island", "bainbridge"]) for (const mode of ["light", "dark"]) for (const wide of [false, true]) jobs.push({ theme, mode, wide });
let bad = 0;
await Promise.all(jobs.map(async ({ theme, mode, wide }) => {
  const p = await b.newPage({ viewport: wide ? { width: 1280, height: 800 } : { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const worst = { small: [99], large: [99] };
  for (const [step, clock, moved] of STEPS) {
    if (wide && ![1, 5, 11, 15].includes(step)) continue;
    await p.goto("about:blank");
    await p.emulateMedia({ reducedMotion: moved === undefined ? "reduce" : "no-preference" });
    await p.goto(`${page}#bare&theme=${theme}&mode=${mode}&step=${step}&clock=${clock}`);
    await p.waitForTimeout(step === 15 ? 700 : 200);
    await p.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished)));
    if (moved !== undefined) await p.evaluate((part) => { for (const a of document.getAnimations()) { const t = a.effect.getTiming(); if (t.iterations !== Infinity) continue; a.pause(); a.currentTime = -t.delay + t.duration * part; } }, moved);
    const texts = await p.evaluate(() => {
      // The last step shows today's app in a frame.
      const frame = document.querySelector("#cody iframe");
      const doc = frame ? frame.contentDocument : document;
      const view = [innerWidth, innerHeight];
      if (frame) { const k = frame.getBoundingClientRect(); if (Math.abs(k.top) + Math.abs(k.left) > 1) throw new Error("the frame moved"); }
      const out = [];
      // What lies over the page: the bar with its trees, and the line where it is stuck.
      const lids = [...doc.querySelectorAll(frame ? ".bottombar, .chat-fab" : "#cody .bar, #cody .treeline, #cody .line")].map((e) => { const k = e.getBoundingClientRect(); return [e, { top: k.top - (frame ? 16 : 0), bottom: k.bottom, left: k.left, right: k.right }]; });
      const walk = doc.createTreeWalker(frame ? doc.body : doc.querySelector("#cody"), NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const n = walk.currentNode;
        const el = n.parentElement;
        if (!n.data.trim() || el.closest("svg, script, style, .under, .add-under, option, select, .face")) continue;
        const s = getComputedStyle(el);
        const r = doc.createRange();
        r.selectNodeContents(n);
        for (const q of r.getClientRects()) {
          if (q.width < 4 || q.top < 0 || q.bottom > view[1] || q.left < 0 || q.right > view[0]) continue;
          if (lids.some(([e, k]) => !e.contains(el) && k.top < q.bottom && k.bottom > q.top && k.left < q.right && k.right > q.left && !el.closest(".sheet, .toast"))) continue;
          const over = doc.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
          if (!over || !(el.contains(over) || over.contains(el))) continue;
          let see = 1;
          for (let e = el; e; e = e.parentElement) see *= Number(getComputedStyle(e).opacity);
          const px = Number.parseFloat(s.fontSize);
          out.push({ text: n.data.trim().slice(0, 40), box: [q.left, q.top, q.width, q.height], color: s.color, see, big: px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700), off: Boolean(el.closest(".held, .off, [disabled], .away")) });
        }
      }
      return out;
    });
    await p.addStyleTag({ content: "#cody, #cody *, #cody *::placeholder { color: transparent !important; text-decoration-color: transparent !important; } .row .t { background: none !important; } .ev b { box-shadow: none !important; } #cody .ic { visibility: hidden !important; }" });
    await p.evaluate(() => { const d = document.querySelector("#cody iframe")?.contentDocument; if (d) { const s = d.createElement("style"); s.textContent = "body, body * { color: transparent !important; } body svg { visibility: hidden !important; }"; d.head.append(s); } });
    await p.waitForTimeout(60);
    const shot = (await p.screenshot()).toString("base64");
    const found = await p.evaluate(async ({ shot, texts }) => {
      const im = new Image();
      im.src = `data:image/png;base64,${shot}`;
      await im.decode();
      const c = document.createElement("canvas");
      [c.width, c.height] = [im.naturalWidth, im.naturalHeight];
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(im, 0, 0);
      const lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
      const lum = (r, gg, bb) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(bb);
      const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      return texts.map((t) => {
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = t.color;
        probe.fillRect(0, 0, 1, 1);
        const [r, gg, bb, a] = probe.getImageData(0, 0, 1, 1).data;
        const [x, y, w, h] = t.box.map((v) => Math.round(v * 2));
        const d = g.getImageData(x, y, Math.max(1, w), Math.max(1, h)).data;
        const all = [];
        const o = (a / 255) * t.see;
        for (let i = 0; i < d.length; i += 4) {
          const under = lum(d[i], d[i + 1], d[i + 2]);
          const ink = lum(r * o + d[i] * (1 - o), gg * o + d[i + 1] * (1 - o), bb * o + d[i + 2] * (1 - o));
          all.push((Math.max(ink, under) + 0.05) / (Math.min(ink, under) + 0.05));
        }
        all.sort((p, q) => p - q);
        return { text: t.text, big: t.big, off: t.off, ratio: all[Math.floor(all.length * 0.05)] };
      });
    }, { shot, texts });
    for (const f of found) {
      if (f.off) continue;
      const kind = f.big ? "large" : "small";
      if (f.ratio < worst[kind][0]) worst[kind] = [f.ratio, f.text, step, clock];
      if (f.ratio < (f.big ? 3 : 4.5)) { bad++; console.log(`  ${theme} ${mode}${wide ? " wide" : ""} step ${step} at ${clock}: "${f.text}" ${f.ratio.toFixed(2)}`); }
    }
  }
  const say = ([r, t, s]) => `${r.toFixed(2)} ("${t}", step ${s})`;
  console.log(`${theme} ${mode}${wide ? " wide" : ""}: lowest text ${say(worst.small)}, lowest large text ${say(worst.large)}`);
  await p.close();
}));
await b.close();
console.log(bad ? `${bad} to fix` : "Everything passes on the printed paper");
if (bad) process.exitCode = 1;
