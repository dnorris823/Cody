// Counts what a person sees and taps, in today's app and in the three mocks,
// with the same household on a 390 by 844 phone. It writes results.json, which
// build.mjs puts on the Compare page.
//
//   node measure.mjs <port of serve.mjs> <path to playwright-core, or nothing>
//
// It uses the Chrome on this computer.

import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { CHORES, EVENTS, NOW, PLANS, TASKS } from "../src/household.js";

const port = process.argv[2];
const { chromium } = await import(process.argv[3] ? pathToFileURL(process.argv[3]).href : "playwright-core");
const mocks = new URL("../mocks.html", import.meta.url).href;

const CHORE_NAMES = [...CHORES, ...TASKS, ...PLANS.flatMap((p) => p.tasks.filter((t) => !t.done))].map((c) => c.title);
// "Beach trip" is also the name of a plan, so it would count twice.
const EVENT_NAMES = [...new Set(EVENTS.map((e) => e.title))].filter((t) => t !== "Beach trip");
// What a full answer to each question names.
const ANSWERS = {
  now: ["Run the dishwasher", "Take out the trash", "Fix the cabinet door", "Book the train", "Mop the kitchen floor", "Run the washer", "Wipe the counters"],
  thursday: ["Dentist", "Parent and teacher chat", "Return the library books", "Restock the diapers", "Wash the crib sheets"],
  late: ["Fix the cabinet door", "Dust the shelves", "Book the train", "Mop the kitchen floor"],
  them: ["Wash the bottles", "Dust the shelves", "Pick up the toys", "Scoop the litter", "Trim Juno's nails"],
  trip: ["Book the train", "Find someone to feed the cat", "Reserve a travel crib", "Check the car seat rules on the train", "Buy swim diapers", "Wash the beach towels", "Pack for Juno", "Pack snacks for the train", "Take out the trash and lock up", "Unpack and start the laundry"],
};

/** The names on the screen now, whole and not covered. Runs in the page. */
function seen(names) {
  const box = document.querySelector(".dev")?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight, left: 0, right: innerWidth };
  const top = document.querySelector(".dev") ?? document.body;
  const found = new Set();
  const walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode;
    for (const name of names) {
      const at = node.data.indexOf(name);
      if (at < 0 || found.has(name)) continue;
      const next = node.data[at + name.length];
      if (next && /[a-z ]/.test(next) && names.some((n) => n !== name && node.data.startsWith(n, at) && n.length > name.length)) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + name.length);
      const ok = [...range.getClientRects()].every((r) => {
        if (r.width === 0 || r.top < box.top || r.bottom > box.bottom || r.left < box.left - 1 || r.right > box.right + 1) return false;
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return hit && (hit.contains(node.parentElement) || node.parentElement.contains(hit) || hit.closest("[data-do],a,li") === node.parentElement.closest("[data-do],a,li"));
      });
      if (ok) found.add(name);
    }
  }
  return [...found];
}
/** Scrolls a screen's worth at a time until every name has been on the screen. */
async function scrollFor(p, names) {
  const got = new Set();
  let scrolled = 0;
  let last = 0;
  for (let step = 0; step < 120; step++) {
    const before = got.size;
    for (const n of await p.evaluate(seen, names)) got.add(n);
    if (got.size > before) last = scrolled;
    if (names.every((n) => got.has(n))) break;
    const moved = await p.evaluate(() => {
      const el = document.querySelector(".dev .sheet-body, .dev .scroll") ?? document.scrollingElement;
      const was = el.scrollTop;
      el.scrollTop += 80;
      return el.scrollTop - was;
    });
    if (!moved) break;
    scrolled += moved;
    await p.waitForTimeout(15);
  }
  const room = await p.evaluate(() => (document.querySelector(".dev .scroll")?.clientHeight ?? innerHeight - (document.querySelector(".bottombar")?.offsetHeight ?? 0)));
  return { screens: Math.round((last / room) * 10) / 10, missing: names.filter((n) => !got.has(n)) };
}

const b = await chromium.launch({ channel: "chrome" });
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: "America/Los_Angeles", reducedMotion: "reduce" };

async function today() {
  const ctx = await b.newContext(phone);
  await ctx.addInitScript(() => localStorage.setItem("cody.gettingStarted.hidden.1", "1"));
  const open = async (path = "/") => {
    const p = await ctx.newPage();
    await p.clock.install({ time: new Date(NOW) });
    await p.goto(`http://127.0.0.1:${port}${path}`);
    await p.waitForLoadState("networkidle");
    return p;
  };
  const tap = async (p, sel) => { await p.click(sel); await p.waitForTimeout(250); };
  const first = async (path) => { const p = await open(path); const r = { chores: (await p.evaluate(seen, CHORE_NAMES)).length, events: (await p.evaluate(seen, EVENT_NAMES)).length }; await p.close(); return r; };
  const ask = async (names, ...taps) => { const p = await open(); for (const t of taps) await tap(p, t); const r = { taps: taps.length, ...(await scrollFor(p, names)) }; await p.close(); return r; };
  const nav = (t) => `.bottombar a:has-text("${t}")`;
  const wide = await b.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: "America/Los_Angeles", reducedMotion: "reduce" });
  await wide.addInitScript(() => localStorage.setItem("cody.gettingStarted.hidden.1", "1"));
  const w = await wide.newPage();
  await w.clock.install({ time: new Date(NOW) });
  await w.goto(`http://127.0.0.1:${port}/`);
  await w.waitForLoadState("networkidle");
  const desk = { chores: (await w.evaluate(seen, CHORE_NAMES)).length, events: (await w.evaluate(seen, EVENT_NAMES)).length };
  await wide.close();
  const [home, list, now, thursday, late, them, trip] = await Promise.all([
    first("/"), first("/chores"),
    ask(ANSWERS.now), ask(ANSWERS.thursday, nav("Calendar")), ask(ANSWERS.late, nav("Chores")), ask(ANSWERS.them, nav("Family")),
    ask(ANSWERS.trip, nav("Chores"), 'role=tab[name="Plans"]', 'a:has-text("Beach trip")'),
  ]);
  await ctx.close();
  return { home, desk, list, now, thursday, late, them, trip };
}

async function mock(hash, listTaps, paths, size = "m") {
  const open = async () => {
    const p = await b.newPage({ ...phone, viewport: { width: 390, height: 844 + 60 } });
    await p.goto(`${mocks}#${hash}`);
    // The page's own bar isn't part of the mock, so the mock gets the full 844.
    await p.evaluate(() => { document.getElementById("chooser").style.display = "none"; document.querySelector(".dev").style.height = "844px"; });
    if (size !== "m") await p.evaluate((s) => document.querySelector(`[data-switch="size:${s}"]`).click(), size);
    await p.waitForTimeout(100);
    return p;
  };
  const first = async (taps) => { const p = await open(); for (const t of taps) await p.click(`.dev [data-do="${t}"]`); const r = { chores: (await p.evaluate(seen, CHORE_NAMES)).length, events: (await p.evaluate(seen, EVENT_NAMES)).length }; await p.close(); return r; };
  const ask = async (names, taps) => { const p = await open(); for (const t of taps) await p.click(`.dev [data-do="${t}"]`); await p.waitForTimeout(50); const r = { taps: taps.length, ...(await scrollFor(p, names)) }; await p.close(); return r; };
  const out = { home: await first([]), list: await first(listTaps) };
  for (const [q, taps] of Object.entries(paths)) out[q] = await ask(ANSWERS[q], taps);
  return out;
}
async function desk(hash) {
  const p = await b.newPage({ viewport: { width: 1280, height: 860 }, reducedMotion: "reduce" });
  await p.goto(`${mocks}#${hash}`);
  await p.evaluate(() => { document.querySelector('[data-switch="wide:1"]').click(); document.getElementById("chooser").style.display = "none"; });
  await p.waitForTimeout(100);
  const r = { chores: (await p.evaluate(seen, CHORE_NAMES)).length, events: (await p.evaluate(seen, EVENT_NAMES)).length };
  await p.close();
  return r;
}
const byDay = { now: [], thursday: [], late: ["page:list", "view:late"], them: [], trip: ["page:list", "view:plan2"] };
const byView = { now: [], thursday: ["cview:week"], late: ["cview:late"], them: ["cview:them"], trip: ["cview:plan2"] };
const [app, a, bb, c, aSmall, aLarge, bSmall, bLarge, cSmall, cLarge, aDesk, bDesk, cDesk] = await Promise.all([
  today(),
  mock("days", ["page:list"], byDay), mock("side-by-side", ["page:list"], byDay), mock("one-list", ["cview:all"], byView),
  mock("days", ["page:list"], {}, "s"), mock("days", ["page:list"], {}, "l"),
  mock("side-by-side", ["page:list"], {}, "s"), mock("side-by-side", ["page:list"], {}, "l"),
  mock("one-list", ["cview:all"], {}, "s"), mock("one-list", ["cview:all"], {}, "l"),
  desk("days"), desk("side-by-side"), desk("one-list"),
]);
Object.assign(a, { desk: aDesk });
Object.assign(bb, { desk: bDesk });
Object.assign(c, { desk: cDesk });
await b.close();
const results = { today: app, a, b: bb, c, sizes: { a: [aSmall, a, aLarge], b: [bSmall, bb, bLarge], c: [cSmall, c, cLarge] } };
writeFileSync(new URL("results.json", import.meta.url), `${JSON.stringify(results, null, 1)}\n`);
for (const [k, r] of Object.entries({ today: app, a, b: bb, c })) {
  console.log(k, "home", r.home, "computer", r.desk, "list", r.list);
  for (const q of Object.keys(ANSWERS)) console.log("   ", q, JSON.stringify(r[q]));
}
console.log("sizes", JSON.stringify(Object.fromEntries(Object.entries(results.sizes).map(([k, v]) => [k, v.map((x) => `${x.home.chores}+${x.home.events}, list ${x.list.chores}`)]))));
