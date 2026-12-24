// The page around the mocks: which direction shows, on a phone or a computer,
// and what every tap does.

import { areaOf, dueLabel, dueOf, find, holdsUp, newHouse, nowFor, other, person, readLine, waitingFor, whoOf } from "./model.js";
import { days } from "./a-days.js";
import { sidesView } from "./b-sides.js";
import { listViews, oneList } from "./c-list.js";
import { sheet, toast, VIEWS } from "./parts.js";
import { compare } from "./compare.js";
import { badge, barEdge, edges, waitLine } from "./art.js";
import { LOOKS } from "./looks.js";
import { TOLD } from "./household.js";
import { S } from "./state.js";

const DRAW = { a: days, b: sidesView, c: oneList };
const NAMES = { a: "Days", b: "Side by side", c: "One list" };
const device = (dir, wide) => ({ key: `${dir}-${wide ? "wide" : "phone"}`, dir, wide, page: "home", open: new Set(), sheet: null, trail: [], view: "all", cview: "now", f: {}, q: "" });
const D = Object.fromEntries(["a", "b", "c"].flatMap((x) => [device(x, false), device(x, true)]).map((d) => [d.key, d]));
const P = { show: "a", wide: false, panel: false };

const stage = document.getElementById("stage");
const root = document.documentElement;
const dark = () => (S.light === "auto" ? (root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches) : S.light === "dark");
const mode = () => (dark() ? "dark" : "light");
/** One look's colors and edges as CSS variables. */
export const varsOf = (look, m) => {
  const l = LOOKS[look];
  const { bands, ...c } = l[m];
  return [
    ...Object.entries(c).map(([k, v]) => `--${k}:${v}`),
    ...bands.map((v, n) => `--band${n + 1}:${v}`),
    `--water:${bands[1]}`, `--deep:${bands[4]}`, `--font:${l.font}`, `--look-base:${l.base}px`,
  ].join(";");
};
const edgeVars = (look) => [...edges(look).map((v, n) => `--edge${n + 1}:${v}`), `--wait-line:${waitLine(look)}`, `--bar-edge:${barEdge(look)}`].join(";");
let worn = "";
/** Puts the look on the whole page. Only when it changed, because the edges are long. */
function wear() {
  const key = `${S.look}-${mode()}`;
  if (key === worn) return;
  worn = key;
  root.style.cssText = `${varsOf(S.look, mode())};${edgeVars(S.look)}`;
  root.dataset.mode = mode();
  root.dataset.look = S.look;
}

function drawDevice(d) {
  const el = document.getElementById(`dev-${d.key}`);
  if (!el) return;
  const scrolls = new Map([...el.querySelectorAll("[data-scroll]")].map((x) => [x.dataset.scroll, [x.scrollTop, x.scrollLeft]]));
  const on = document.activeElement;
  const typing = el.contains(on) && on.id && "selectionStart" in on ? [on.id, on.selectionStart] : null;
  el.dataset.size = S.size;
  el.innerHTML = `${DRAW[d.dir](d)}${sheet(d)}${toast()}`;
  for (const x of el.querySelectorAll("[data-scroll]")) {
    const was = scrolls.get(x.dataset.scroll);
    if (was) [x.scrollTop, x.scrollLeft] = was;
  }
  if (typing) {
    const input = document.getElementById(typing[0]);
    input?.focus({ preventScroll: true });
    input?.setSelectionRange?.(typing[1], typing[1]);
  }
  // The marker crosses to the page you picked.
  const mark = el.querySelector(".marker");
  if (mark) requestAnimationFrame(() => requestAnimationFrame(() => { mark.style.left = `${(Number(mark.dataset.to) + 0.5) * 20}%`; }));
  tick();
}
export function draw() {
  S.dark = dark();
  wear();
  for (const b of document.querySelectorAll("[data-look-pick]")) {
    b.setAttribute("aria-pressed", String(b.dataset.lookPick === S.look));
    if (!b.firstElementChild?.firstElementChild) b.querySelector("i").innerHTML = badge(b.dataset.lookPick);
  }
  for (const b of document.querySelectorAll("[data-show]")) b.setAttribute("aria-pressed", String(b.dataset.show === P.show));
  for (const b of document.querySelectorAll("[data-switch]")) {
    const [k, v] = b.dataset.switch.split(":");
    const now = { wide: P.wide ? "1" : "0", me: String(S.me), points: S.points ? "1" : "0", size: S.size, light: S.light, isNew: S.isNew ? "1" : "0" }[k];
    b.setAttribute("aria-pressed", String(now === v));
  }
  document.getElementById("panel").hidden = !P.panel;
  const key = P.show === "compare" ? "compare" : `${P.show}-${P.wide ? "wide" : "phone"}`;
  if (stage.dataset.key !== key || key === "compare") {
    stage.dataset.key = key;
    stage.innerHTML = key === "compare" ? compare() : `<div class="frame ${P.wide ? "wide" : "phone"}"><div class="dev ${P.wide ? "is-wide" : "is-phone"}" id="dev-${key}" data-theme-warm></div></div>`;
    fit();
  }
  if (key !== "compare") drawDevice(D[key]);
}
/** A phone gets the mock at its own size. A computer mock shrinks to the room there is. */
function fit() {
  const frame = stage.querySelector(".frame");
  if (!frame) return;
  const dev = frame.firstElementChild;
  if (frame.classList.contains("wide")) {
    const room = stage.clientWidth;
    const scale = Math.min(1, Math.max(room / 1280, 0.56));
    dev.style.transform = `scale(${scale})`;
    frame.style.height = `${800 * scale}px`;
    frame.style.overflowX = room / 1280 < 0.56 ? "auto" : "hidden";
    return;
  }
  const small = innerWidth < 700;
  const room = innerHeight - document.getElementById("chooser").offsetHeight;
  dev.style.height = small && room > 480 && room < 900 ? `${room}px` : "844px";
}

const DO = {
  page: (d, p) => Object.assign(d, { page: p, sheet: null, trail: [] }),
  fold: (d, k) => (d.open.has(k) ? d.open.delete(k) : d.open.add(k)),
  chore: (d, id) => openSheet(d, `chore:${id}`),
  plan: (d, id) => openSheet(d, `plan:${id}`),
  event: (d, id) => openSheet(d, `event:${id}`),
  day: (d, n) => openSheet(d, `day:${n}`),
  area: (d, id) => openSheet(d, `area:${id}`),
  menu: (d) => openSheet(d, "menu"),
  grabs: (d) => openSheet(d, "grabs"),
  one: (d) => { d.oneAt = 0; openSheet(d, "one"); },
  "one-next": (d) => { d.oneAt = (d.oneAt ?? 0) + 1; },
  "one-roll": (d) => { d.oneAt = Math.floor(Math.random() * Math.max(1, nowFor(S.house, S.me).length)); },
  tell: (d) => { d.tell ??= { step: "talk", text: "", on: false }; if (d.tell.step === "saved") d.tell = { step: "talk", text: "", on: false }; openSheet(d, "tell"); },
  "tell-lines": (d) => { d.tell = { step: "talk", text: d.add, on: false }; openSheet(d, "tell"); },
  "tell-mic": (d) => { d.tell.on = !d.tell.on; if (d.tell.on && !d.tell.text) d.tell.text = TOLD.said; },
  "tell-done": (d) => { d.tell.step = "found"; d.tell.on = false; },
  "tell-back": (d) => { d.tell.step = "talk"; },
  "tell-more": (d) => { d.tell = { step: "talk", text: "", on: false }; },
  "tell-save": (d) => {
    keep();
    const garage = { id: 13, name: TOLD.area, owner: 1, about: "" };
    if (!S.house.areas.some((a) => a.name === TOLD.area)) S.house.areas.push(garage);
    for (const { place, guess, due, every, ...c } of TOLD.chores) {
      const area = S.house.areas.find((a) => a.name === place).id;
      S.house.items.push({ ...c, id: S.house.nextId++, area, every, kind: every === "once" ? "task" : "chore", ago: every === "once" ? undefined : every - 4 - (S.house.nextId % 5), due, from: 3, tags: [], steps: [], made: true, guess: guess.replace("Guessed: ", "guessed ") });
    }
    d.tell.step = "saved";
    say("Saved 6 things.", true);
  },
  check: (d) => { if (d.sheet === "tell" || d.sheet?.startsWith("cody")) d.sheet = null; openSheet(d, "check"); },
  keep: (d, ids) => {
    keep();
    const list = ids.split("-").map((id) => find(S.house, Number(id)));
    for (const i of list) Object.assign(i, { made: false, checked: S.me });
    say(list.length === 1 ? `Kept "${list[0].title}".` : `Kept all ${list.length}.`, true);
  },
  "clear-find": (d) => { d.find = ""; },
  add: (d) => { Object.assign(d, { add: "", addSet: {}, addMore: false }); openSheet(d, "add"); focusOn(`add-${d.key}`); },
  "add-more": (d) => { d.addMore = true; },
  "add-tag": (d, id) => { const t = d.addSet.tags ?? []; d.addSet.tags = t.includes(id) ? t.filter((x) => x !== id) : [...t, id]; },
  "add-save": (d) => save(d, { ...readLine(d.add, S.house), ...d.addSet }),
  "add-from-box": (d) => { const read = readLine(d.q, S.house); d.q = ""; save(d, read); },
  cody: (d, what) => { const [kind, id] = (d.sheet ?? "").split(":"); d.sheetFrom = kind === "chore" ? Number(id) : null; d.said = what || null; openSheet(d, "cody"); },
  say: (d, what) => { d.said = what; d.q = ""; if (!d.sheet?.startsWith("cody")) openSheet(d, "cody"); },
  close: (d) => Object.assign(d, { sheet: null, trail: [] }),
  back: (d) => { d.sheet = d.trail.pop() ?? null; },
  done: (d, id) => finish(Number(id), d),
  start: (d, id) => { S.running = { id: Number(id), at: Date.now() }; d.sheet = null; d.trail = []; say(`Started. ${other(S.me).name} can join you.`); },
  stop: () => { S.running = null; },
  take: (d, id) => { const i = find(S.house, Number(id)); keep(); i.who = S.me; say(`"${i.title}" is yours.`, true); },
  "take-once": (d, id) => { const i = find(S.house, Number(id)); keep(); S.house.ask = { chore: i.id, from: other(S.me).id, to: S.me, state: "taken" }; say(`"${i.title}" is yours this time.`, true); },
  hand: (d, id) => { S.asked.add(Number(id)); say(`Asked ${other(S.me).name}. It stays yours until they say yes.`); },
  ask: (d, answer) => { const i = find(S.house, S.house.ask.chore); keep(); S.house.ask = answer === "taken" ? { ...S.house.ask, state: "taken" } : null; say(answer === "taken" ? `"${i.title}" is yours this time.` : `Told ${other(S.me).name} not this time.`, true); },
  "not-new": () => { S.isNew = false; },
  "offer-no": () => { keep(); S.house.offer = null; say("I won't offer that one again.", true); },
  owner: (d, id) => { const a = areaOf(S.house, Number(id)); keep(); a.owner = other(a.owner).id; say(`${a.name} is ${person(a.owner).name}'s now.`, true); },
  tag: (d, rest) => { const [id, t] = rest.split(":"); const i = find(S.house, Number(id)); i.tags = i.tags.includes(t) ? i.tags.filter((x) => x !== t) : [...i.tags, t]; },
  step: (d, rest) => { const [id, n] = rest.split(":"); const s = find(S.house, Number(id)).steps[Number(n)]; s.done = !s.done; },
  remove: (d, id) => { const i = find(S.house, Number(id)); keep(); S.house.items = S.house.items.filter((x) => x !== i); if (d.sheet !== "check") d.sheet = d.trail.pop() ?? null; say(`Removed "${i.title}".`, true); },
  undo: () => { if (S.before) { S.house = S.before; S.before = null; S.toast = null; S.just.clear(); S.justWho.clear(); S.justOrder.clear(); } },
  view: (d, id) => { d.view = id; d.find = ""; d.f = { ...[...VIEWS, ...S.views].find((v) => v.id === id).v }; top(d, "list"); },
  cview: (d, id) => { const v = listViews().find((x) => x.id === id); Object.assign(d, { cview: id, f: { ...(v.v ?? {}) }, q: "", sheet: null, trail: [] }); },
  "save-view": (d) => {
    const id = `own${S.views.length + 1}`;
    const bits = [d.f.who === "me" ? "Mine" : d.f.who === "other" ? other(S.me).name : d.f.who === "none" ? "Nobody's" : "", d.f.area && d.f.area !== "all" ? areaOf(S.house, Number(d.f.area)).name : "", d.f.when === "week" ? "this week" : d.f.when === "late" ? "late" : d.f.when === "now" ? "tonight" : "", { quick: "quickest", area: "by area", last: "longest since", who: "by person", name: "A to Z" }[d.f.sort] ?? ""].filter(Boolean);
    S.views.push({ id, name: bits.join(", ").replace(/^./, (c) => c.toUpperCase()) || "My view", v: { ...d.f } });
    d.view = id; d.cview = id;
    say("Saved. It sits with your other views.");
  },
  sort: (d, key) => { d.f = { ...d.f, sort: key }; },
  "clear-q": (d) => { d.q = ""; },
  soon: (d, what) => say(`${what}: the same as today. This mock doesn't draw it.`),
};
function openSheet(d, to) {
  if (d.sheet && d.sheet !== to) d.trail.push(d.sheet);
  d.sheet = to;
}
const keep = () => { S.before = structuredClone(S.house); };
let toastTimer;
function say(text, undo = false) {
  S.toast = { text, undo };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { S.toast = null; draw(); }, 5000);
}
function finish(id, d) {
  const i = find(S.house, id);
  const held = holdsUp(S.house, i).filter((x) => waitingFor(S.house, x)?.id === id);
  keep();
  S.justOrder.set(id, S.order(i));
  S.justWho.set(id, whoOf(S.house, i) ?? S.me);
  S.just.add(id);
  if (i.kind === "task") i.done = S.me;
  else i.ago = 0;
  for (const s of i.steps) s.done = false;
  if (S.house.ask?.chore === id) S.house.ask = null;
  if (S.running?.id === id) S.running = null;
  if (d.sheet === `chore:${id}`) d.sheet = d.trail.pop() ?? null;
  const next = i.kind === "chore" ? ` Next ${dueLabel(dueOf(i))}.` : "";
  const free = held[0] ? ` "${held[0].title}" can start.` : "";
  say(`Did "${i.title}".${free || next}`, true);
  setTimeout(() => { S.just.delete(id); S.justWho.delete(id); S.justOrder.delete(id); draw(); }, 1600);
}
function save(d, read) {
  if (!read.title) return;
  keep();
  const task = read.every === "once";
  const item = { id: S.house.nextId++, title: read.title, kind: task ? "task" : "chore", every: read.every, area: read.area ? Number(read.area) : null, min: read.min ? Number(read.min) : undefined, energy: read.energy ?? "medium", tags: read.tags ?? [], steps: [], ago: null };
  if (read.weekday !== undefined) item.weekday = read.weekday;
  if (read.who) item.who = Number(read.who);
  if (read.plan) item.plan = Number(read.plan);
  if (task) Object.assign(item, { due: read.due === "" || read.due === undefined ? undefined : Number(read.due), added: 0 });
  S.house.items.push(item);
  Object.assign(d, { sheet: null, trail: [] });
  const who = whoOf(S.house, item);
  say(`Added "${item.title}" for ${who ? person(who).name : "either of you"}, ${task && item.due === undefined ? "with no due day" : dueLabel(dueOf(item))}.`, true);
}
function set(d, path, value) {
  const [what, a, b] = path.split(".");
  if (what === "f") { d.f = { ...d.f, [a]: value }; return; }
  const every = (v) => (v.startsWith("day") ? { every: "weekly", weekday: Number(v.slice(3)) } : { every: /^\d+$/.test(v) ? Number(v) : v, weekday: undefined });
  if (what === "add") {
    d.addSet = { ...d.addSet, ...(a === "every" ? every(value) : { [a]: value === "" ? undefined : a === "due" ? Number(value) : value }) };
    return;
  }
  const i = find(S.house, Number(a));
  keep();
  if (b === "every") Object.assign(i, every(value), { kind: value === "once" ? "task" : "chore" });
  else if (["who", "area", "min", "due", "plan"].includes(b)) i[b] = value === "" ? undefined : Number(value);
  else if (b === "energy") i.energy = value;
  if (b === "area" && value === "") i.area = null;
  say("Saved.", true);
}
const focusOn = (id) => setTimeout(() => document.getElementById(id)?.focus({ preventScroll: true }), 30);
const top = (d, key) => setTimeout(() => document.querySelector(`#dev-${d.key} [data-scroll="${key}"]`)?.scrollTo(0, 0), 0);
const deviceOf = (el) => D[el.closest(".dev")?.id.slice(4)];

document.addEventListener("click", (e) => {
  const show = e.target.closest("[data-show]");
  if (show) {
    P.show = show.dataset.show;
    P.panel = false;
    try {
      history.replaceState(null, "", `#${{ a: "days", b: "side-by-side", c: "one-list", compare: "compare" }[P.show]}`);
    } catch {
      // A page inside another page may not be allowed to change its address.
    }
    draw();
    scrollTo(0, 0);
    return;
  }
  const pick = e.target.closest("[data-look-pick]");
  if (pick) {
    const same = S.look === pick.dataset.lookPick;
    S.look = pick.dataset.lookPick;
    if (same) S.light = dark() ? "light" : "dark";
    const { name, modes } = LOOKS[S.look];
    S.toast = { text: `${name}, ${modes[mode()].toLowerCase()}. Tap it again for ${modes[dark() ? "light" : "dark"].toLowerCase()}.` };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { S.toast = null; draw(); }, 2600);
    draw();
    return;
  }
  const flip = e.target.closest("[data-switch]");
  if (flip) {
    const [k, v] = flip.dataset.switch.split(":");
    if (k === "wide") P.wide = v === "1";
    else if (k === "me") S.me = Number(v);
    else if (k === "points" || k === "isNew") S[k] = v === "1";
    else S[k] = v;
    draw();
    return;
  }
  if (e.target.closest("[data-panel]")) { P.panel = !P.panel; draw(); fit(); return; }
  if (e.target.closest("[data-reset]")) { S.house = newHouse(); S.asked.clear(); S.running = null; S.views = []; S.just.clear(); say("Back to the start."); draw(); return; }
  if (e.target.closest("[data-finish]")) {
    for (const i of nowFor(S.house, S.me)) Object.assign(i, i.kind === "task" ? { done: S.me } : { ago: 0 });
    if (S.house.ask) S.house.ask = null;
    P.panel = false;
    say("Everything of yours is done. Start over brings it back.");
    draw(); fit();
    return;
  }
  const el = e.target.closest("[data-do]");
  const d = el && deviceOf(el);
  if (!d) return;
  const [name, ...rest] = el.dataset.do.split(":");
  DO[name]?.(d, rest.join(":"));
  draw();
});
document.addEventListener("change", (e) => {
  const d = deviceOf(e.target);
  if (d && e.target.dataset.set) { set(d, e.target.dataset.set, e.target.value); draw(); }
});
document.addEventListener("input", (e) => {
  const d = deviceOf(e.target);
  if (!d || !e.target.dataset.type) return;
  if (e.target.dataset.type === "tellText") d.tell.text = e.target.value;
  else d[e.target.dataset.type] = e.target.value;
  draw();
});
document.addEventListener("keydown", (e) => {
  const d = deviceOf(e.target);
  if (e.key === "Escape") { for (const x of Object.values(D)) x.sheet = null; draw(); }
  if (d && e.key === "Enter" && !e.shiftKey && e.target.dataset.type === "add" && d.add.trim()) { e.preventDefault(); DO["add-save"](d); draw(); }
});
function tick() {
  const c = document.querySelector("[data-clock]");
  if (!c || !S.running) return;
  const s = Math.floor((Date.now() - S.running.at) / 1000);
  c.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
setInterval(tick, 1000);
let resizing;
addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(fit, 80); });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", draw);
new MutationObserver(draw).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
const at = { "#days": "a", "#side-by-side": "b", "#one-list": "c", "#compare": "compare" };
const go = () => { P.show = at[location.hash] ?? P.show; draw(); };
addEventListener("hashchange", go);
go();
export { NAMES };
