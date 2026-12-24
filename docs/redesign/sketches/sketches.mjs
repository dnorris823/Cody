// Four grey sketches of the first page, on the same household, to test before drawing
// anything nice. Writes sketches.html, and measures each one if it gets a path to
// playwright-core:
//
//   node sketches/sketches.mjs [path to playwright-core]

import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import * as M from "../src/model.js";

const house = (busy) => {
  const h = M.newHouse();
  if (busy) h.times[1][2] = 200; // An evening with everything on it.
  return h;
};
const esc = (s) => s.replace(/&/g, "&amp;");
const row = (h, i, big) => {
  const [n, why] = M.reasonFor(h, i);
  return `<div class="row ${big ? "big" : ""}" data-item><i class="box"></i><span><b>${esc(i.title)}</b>${n && n < 3 ? `<small>${esc(why)}</small>` : ""}</span><em>${i.min} min</em></div>`;
};
const events = (day) => M.eventsOn(day).filter((e) => day || e.to > "17:40");
const ev = (e) => `<span class="ev" data-item><b>${M.timeOf(e)}</b> ${esc(e.title)}</span>`;
const names = (h, items) => items.map((i) => `<span data-word>${esc(i.title)}</span>`).join(", ");
const personLines = (h, day) => [1, 2, null].map((w) => {
  const own = M.onDay(h, day).filter((i) => M.whoOf(h, i) === w);
  return own.length ? `<div class="who"><i class="dot">${w === 1 ? "A" : w === 2 ? "S" : "?"}</i><span>${names(h, own)}</span></div>` : "";
}).join("");
const strip = (h) => `<div class="strip">${M.weekOf(h, 1).map((m, d) => `<span><i style="height:${m / 5}px"></i><b>${M.shortDay(d)} ${M.dayNumber(d)}</b><small>${m} min</small></span>`).join("")}</div>`;
const dayFull = (h, d) => `<div class="day" data-day="${d}"><div class="d"><b>${M.shortDay(d)}</b><br>${M.dayNumber(d)}</div><div><div class="evs col">${events(d).map(ev).join("")}</div>${personLines(h, d)}</div></div>`;
const dayEvents = (h, d) => `<div class="day slim" data-day="${d}"><div class="d"><b>${M.shortDay(d)}</b></div><div class="evs">${events(d).map(ev).join("")}</div></div>`;
const ask = `<div class="ask" data-item><span>Sam asks: scoop the litter?</span><u>Take it</u><u>No</u></div>`;
const sam = (h) => `<div class="who line" data-sam><i class="dot">S</i><span>${names(h, M.picked(h, 2))}</span></div>`;
const rest = `<div class="rest">The rest can wait <u>Show</u></div>`;
const tonight = (h) => `<div class="evs col top">${events(0).map(ev).join("")}</div><h3>Yours tonight <u>30 min</u></h3>${M.picked(h, 1).map((i) => row(h, i)).join("")}${rest}`;
const plans = `<div class="row" data-item data-trip><b>Juno turns 1</b><em>in 11 days</em></div><div class="row" data-item data-trip><b>Beach trip</b><em>in 24 days</em></div>`;
const days = [1, 2, 3, 4, 5, 6];
const scene = (t = "Tuesday, April 13") => `<div class="scene">${t}</div>`;

const SKETCHES = {
  "Strip on top": (h) => `${scene()}${strip(h)}${tonight(h)}${ask}${sam(h)}${days.map((d) => dayFull(h, d)).join("")}${plans}`,
  "Now over next": (h) => `${scene()}${tonight(h)}${ask}${sam(h)}${strip(h)}${days.map((d) => dayEvents(h, d)).join("")}${plans}`,
  "Two pages": (h) => `${scene()}<div class="tabs"><b>Now</b> Next</div>${tonight(h)}${ask}<h3>Sam tonight</h3>${M.picked(h, 2).map((i) => row(h, i)).join("")}${plans}`,
  "One at a time": (h) => `${scene()}<div class="card"><small>Start with</small>${row(h, M.picked(h, 1)[0], true)}<u>Done</u> <u>Not tonight</u></div><div class="who line"><span>Then ${names(h, M.picked(h, 1).slice(1))}</span></div>${ask}${sam(h)}<h3>Coming up</h3>${[2, 3, 6].map((d) => dayEvents(h, d)).join("")}${plans}`,
};
const css = `*{box-sizing:border-box;margin:0}body{font:15.6px/1.35 "Trebuchet MS",sans-serif;background:#999;display:flex;gap:20px;padding:20px;flex-wrap:wrap}
.phone{width:390px;height:844px;background:#f4f4f4;position:relative;overflow:hidden}.scroll{height:780px;overflow:auto}.bar{height:64px;background:#ddd;display:flex;align-items:center;justify-content:space-around}
.scene{height:92px;background:#d5d5d5;padding:14px 16px;font-size:21px;font-weight:700}h3{padding:8px 16px 0;height:42px;display:flex;justify-content:space-between;font-size:16px;align-items:center}u{color:#333;padding:0 8px;font-weight:700}
.row{min-height:46px;display:flex;align-items:center;gap:10px;padding:4px 16px;border-top:1px solid #e2e2e2}.row span{flex:1}.row small{display:block;color:#666;font-size:12.8px}.row em{font-style:normal;color:#666;font-size:13.5px;margin-left:auto}.box{width:24px;height:24px;border:2px solid #777;border-radius:6px}.big b{font-size:24px}
.evs{display:flex;flex-wrap:wrap;gap:0 12px}.evs.col{display:block}.evs.col .ev{display:block;line-height:24px}.evs.top{padding:8px 16px 0}.ev{white-space:nowrap}.day{display:grid;grid-template-columns:44px 1fr;padding:8px 16px;border-top:1px solid #ddd;background:#ececec}.day.slim{padding:9px 16px}.who{display:flex;gap:7px;font-size:14px;line-height:20px;padding:1px 0}.who.line{padding:10px 16px;border-top:1px solid #ddd}.dot{flex:none;width:20px;height:20px;border-radius:50%;background:#bbb;text-align:center;font:700 12px/20px sans-serif}
.strip{display:flex;height:66px;background:#cfcfcf;align-items:flex-end;position:sticky;top:0;bottom:0;z-index:1}.strip span{flex:1;text-align:center;font-size:12.6px;line-height:16px;padding-bottom:5px}.strip i{display:block;background:#aaa;max-height:22px}.strip small{display:block;font-size:11.5px}
.rest{height:44px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;color:#555;border-top:1px solid #ddd}.ask{height:52px;display:flex;align-items:center;gap:6px;background:#e4e4e4;padding:0 16px}.ask span{flex:1}.tabs{height:46px;padding:12px 16px;border-bottom:1px solid #ccc}.card{margin:12px 16px;background:#fff;padding:14px;height:150px}h2{font-size:16px;margin-bottom:6px}`;
const page = (busy) => Object.entries(SKETCHES).map(([n, f]) => `<div><h2>${n}</h2><div class="phone" data-n="${n}"><div class="scroll">${f(house(busy))}</div><div class="bar">Today List Add House Cody</div></div></div>`).join("");
const doc = (busy) => `<!DOCTYPE html><meta charset="utf-8"><title>Four sketches</title><style>${css}</style>${page(busy)}`;
writeFileSync(new URL("sketches.html", import.meta.url), doc(false));

if (process.argv[2]) {
  const { chromium } = await import(pathToFileURL(process.argv[2]).href);
  const b = await chromium.launch({ channel: "chrome" });
  for (const busy of [false, true]) {
    const p = await b.newPage({ viewport: { width: 1700, height: 940 } });
    await p.setContent(doc(busy));
    console.log(busy ? "A busy evening" : "This evening");
    console.table(await p.evaluate(() => [...document.querySelectorAll(".phone")].map((ph) => {
      const s = ph.querySelector(".scroll"), top = s.getBoundingClientRect().top, seen = (e) => { const r = e.getBoundingClientRect(); return r.bottom <= top + 780 && r.height; };
      return { sketch: ph.dataset.n, rows: [...s.querySelectorAll("[data-item]")].filter(seen).length, "names in text": [...s.querySelectorAll("[data-word]")].filter(seen).length, "days ahead seen whole": [...s.querySelectorAll("[data-day]")].filter(seen).length, "screens long": +(s.scrollHeight / 780).toFixed(2) };
    })));
    if (!busy) await p.screenshot({ path: new URL("sketches.png", import.meta.url).pathname.slice(1), fullPage: true });
  }
  await b.close();
}
