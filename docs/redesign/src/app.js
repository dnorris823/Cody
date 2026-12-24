// Puts it together: what a tap does, the light, the tour, and drawing the page.

import { badgeFor, sceneFor } from "../../themes/pnw/src/art.js";
import { lightAt } from "../../themes/pnw/src/light.ts";
import { print } from "../../themes/pnw/src/print.js";
import { TODAY, TOLD } from "./household.js";
import { ANSWERS, answerSlip, codySheet, lockScreens, summaryOfSunday, tellSheet } from "./cody.js";
import { areaOf, dayName, dueOf, finish, monthDay, nextDayFor, other, person, picked, pull, push, readLine, refit, shortDay, weekdayOf, whoOf } from "./model.js";
import { house, list, SHEETS, today, viewOf } from "./pages.js";
import { change, mine, S, startOver, them, undo } from "./state.js";
import { skyOf, THEME_IDS, THEMES } from "./themes.js";
import { edge, esc, ic, item, morph, rowsShow } from "./ui.js";

const SUMMARY = /*SUMMARY*/null;
const LAYERS = /*LAYERS*/{};
const $ = (q, from = document) => from.querySelector(q);
const root = $("#cody");
const bare = location.hash.includes("bare");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let forced = null; // "phone" or "computer", when somebody picked one.

// ------------------------------------------------------------------- light

const at = (minutes) => new Date(new Date(`${TODAY}T00:00:00-07:00`).getTime() + minutes * 60_000);
const luminance = (hex) => { const [r, g, b] = [1, 3, 5].map((n) => { const c = Number.parseInt(hex.slice(n, n + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** Every color on the page, from the theme, light or dark, and the time of day. */
export function colors(theme, mode, clock) {
  const t = THEMES[theme];
  const base = t[mode];
  const { mix, disc } = lightAt(at(clock));
  const out = { ...Object.fromEntries(Object.entries(base).map(([k, v]) => [`--${k}`, v])) };
  const [top, low, round] = skyOf(theme, mode, mix);
  const sky = luminance(top);
  const [dark, pale] = ["#141e1a", "#fbf0da"];
  const ratio = (l) => (Math.max(sky, l) + 0.05) / (Math.min(sky, l) + 0.05);
  return {
    ...out,
    "--onsky": ratio(luminance(dark)) >= ratio(luminance(pale)) ? dark : pale,
    "--s-sky": top,
    "--s-sky2": low,
    "--s-disc": round,
    "--sun": t.sun,
    "--mark2": "#e9a27c",
    "--night": mix.night.toFixed(3),
    "--lit": Math.min(1, mix.night + (disc.y < 0.25 ? mix.dusk + mix.dawn * 0.6 : 0)).toFixed(3),
    "--dx": (0.5 + disc.x * 0.42).toFixed(3),
    "--dy": (disc.moon ? 0.5 + disc.y * 0.3 : 0.24 + disc.y * 0.62).toFixed(3),
    "--font": t.font,
    "--base": `${t.base}px`,
  };
}
/** Gives every printed layer under `el` the inks for this hour. */
const inks = (el, clock) => print(el, LAYERS, { theme: S.theme, mode: S.mode, mix: lightAt(at(clock)).mix, paper: THEMES[S.theme][S.mode].page });
const style = (vars) => Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(";");

// ------------------------------------------------------------------- drawing

const TABS = [["today", "Today"], ["list", "List"], ["add", "Add"], ["house", "House"], ["cody", "Cody"]];
const bar = () => `<nav class="bar" data-key="bar" aria-label="Pages"><div class="treeline" aria-hidden="true">${edge()}</div>${TABS.map(([id, t]) => `<button class="${id}" data-do="${id === "add" ? "add" : id === "cody" ? "cody" : `page:${id}`}"${S.page === id ? ` aria-current="page"` : ""}><i>${ic(id)}</i><span>${t}</span></button>`).join("")}</nav>`;
const topbar = () => `<nav class="topbar" data-key="topbar" aria-label="Pages"><b class="brand">Cody</b>${TABS.filter(([id]) => !["add", "cody"].includes(id)).map(([id, t]) => `<button data-do="page:${id}"${S.page === id ? ` aria-current="page"` : ""}>${t}</button>`).join("")}<button class="addline" data-do="add">${ic("add")}<span>Add anything: buy wipes by Friday for Sam</span></button><button class="codybtn" data-do="cody"><i>${ic("cody")}</i>Cody</button></nav>`;
function runningStrip() {
  const r = S.running;
  if (!r) return "";
  const i = item(r.id);
  return `<div class="running" data-key="running">${ic("play")}<span><b>${esc(i.title)}</b><small>${i.first ? `Start with: ${esc(i.first.toLowerCase())}` : `About ${i.min} min`}</small></span><button class="take yes" data-do="done:${i.id}">Done</button><button class="take" data-do="stop">Stop</button></div>`;
}
function summaryFrame() {
  if (!SUMMARY) return `<main class="page"><p class="why">The preview of today's app isn't built.</p></main>`;
  const w = S.wide ? 1100 : 390;
  return `<main class="page old" data-key="old"><iframe title="Today's Summary in ${THEMES[S.theme].name}" data-old="${S.theme}${S.mode}${w}"></iframe></main>`;
}
function draw() {
  const vars = colors(S.theme, S.mode, S.page === "locks" ? 7 * 60 : S.clock);
  document.documentElement.style.background = vars["--page"];
  root.dataset.theme = S.theme;
  root.dataset.mode = S.mode;
  root.className = `dev ${S.wide ? "wide" : "narrow"}${S.sheet ? " covered" : ""}${S.page === "locks" || S.page === "old" ? " plainpage" : ""}`;
  root.setAttribute("style", `${style(vars)}${S.wide && innerWidth < 900 ? `;width:1280px;height:800px;zoom:${innerWidth / 1280}` : ""}`);
  const page = { today, list, house, locks: lockScreens, old: summaryFrame }[S.page]();
  const over = !S.sheet ? "" : S.sheet.kind === "cody" ? codySheet() : S.sheet.kind === "tell" ? tellSheet() : SHEETS[S.sheet.kind](S.sheet);
  const framed = ["locks", "old"].includes(S.page);
  morph(root, `${S.wide && !framed ? topbar() : ""}<div class="scroll" data-key="scroll-${S.page}">${page}</div>${runningStrip()}${S.wide || framed ? "" : bar()}${over}${S.toast ? `<div class="toast" role="status" data-key="toast"><span>${S.toast.text}</span>${S.toast.undo ? `<button data-do="undo">Undo</button>` : ""}</div>` : ""}`);
  chrome();
  const frame = $("iframe[data-old]", root);
  if (frame && frame.dataset.liveFor !== frame.dataset.old) { const key = frame.dataset.old; frame.dataset.liveFor = key; summaryDoc().then((doc) => { if (frame.dataset.liveFor === key) frame.srcdoc = doc; }); }
  for (const t of root.querySelectorAll("textarea[data-add]")) { t.style.height = "auto"; t.style.height = `${t.scrollHeight}px`; }
  const talk = $(".sheet.cody .body", root);
  if (talk && S.scrollTalk) { talk.scrollTop = talk.scrollHeight; S.scrollTalk = false; }
  inks(root, S.page === "locks" ? 7 * 60 : S.clock);
  watchScenes();
  watchLine();
}
const CUT = document.querySelector("#cut").parentElement.outerHTML.replace('id="cut"', 'id="pnw-cut"');
/**
 * Today's Summary, from the real app, with one theme file over it. The frame gets its scene
 * as finished pictures, because on some pages nothing outside a frame can reach into it.
 */
async function summaryDoc() {
  const printed = document.createElement("div");
  printed.innerHTML = sceneFor(S.theme, S.wide);
  await inks(printed, S.clock);
  for (const c of printed.querySelectorAll("canvas")) { const im = new Image(); im.alt = ""; im.className = c.className; im.style.cssText = c.style.cssText; im.src = c.toDataURL("image/webp", 0.86); c.replaceWith(im); }
  const w = S.wide ? "wide" : "phone";
  const vars = colors(S.theme, S.mode, S.clock);
  const own = document.querySelector("style").textContent;
  const fonts = own.slice(0, own.indexOf("/* The scenes."));
  const scene = own.slice(own.indexOf("/* The scenes."), own.indexOf("/* The page is two halves"));
  return SUMMARY[w].replace("/*THEME*/", () => `${fonts}${scene}${SUMMARY.themes[S.theme].replace(/url\("art\/([^"]+)\.webp"\)/g, (_, n) => `var(--${/paper/.test(n) ? "paper" : /ink/.test(n) ? "uneven" : n === "sun" ? "sunshape" : "edge"})`)}`)
    .replace("<html", () => `<html data-theme="${S.theme}" data-mode="${S.mode}" style="${style(vars).replace(/"/g, "'")}"`)
    .replace("<!--BADGE-->", () => badgeFor[S.theme].replace("<svg", '<svg width="28" height="28"'))
    .replace("<!--SCENE-->", () => `<div class="scene" aria-hidden="true">${printed.innerHTML}</div>${CUT}`);
}

// ------------------------------------------------------- what stops when unseen

const seen = new IntersectionObserver((list) => { for (const e of list) e.target.classList.toggle("off", !e.isIntersecting); });
const watched = new WeakSet();
function watchScenes() { for (const s of document.querySelectorAll(".scene")) if (!watched.has(s)) { watched.add(s); seen.observe(s); } }
/** On a long evening the line docks over the bar. It lifts a little there, clear of the bar's edge. */
let pegs = null;
function watchLine() {
  const scroll = $(".scroll", root);
  const peg = $(".peg", root);
  if (!peg || pegs?.of === peg) return;
  pegs?.watch.disconnect();
  const watch = new IntersectionObserver(([e]) => { const l = $(".line", root); if (l) l.dataset.liveDocked = String(!e.isIntersecting && e.boundingClientRect.top > e.rootBounds.top + 60); }, { root: scroll });
  watch.observe(peg);
  pegs = { of: peg, watch };
}
document.addEventListener("visibilitychange", () => document.body.classList.toggle("asleep", document.hidden));

// ------------------------------------------------------------------- what a tap does

let fade = 0;
function later(ms, act) { clearTimeout(fade); fade = setTimeout(() => { act(); draw(); }, ms); }
const open = (kind, more = {}) => { S.sheet = { kind, ...more }; };
const lower = (t) => t.charAt(0).toLowerCase() + t.slice(1);
const DO = {
  page: (id) => { S.page = id; S.sheet = null; S.top = true; },
  close: () => { S.sheet = null; },
  undo: () => undo(),
  // Today
  rest: () => { S.rest = !S.rest; },
  month: () => { S.month = !S.month; S.monthOf = 0; if (!S.month && S.day > 6) S.day = 0; if (S.month && S.day === 0) S.day = 1; S.toLine = !S.wide; },
  months: (n) => { S.monthOf = Math.max(0, S.monthOf + Number(n)); },
  day: (d) => { S.day = Number(d); if (S.month || S.wide) return; S.open = new Set(S.day ? [S.day] : []); S.toDay = S.day; },
  fold: (d) => { const n = Number(d); if (S.open.has(n)) { S.open.delete(n); S.day = 0; } else { S.open.add(n); S.day = n; } },
  chores: () => { mine().chores = !mine().chores; },
  time: () => open("time"),
  them: () => open("them"),
  evening: () => open("evening"),
  tonight: (n) => { const wd = weekdayOf(0); S.house.times[S.me][wd] = Math.min(180, Math.max(5, S.house.times[S.me][wd] + Number(n))); refit(S.house, S.me); },
  usual: (d, n) => { const t = S.house.times[S.me]; t[d] = Math.min(180, Math.max(0, t[d] + Number(n))); if (Number(d) === weekdayOf(0)) { t[d] = Math.max(5, t[d]); refit(S.house, S.me); } },
  ask: (how) => {
    const ask = S.house.ask;
    const i = item(ask.chore);
    if (how === "yes") change(`"${esc(i.title)}" is yours tonight. ${person(ask.from).name} knows.`, (h) => { h.ask.state = "taken"; picked(h, ask.from); h.tonight[ask.from].ids = h.tonight[ask.from].ids.filter((n) => n !== i.id); pull(h, S.me, i.id); });
    else change(`Told ${person(ask.from).name} not this time.`, (h) => { h.ask.state = "no"; });
  },
  offer: (how) => { if (how === "yes") { open("cody"); S.chat.push({ from: "me", text: "Yes, list what to do before the lake" }, { from: "cody", text: "Here's a start: book the cabin, ask for the Friday off, check the life jackets still fit Juno. Shall I add them as a plan?" }); S.scrollTalk = true; } change(how === "yes" ? "" : "Cody won't ask about that one again.", (h) => { h.offer = null; }); },
  // One chore
  chore: (id) => { S.sheet = S.sheet?.kind === "chore" && S.sheet.id === Number(id) ? S.sheet : { kind: "chore", id: Number(id), from: S.sheet?.kind === "plan" ? S.sheet : null }; },
  done: (id) => {
    const i = item(id);
    if (i.doneNow || i.done) { change("", (h) => { const x = h.items.find((n) => n.id === i.id); x.doneNow = undefined; if (x.kind === "task") x.done = undefined; else x.ago = x.agoBefore ?? 1; }); S.just = null; return; }
    const waits = S.house.items.find((n) => (n.waits ?? []).includes(i.id) && dueOf(n) <= 0);
    change(waits ? `"${esc(waits.title)}" can start now.` : `Done: ${esc(lower(i.title))}`, (h) => finish(h, h.items.find((n) => n.id === i.id), S.me));
    if (S.running?.id === i.id) S.running = null;
    if (S.sheet?.kind === "chore") S.sheet = null;
    S.just = i.id;
    later(calm.matches ? 300 : 1900, () => { S.just = null; });
  },
  start: (id) => { S.running = { id: Number(id) }; S.sheet = null; },
  stop: () => { S.running = null; },
  later: (id) => { const i = item(id); const n = nextDayFor(i); change(`Not tonight. It comes back ${n === 1 ? "tomorrow" : `next ${dayName(n % 7 || 7)}`}.`, (h) => { push(h, S.me, i.id); h.items.find((x) => x.id === i.id).moved = n; }); S.sheet = null; },
  pull: (id) => { const i = item(id); change(`"${esc(i.title)}" is on tonight's list.`, (h) => { const x = h.items.find((n) => n.id === i.id); if (dueOf(x) > 0) x.moved = 0; x.slips = 0; pull(h, S.me, i.id); }); if (S.sheet?.kind === "chore") S.sheet = null; },
  take: (id) => { const i = item(id); change(`"${esc(i.title)}" is yours, by ${shortDay(dueOf(i))}.`, (h) => { h.items.find((n) => n.id === i.id).who = S.me; }); },
  hand: (id) => { const i = item(id); const o = them(); if (whoOf(S.house, i) === S.me) change(`${o.name} gets asked about "${esc(i.title)}".`, () => {}); else change(`"${esc(i.title)}" is yours tonight. ${o.name} knows.`, (h) => { picked(h, o.id); h.tonight[o.id].ids = h.tonight[o.id].ids.filter((n) => n !== i.id); h.items.find((n) => n.id === i.id).who = S.me; pull(h, S.me, i.id); }); S.sheet = null; },
  who: (id, v) => { const i = item(id); change("", (h) => { const x = h.items.find((n) => n.id === i.id); x.turns = v === "turns"; x.either = v === "either"; if (v === "none") x.who = undefined; else if (!Number.isNaN(Number(v))) x.who = Number(v); else x.who = whoOf(S.house, i) ?? S.me; }, { undo: false }); S.toast = null; },
  move: (id, d) => { const i = item(id); const n = Number(d); change(`"${esc(i.title)}" is on ${n === 0 ? "tonight" : dayName(n)}.`, (h) => { const x = h.items.find((y) => y.id === i.id); x.moved = n; if (n === 0) { if (whoOf(h, x) === S.me) pull(h, S.me, i.id); } else for (const w of [1, 2]) push(h, w, i.id); }); S.day = S.wide ? S.day : n; },
  mins: (id, n) => { const i = item(id); i.min = Math.max(5, (i.min ?? 10) + Number(n)); },
  step: (id, k) => { const s = item(id).steps[k]; s.done = !s.done; },
  remove: (id) => { const i = item(id); change(`Removed "${esc(i.title)}".`, (h) => { h.items = h.items.filter((n) => n.id !== i.id); for (const w of [1, 2]) push(h, w, i.id); }); S.sheet = null; },
  // The list
  view: (id) => { S.page = "list"; S.sheet = null; mine().view = id; mine().filter = {}; S.toast = null; },
  filters: () => { S.filters = !S.filters; },
  rowshow: (id) => { rowsShow()[id] = !rowsShow()[id]; },
  clear: () => { mine().filter = {}; },
  saveview: (who) => { S.toast = { text: who === "both" ? `Saved. ${them().name} sees it like this too.` : "Saved for you.", undo: false }; Object.assign(viewOf(mine().view)[2], mine().filter); mine().filter = {}; },
  area: (id) => { S.page = "list"; S.sheet = null; mine().view = "all"; mine().filter = { area: id }; },
  // The house
  owner: (id) => open("owner", { id: Number(id) }),
  giveowner: (id) => { S.sheet = null; S.toast = { text: `${them().name} gets asked about ${areaOf(S.house, Number(id)).name}.`, undo: false }; },
  takeowner: (id) => DO.giveowner(id),
  plan: (id) => open("plan", { id: Number(id) }),
  pause: () => open("pause"),
  pausewho: (v) => { S.sheet.who = v; },
  carry: (id) => { const on = new Set(S.sheet.on ?? S.house.paused ?? [22, 23, 18]); const n = Number(id); if (on.has(n)) on.delete(n); else on.add(n); S.sheet.on = [...on]; },
  pausesave: () => { const on = S.sheet.on ?? S.house.paused ?? [22, 23, 18]; change(`The house stands still from ${monthDay(24)} to ${monthDay(27)}.`, (h) => { h.paused = on; }); S.sheet = null; },
  pauseoff: () => { change("The house carries on as usual.", (h) => { h.paused = null; }); S.sheet = null; },
  soon: (what) => { S.toast = { text: `${what} stays as it is today. It isn't drawn here.`, undo: false }; },
  calendar: () => DO.soon("Connecting a calendar"),
  // Add
  add: (d) => {
    const plan = d?.startsWith("plan");
    open("add", { text: "", read: {}, set: d && !plan ? { due: Number(d) } : {}, not: [], added: [], plan: plan ? Number(d.slice(4)) : null });
    S.focus = "[data-add]";
  },
  unmark: (k) => { S.sheet.not.push(S.sheet.read.marks[k].word); S.sheet.read = readLine(S.sheet.text, S.house, S.sheet.not); },
  addday: (d) => { S.sheet.set.due = Number(d); S.sheet.set.every = "once"; },
  addwho: (v) => { S.sheet.set.who = v === "none" ? undefined : Number(v); },
  addmin: (n) => { S.sheet.set.min = Math.max(5, (S.sheet.set.min ?? S.sheet.read.min ?? 10) + Number(n)); },
  addsave: () => {
    const { read, set, text } = S.sheet;
    const got = { ...read, ...set };
    const title = read.title || text.trim();
    if (!title) return;
    const said = [got.every !== "once" ? "" : got.due !== undefined ? `by ${got.due === 0 ? "tonight" : dayName(got.due)}` : "", got.who ? `for ${person(got.who).name}` : ""].filter(Boolean).join(" ");
    change("", (h) => { h.items.push({ id: h.nextId++, title, kind: got.every === "once" ? "task" : "chore", every: got.every ?? "once", weekday: got.weekday, due: got.every === "once" ? got.due : undefined, ago: got.every === "once" ? undefined : 0, added: 0, min: got.min ?? 10, who: got.who, area: got.area ?? null, plan: S.sheet.plan ?? undefined, energy: "low", tags: [], steps: [] }); });
    S.sheet = { kind: "add", text: "", read: {}, set: {}, not: [], plan: S.sheet.plan, added: [`${title}${said ? `, ${said}` : ""}`, ...S.sheet.added] };
    S.focus = "[data-add]";
  },
  // Cody
  cody: (key) => { open("cody"); if (key) DO["ask-cody"](key); },
  "ask-cody": (key) => { if (S.sheet?.kind !== "cody") open("cody"); const [q, a] = ANSWERS[key]; S.chat.push({ from: "me", text: q, key }, a()); S.scrollTalk = true; },
  send: () => { const box = $("[data-say]", root); const text = box.value.trim(); if (!text) return; box.value = ""; S.chat.push({ from: "me", text }, { from: "cody", text: "This is a drawing, so I only know the questions below. In the app I'd answer this, and change things if you asked." }); S.scrollTalk = true; },
  slip: (id, how) => { S.before = null; answerSlip(Number(id), how); if (!S.house.items.some((i) => (i.slips ?? 0) >= 3 && !i.done && whoOf(S.house, i) === S.me)) S.chat.push(summaryOfSunday()); S.scrollTalk = true; },
  tell: () => open("tell"),
  tellfrom: () => open("tell", { text: S.sheet.text }),
  sort: () => { S.sheet.found = true; },
  found: (n) => { const out = new Set(S.sheet.out ?? []); const k = Number(n); if (out.has(k)) out.delete(k); else out.add(k); S.sheet.out = [...out]; },
  foundsave: () => { const keep = TOLD.chores.filter((_, n) => !S.sheet.out?.includes(n)); change(`Added ${keep.length}. They're under "New from Cody".`, (h) => { for (const c of keep) h.items.push({ id: h.nextId++, title: c.title, kind: c.every === "once" ? "task" : "chore", every: c.every, due: c.due, ago: c.every === "once" ? undefined : 0, min: c.min, energy: c.energy, area: h.areas.find((a) => a.name === c.place)?.id ?? null, tags: [], steps: [], made: true }); }); S.sheet = null; },
  // The switches around the mock
  tour: (n) => tour(Number(n)),
  theme: (id) => { S.theme = id; },
  mode: (m) => { S.mode = m; },
  as: (id) => { S.me = Number(id); S.sheet = null; S.rest = false; },
  screen: (w) => { forced = w; size(); },
  finish: () => { S.page = "today"; S.sheet = null; for (const i of picked(S.house, S.me)) if (!i.doneNow) finish(S.house, i, S.me); S.just = null; S.top = true; },
  reset: () => { startOver(); tour(0); },
  panel: () => { S.panel = !S.panel; },
  hide: () => { S.hidden = !S.hidden; S.panel = false; },
};
export function go(what) {
  const [name, ...rest] = what.split(":");
  if (!DO[name]) return;
  if (!["undo", "done", "ask", "later", "pull", "take", "hand", "move", "remove", "soon", "offer", "pausesave", "pauseoff", "foundsave", "saveview", "giveowner", "takeowner", "calendar", "mode", "theme"].includes(name)) S.toast = null;
  DO[name](...rest);
  draw();
  after();
}
/** Scrolls that belong to a tap, and where the keyboard goes. */
function after() {
  const scroll = $(".scroll", root);
  if (S.top) { scroll.scrollTop = 0; S.top = false; }
  if (S.toDay !== undefined) {
    const d = $(`[data-day="${S.toDay}"]`, scroll);
    const l = $(".line", scroll);
    const to = S.toDay && d ? scroll.scrollTop + d.getBoundingClientRect().top - scroll.getBoundingClientRect().top - l.offsetHeight + 1 : 0;
    scroll.scrollTo({ top: to, behavior: calm.matches ? "auto" : "smooth" });
    S.toDay = undefined;
  }
  if (S.toLine) { if (S.month) scroll.scrollTo({ top: $(".next", scroll).offsetTop - $(".line", scroll).offsetHeight, behavior: calm.matches ? "auto" : "smooth" }); S.toLine = false; }
  if (S.focus) { $(S.focus, root)?.focus({ preventScroll: true }); S.focus = null; }
}
document.addEventListener("click", (e) => {
  if (dragged) { dragged = false; return; }
  const b = e.target.closest("[data-do]");
  if (b && !b.disabled) go(b.dataset.do);
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.filter !== undefined) { mine().filter[t.dataset.filter] = t.value; draw(); }
  else if (t.dataset.add !== undefined) { S.sheet.text = t.value; S.sheet.read = t.value.includes("\n") ? { title: "" } : readLine(t.value, S.house, S.sheet.not); draw(); }
  else if (t.dataset.addarea !== undefined) { S.sheet.set.area = Number(t.value) || undefined; }
  else if (t.dataset.tell !== undefined) S.sheet.text = t.value;
  else if (t.dataset.clock !== undefined) { S.clock = Number(t.value); draw(); }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && S.sheet) go("close");
  if (e.key === "Enter" && e.target.dataset.say !== undefined) go("send");
  if (e.key === "Enter" && e.target.dataset.add !== undefined && !e.shiftKey) { e.preventDefault(); go("addsave"); }
});

// ---------------------------------------------- moving a chore about, on a computer

let drag = null;
let dragged = false;
document.addEventListener("pointerdown", (e) => { const d = e.target.closest("[data-drag]"); if (d && S.wide && e.button === 0) drag = { id: d.dataset.drag, x: e.clientX, y: e.clientY, from: d, ghost: null }; });
document.addEventListener("pointermove", (e) => {
  if (!drag) return;
  if (!drag.ghost) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    drag.ghost = document.createElement("div");
    drag.ghost.className = "ghost";
    drag.ghost.textContent = item(drag.id).title;
    root.append(drag.ghost);
    drag.from.classList.add("away");
  }
  e.preventDefault();
  const box = root.getBoundingClientRect();
  drag.ghost.style.transform = `translate(${e.clientX - box.left + 10}px, ${e.clientY - box.top - 14}px)`;
  const over = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-drop]");
  for (const d of root.querySelectorAll(".over")) if (d !== over) d.classList.remove("over");
  over?.classList.add("over");
});
document.addEventListener("pointerup", (e) => {
  if (!drag) return;
  const { id, ghost, from } = drag;
  drag = null;
  if (!ghost) return;
  const over = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-drop]");
  ghost.remove();
  from.classList.remove("away");
  dragged = true;
  setTimeout(() => { dragged = false; }, 0);
  for (const d of root.querySelectorAll(".over")) d.classList.remove("over");
  if (!over) return;
  const [kind, to] = over.dataset.drop.split(":");
  if (kind === "day" && to !== "0") go(`move:${id}:${to}`);
  else if (kind === "day" || Number(to) === S.me) go(`pull:${id}`);
  else { S.toast = { text: `${person(Number(to)).name} gets asked about "${esc(item(id).title)}".`, undo: false }; draw(); }
});

// ------------------------------------------------------------------- the tour

const clean = (act) => () => { const { theme, mode, clock, wide } = S; startOver(); Object.assign(S, { theme, mode, clock, wide }); act?.(); };
export const TOUR = [
  ["Tonight, then the week", "What fits your time is on top. What's coming is below the line of days.", clean(() => { S.top = true; })],
  ["A day, opened", "Tap a day in the line. Your chores come first, then Sam's.", clean(() => { go("day:2"); })],
  ["The month", "The button at the end of the line. The day you pick opens under it.", clean(() => { S.month = true; S.day = 11; S.toLine = true; })],
  ["Your time, and why these", "Set your minutes. Cody fills them and says why.", clean(() => { open("time"); })],
  ["One chore", "Not tonight, take turns, or move it to another day.", clean(() => { open("chore", { id: 19 }); })],
  ["A chore, done", "Watch the row. Tap any other box to see it again.", clean(() => { S.top = true; setTimeout(() => go("done:1"), 700); })],
  ["The evening, finished", "The picture takes the place of the list.", clean(() => { DO.finish(); })],
  ["The list", "Search it, filter it, and choose what a row shows.", clean(() => { S.page = "list"; S.filters = false; })],
  ["Adding one", "Cody marks the words it understood. Tap one to undo it.", clean(() => { open("add", { text: "Buy wipes by Friday for Sam", read: readLine("Buy wipes by Friday for Sam", S.house), set: {}, not: [], added: [], plan: null }); })],
  ["Cody, on a Sunday", "A chore that waited three evenings gets one question.", clean(() => { open("cody"); DO["ask-cody"]("sunday"); })],
  ["The house, and going away", "Who looks after what, and a pause for the trip.", clean(() => { S.page = "house"; })],
  ["Sam's phone", "The same page from the other side.", clean(() => { S.me = 2; S.top = true; })],
  ["The first day", "One chore and no calendar yet.", () => { const { theme, mode, clock, wide } = S; startOver(true); Object.assign(S, { theme, mode, clock, wide }); S.top = true; }],
  ["Without opening it", "The whole plan at seven in the morning.", clean(() => { S.page = "locks"; })],
  ["Today's app", "The same theme on the Summary you use now.", clean(() => { S.page = "old"; })],
];
let step = 0;
function tour(n) {
  clearTimeout(fade);
  step = (n + TOUR.length) % TOUR.length;
  TOUR[step][2]();
}

// ------------------------------------------------------------------- the controls

const clockText = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "am" : "pm"}`;
function chrome() {
  const el = $("#chrome");
  if (bare) { el.hidden = true; return; }
  el.className = S.hidden ? "tucked" : "";
  if (S.hidden) { morph(el, `<button class="more" data-do="hide" aria-label="Show the controls">${ic("filter")}</button>`); return; }
  const pickTheme = `<div class="themes" role="group" aria-label="Theme">${THEME_IDS.map((id) => `<button data-do="theme:${id}" aria-pressed="${S.theme === id}" aria-label="${THEMES[id].name}">${badgeFor[id]}<span>${THEMES[id].name}</span></button>`).join("")}</div>`;
  const switches = `<fieldset><legend>Page</legend><button data-do="mode:light" aria-pressed="${S.mode === "light"}">Light</button><button data-do="mode:dark" aria-pressed="${S.mode === "dark"}">Dark</button></fieldset><label class="hour"><span>Time of day <b>${clockText(S.clock)}</b></span><input type="range" min="0" max="1435" step="5" value="${S.clock}" data-clock></label><fieldset><legend>Signed in</legend><button data-do="as:1" aria-pressed="${S.me === 1}">Alex</button><button data-do="as:2" aria-pressed="${S.me === 2}">Sam</button></fieldset><fieldset class="screens"><legend>Screen</legend><button data-do="screen:phone" aria-pressed="${!S.wide}">Phone</button><button data-do="screen:computer" aria-pressed="${S.wide}">Computer</button></fieldset><button class="plainbtn" data-do="finish">Finish the evening</button><button class="plainbtn" data-do="reset">Start over</button><a class="plainbtn" href="older.html">The first three layouts</a>`;
  morph(el, `<div class="crow">${pickTheme}<div class="steps3"><button data-do="tour:${step - 1}" aria-label="Back">${ic("left")}</button><b>${step + 1}<i> of ${TOUR.length}</i></b><button data-do="tour:${step + 1}" aria-label="Next">${ic("right")}</button></div><p class="says"><b>${TOUR[step][0]}.</b> ${TOUR[step][1]}</p><span class="ends"><button class="more" data-do="hide" aria-label="Full screen">${ic("full")}</button><button class="more" data-do="panel" aria-expanded="${Boolean(S.panel)}" aria-label="Light, time and more">${ic("filter")}</button></span></div>${S.panel ? `<div class="panel">${switches}</div>` : ""}`);
}
function size() {
  S.wide = forced ? forced === "computer" : innerWidth >= 900;
  document.body.classList.toggle("framed", !S.wide && innerWidth >= 700);
}
addEventListener("resize", () => { size(); draw(); });
{
  const want = new URLSearchParams(location.hash.slice(1));
  if (THEMES[want.get("theme")]) S.theme = want.get("theme");
  if (want.get("mode")) S.mode = want.get("mode");
  if (want.get("clock")) S.clock = Number(want.get("clock"));
  size();
  tour(want.get("step") ? Number(want.get("step")) - 1 : 0);
  if (want.get("me")) S.me = Number(want.get("me"));
  draw();
  after();
}
Object.assign(window, { cody: { S, go, draw, tour, TOUR } });
