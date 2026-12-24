// Counts what a person sees and taps in today's app, in the first Days and in the new
// mock, with the same household. The phone is 390 by 844 and the computer 1280 by 800.
// It writes results.json.
//
//   node measure/measure.mjs <port of serve.mjs> <path to playwright-core> [built]
//
// "built" measures the new layout in the real app, once it is there, and leaves the other
// three as they were. They need the app from before the switch.
//
// A name counts as a row when it has a line or a spot of its own, and as text when it
// shares a sentence with other names. It uses the Chrome on this computer.

import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { CHORES, EVENTS, NOW, PLANS, TASKS } from "../src/household.js";

const port = process.argv[2];
const { chromium } = await import(pathToFileURL(process.argv[3]).href);
const mock = new URL("../mocks.html", import.meta.url).href;
const older = new URL("../older/mocks.html", import.meta.url).href;

const CHORE_NAMES = [...CHORES, ...TASKS, ...PLANS.flatMap((p) => p.tasks.filter((t) => !t.done))].map((c) => c.title);
// "Beach trip" is also the name of a plan, so it would count twice.
const EVENT_NAMES = [...new Set(EVENTS.map((e) => e.title))].filter((t) => t !== "Beach trip");
// What a full answer to each question names.
const ANSWERS = {
  now: ["Run the dishwasher", "Take out the trash", "Book the train", "Run the washer"],
  events: ["Dentist", "Parent and teacher chat"],
  thursday: ["Dentist", "Parent and teacher chat", "Return the library books", "Restock the diapers", "Wash the crib sheets"],
  waiting: ["Book the train", "Mop the kitchen floor"],
  them: ["Wash the bottles", "Pick up the toys", "Scoop the litter"],
  trip: ["Book the train", "Find someone to feed the cat", "Reserve a travel crib", "Check the car seat rules on the train", "Buy swim diapers", "Wash the beach towels", "Pack for Juno", "Pack snacks for the train", "Take out the trash and lock up", "Unpack and start the laundry"],
};

/** The names on the screen now, whole and not covered: [name, "row" or "text"]. Runs in the page. */
function seen(names) {
  const top = document.querySelector(".dev") ?? document.body;
  const box = document.querySelector(".dev")?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight, left: 0, right: innerWidth };
  const found = new Map();
  const walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode;
    if (node.parentElement.closest(".nt")) continue; // A reason such as "Fold and put away" waits on it.
    for (const name of names) {
      const at = node.data.indexOf(name);
      if (at < 0 || found.get(name) === "row") continue;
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
      if (!ok) continue;
      let block = node.parentElement;
      while (getComputedStyle(block).display.startsWith("inline")) block = block.parentElement;
      const together = names.filter((n) => n !== name && !name.includes(n) && block.textContent.includes(n)).length;
      found.set(name, together ? "text" : "row");
    }
  }
  return [...found];
}
const ALL = [...CHORE_NAMES, ...EVENT_NAMES];
const count = async (p) => {
  const got = await p.evaluate(seen, ALL);
  const of = (names, how) => got.filter(([n, h]) => names.includes(n) && h === how).length;
  const on = new Set(got.map(([n]) => n));
  const days = [1, 2, 3, 4, 5, 6].filter((d) => EVENTS.filter((e) => e.day === d).every((e) => on.has(e.title))).length;
  return { days, choreRows: of(CHORE_NAMES, "row"), choreText: of(CHORE_NAMES, "text"), eventRows: of(EVENT_NAMES, "row"), eventText: of(EVENT_NAMES, "text") };
};
const pane = () => document.querySelector(".dev .sheet .body, .dev .sheet-body, .dev .scroll") ?? document.scrollingElement;
/** How far down the whole answer is, and how long the page is, in screens. */
async function depth(p, names) {
  const got = new Set();
  let last = 0;
  let scrolled = 0;
  for (let k = 0; k < 90; k++) {
    const before = got.size;
    for (const [n] of await p.evaluate(seen, names)) got.add(n);
    if (got.size > before) last = scrolled;
    if (names.every((n) => got.has(n))) break;
    const moved = await p.evaluate((src) => { const el = new Function(`return (${src})()`)(); const was = el.scrollTop; el.scrollTop += 90; return el.scrollTop - was; }, pane.toString());
    if (!moved) break;
    scrolled += moved;
  }
  const room = await p.evaluate(() => document.querySelector(".dev .scroll")?.clientHeight ?? innerHeight - (document.querySelector(".bottombar")?.offsetHeight ?? 0));
  return { down: Math.round((last / room) * 10) / 10, missing: names.filter((n) => !got.has(n)) };
}
const long = (p) => p.evaluate(() => { const s = document.querySelector(".dev .scroll"); const h = s ? s.scrollHeight / s.clientHeight : document.documentElement.scrollHeight / (innerHeight - (document.querySelector(".bottombar")?.offsetHeight ?? 0)); return Math.round(h * 10) / 10; });

const b = await chromium.launch({ channel: "chrome" });
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: "America/Los_Angeles", reducedMotion: "reduce" };
const COMPUTER = { viewport: { width: 1280, height: 800 }, timezoneId: "America/Los_Angeles", reducedMotion: "reduce" };
const SUBJECTS = {
  today: {
    open: async (view, path = "/") => {
      const ctx = await b.newContext(view);
      await ctx.addInitScript(() => localStorage.setItem("cody.gettingStarted.hidden.1", "1"));
      const p = await ctx.newPage();
      await p.clock.install({ time: new Date(NOW) });
      await p.goto(`http://127.0.0.1:${port}${path}`);
      await p.waitForLoadState("networkidle");
      return p;
    },
    tap: async (p, sel) => { await p.click(sel); await p.waitForLoadState("networkidle"); await p.waitForTimeout(900); },
    list: ['.bottombar a:has-text("Chores")'],
    paths: { now: [], events: ['.bottombar a:has-text("Calendar")'], thursday: ['.bottombar a:has-text("Calendar")'], waiting: ['.bottombar a:has-text("Chores")'], them: ['.bottombar a:has-text("Family")'], trip: ['.bottombar a:has-text("Chores")', 'role=tab[name="Plans"]', 'a:has-text("Beach trip")'] },
  },
  built: {
    open: (view) => SUBJECTS.today.open(view),
    tap: (p, sel) => SUBJECTS.today.tap(p, sel),
    // Another page starts at its top, so this looks before the tap.
    under: (p, sel) => p.locator(sel).first().evaluate((el) => { const room = innerHeight - document.querySelector(".bottombar").offsetHeight; return Math.max(0, el.getBoundingClientRect().bottom - room) / room; }),
    list: ['.bottombar a:has-text("List")'],
    paths: { now: [], events: [], thursday: [".line-days button:nth-child(3)"], waiting: ['.bottombar a:has-text("List")', '.list-views button:has-text("Waiting")'], them: [], trip: ['.plan-line:has-text("Beach trip")'] },
  },
  first: {
    open: async (view) => {
      const p = await b.newPage({ ...view, viewport: { ...view.viewport, height: view.viewport.height + 60 } });
      await p.goto(`${older}#days`);
      if (view === COMPUTER) await p.evaluate(() => document.querySelector('[data-switch="wide:1"]').click());
      await p.evaluate((h) => { document.getElementById("chooser").style.display = "none"; document.querySelector(".dev").style.height = `${h}px`; }, view.viewport.height);
      return p;
    },
    tap: (p, d) => p.click(`.dev [data-do="${d}"]`),
    list: ["page:list"],
    paths: { now: [], events: [], thursday: [], waiting: ["page:list", "view:late"], them: [], trip: ["page:list", "view:plan2"] },
  },
  next: {
    open: async (view) => { const p = await b.newPage(view); await p.goto(`${mock}#bare&step=1`); return p; },
    tap: (p, d) => p.click(`#cody [data-do="${d}"]`),
    list: ["page:list"],
    paths: { now: [], events: [], thursday: ["day:2"], waiting: ["page:list", "view:waiting"], them: [], trip: ["plan:2"] },
  },
};
const file = new URL("results.json", import.meta.url);
const built = process.argv[4] === "built";
const results = built ? JSON.parse(readFileSync(file, "utf8")) : {};
if (built) {
  // The app picks by its own rules, so the right answer is what it picked.
  const { chores, list, others } = await (await fetch(`http://127.0.0.1:${port}/api/tonight`, { headers: { "x-cody-dev-user": "1" } })).json();
  const names = (items) => items.filter((t) => !t.done).map((t) => chores.find((c) => c.id === t.choreId).title);
  ANSWERS.now = names(list);
  ANSWERS.them = names(others[0].list);
}
await Promise.all(Object.entries(SUBJECTS).filter(([id]) => (id === "built") === built).map(async ([id, s]) => {
  const r = (results[id] = { asks: {} });
  const to = async (view, taps) => {
    const p = await s.open(view);
    await p.waitForTimeout(200);
    let before = 0;
    for (const t of taps) {
      if (s.under && !t.startsWith(".bottombar")) before += await s.under(p, t);
      await s.tap(p, t);
      before += await p.evaluate(() => { const el = document.querySelector(".dev .scroll") ?? document.scrollingElement; return el.scrollTop / (el === document.scrollingElement ? innerHeight : el.clientHeight); });
      await p.waitForTimeout(250);
    }
    return [p, before];
  };
  await Promise.all([
    to(PHONE, []).then(async ([p]) => { r.phone = await count(p); r.long = await long(p); await p.close(); }),
    to(COMPUTER, []).then(async ([p]) => { r.computer = await count(p); await p.close(); }),
    to(PHONE, s.list).then(async ([p]) => { r.list = await count(p); await p.close(); }),
    ...Object.entries(s.paths).map(async ([q, taps]) => { const [p, before] = await to(PHONE, taps); r.asks[q] = { taps: taps.length, first: Math.round((q === "thursday" ? 0 : before) * 10) / 10, ...(await depth(p, ANSWERS[q])) }; await p.close(); }),
  ]);
}));
await b.close();
writeFileSync(file, `${JSON.stringify(results, null, 1)}\n`);
for (const [id, r] of Object.entries(results)) {
  console.log(id, "phone", JSON.stringify(r.phone), "long", r.long, "| list", JSON.stringify(r.list), "| computer", JSON.stringify(r.computer));
  for (const [q, a] of Object.entries(r.asks)) console.log("   ", q, JSON.stringify(a));
}
