// The small parts every page uses, and the one function that puts a page on screen.

import { checkFor, doneFor, edgeFor, sheetEdgeFor } from "../../themes/pnw/src/art.js";
import { areaOf, askingSunday, calendar, dayName, dueOf, eventsOn, find, lasts, person, planOf, reasonFor, stateOf, timeOf, waitingFor, whoOf } from "./model.js";
import { mine, S } from "./state.js";

export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/**
 * Changes `parent` to match `html` and leaves alone what is already right, so a
 * scene keeps moving and a box you are typing in keeps its place.
 */
export function morph(parent, html) {
  const box = document.createElement("template");
  box.innerHTML = html;
  sync(parent, box.content);
}
function sync(from, to) {
  const old = new Map();
  for (const n of from.childNodes) if (n.dataset?.key) old.set(n.dataset.key, n);
  let here = from.firstChild;
  for (const want of [...to.childNodes]) {
    let node = want.dataset?.key ? old.get(want.dataset.key) : null;
    if (!node && here && !here.dataset?.key && !want.dataset?.key && here.nodeName === want.nodeName) node = here;
    if (!node) { from.insertBefore(want, here); continue; }
    if (node !== here) from.insertBefore(node, here);
    here = node.nextSibling;
    if (node.nodeType === 3) { if (node.data !== want.data) node.data = want.data; continue; }
    if (node.nodeType !== 1) continue;
    for (const { name } of [...node.attributes]) if (!want.hasAttribute(name) && !name.startsWith("data-live")) node.removeAttribute(name);
    for (const { name, value } of want.attributes) if (node.getAttribute(name) !== value) node.setAttribute(name, value);
    if (want.dataset.keep !== undefined) { if (node.dataset.kept !== want.dataset.keep) { node.innerHTML = want.innerHTML; } node.setAttribute("data-kept", want.dataset.keep); continue; }
    if (node.nodeName === "SELECT") { if (node.innerHTML !== want.innerHTML) node.innerHTML = want.innerHTML; node.value = want.querySelector("[selected]")?.value ?? want.value; continue; }
    if (node.nodeName === "INPUT" || node.nodeName === "TEXTAREA") { const v = want.nodeName === "INPUT" ? want.getAttribute("value") : want.textContent; if (v !== null && node.value !== v) node.value = v; if (node.nodeName === "TEXTAREA") continue; }
    sync(node, want);
  }
  while (here) { const next = here.nextSibling; here.remove(); here = next; }
}

const PATHS = {
  today: "M4 6h10M4 11h7M3 16.500q3-2.500 6 0t6 0 6 0", list: "M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01", add: "M12 5v14M5 12h14", house: "M4 11.500 12 5l8 6.500M6.500 10v9h11v-9", cody: "M5 6.500h14v9.500h-8l-4 3.500V16H5z",
  month: "M5 6.500h14v13H5zM5 10.500h14M9 4.500v3.500M15 4.500v3.500", down: "m7 10 5 5 5-5", right: "m10 7 5 5-5 5", left: "m14 7-5 5 5 5", close: "M7 7l10 10M17 7 7 17", up: "M12 18V7M7.500 11 12 6.500 16.500 11", search: "M10.500 5.500a5 5 0 1 0 0 10 5 5 0 0 0 0-10M14.500 14.500 19 19", filter: "M4 7h16M7 12h10M10 17h4", mic: "M12 4.500a2.500 2.500 0 0 1 2.500 2.500v4a2.500 2.500 0 0 1-5 0V7A2.500 2.500 0 0 1 12 4.500M6.500 11a5.500 5.500 0 0 0 11 0M12 16.500V20", send: "M12 19V6M6.500 11.500 12 6l5.500 5.500", minus: "M6 12h12", rows: "M5 7h14M5 12h14M5 17h9", pause: "M9 6v12M15 6v12", tick: "m6 12.500 4 4 8-9", play: "M9 6.500v11l8-5.500z", full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", grip: "M9 7h.01M9 12h.01M9 17h.01M15 7h.01M15 12h.01M15 17h.01",
};
export const ic = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

export const face = (id, small) => {
  const p = person(id);
  return p ? `<i class="face${small ? " s" : ""}" style="background:${p.color}" title="${p.name}">${p.name[0]}</i>` : `<i class="face none${small ? " s" : ""}" title="Nobody yet">?</i>`;
};
export const btn = (go, text, cls = "") => `<button class="btn ${cls}" data-do="${go}">${text}</button>`;
export const edge = () => edgeFor[S.theme]();

const placeOf = (i) => planOf(i.plan)?.title ?? areaOf(S.house, i.area)?.name ?? "";
const plain = (i) => (dueOf(i) < 0 && !i.flexible ? `Since ${dayName(dueOf(i))}` : "");

/** The quiet line under a name, only when there is something to say. */
function noteFor(i, how) {
  const held = waitingFor(S.house, i);
  if (held) return `After "${esc(held.title)}"`;
  const said = [];
  if (i.turns && whoOf(S.house, i) === S.me && !i.doneNow) said.push("Your turn");
  if (i.either) said.push("Whoever gets to it");
  if (how.tonight && !i.doneNow) {
    const [n, why] = reasonFor(S.house, i);
    if (S.house.tonight[S.me]?.pulled.includes(i.id)) said.push(S.house.ask?.chore === i.id ? `For ${person(S.house.ask.from).name}` : "You added it");
    else if (n > 0 && n < 3) said.push(esc(why));
    if (i.plan) said.push(planOf(i.plan).title);
  } else if (how.since && plain(i)) said.push(askingSunday(i) ? "Cody asks on Sunday" : plain(i));
  if (how.place && placeOf(i)) said.push(placeOf(i));
  if (i.made && how.made) said.push("New from Cody");
  return said.join(", ");
}

/**
 * One chore or task. `how` says what else the row shows: `tonight` its reason, `who` a
 * face, `take` a button for something nobody has, `up` a button that adds it to tonight.
 */
export function row(i, how = {}) {
  const done = Boolean(i.doneNow) || stateOf(S.house, i) === "done";
  const just = S.just === i.id;
  const note = noteFor(i, how);
  const who = whoOf(S.house, i);
  const right = [
    how.column ? `<span class="place">${esc(placeOf(i))}</span>` : "",
    how.last && (how.column || i.ago !== undefined) ? `<span class="last">${i.ago === undefined ? "" : i.ago === 0 ? "today" : i.ago === 1 ? "yesterday" : `${i.ago} days ago`}</span>` : "",
    how.day ? `<span class="when">${how.day}</span>` : "",
    how.minutes !== false ? `<span class="min">${i.min ?? 10} min</span>` : "",
    how.who ? face(who, true) : "",
    how.take ? `<button class="take" data-do="take:${i.id}">I'll take it</button>` : "",
    how.up ? `<button class="take" data-do="pull:${i.id}" aria-label="Add ${esc(i.title)} to tonight">${ic("up")}<span>Tonight</span></button>` : "",
  ].join("");
  return `<div class="row${done ? " done" : ""}${just ? " just" : ""}${waitingFor(S.house, i) ? " held" : ""}" data-key="r${i.id}" data-item="${i.id}">
<button class="ck" data-do="done:${i.id}" aria-label="${done ? "Not done after all" : "Done"}: ${esc(i.title)}" aria-pressed="${done}">${checkFor[S.theme]}</button>
<button class="nm" data-do="chore:${i.id}"${S.wide ? ` data-drag="${i.id}"` : ""}><span class="t">${esc(i.title)}</span>${note ? `<span class="nt">${note}</span>` : ""}</button>
<span class="rt">${right}</span>${just ? `<span class="moment" aria-hidden="true">${doneFor[S.theme]}</span>` : ""}</div>`;
}

export const eventLine = (e, full) => {
  const clash = S.house.noCalendar ? null : eventsOn(e.day).find((o) => o.id !== e.id && o.at && e.at && o.at < e.to && e.at < o.to);
  return `<span class="ev" data-event="${e.id}"><b style="--cal:${calendar(e.cal).color}">${timeOf(e) || (e.label ? "" : "All day")}</b> <span>${esc(e.title)}</span>${clash && e.at > clash.at ? ` <em class="warn">same time</em>` : ""}${full && e.where ? ` <em>${esc(e.where)}</em>` : ""}</span>`;
};
export const events = (day) => (S.house.noCalendar ? [] : eventsOn(day)).filter((e) => day !== 0 || e.to > "17:40");

export const heading = (text, right = "", cls = "") => `<div class="head ${cls}"><h2>${text}</h2><i class="lead" aria-hidden="true"></i>${right}</div>`;

/** A sheet on a phone, a panel at the side on a computer. */
export const sheet = (title, body, { cls = "", under = "", foot = "" } = {}) => `<div class="scrim" data-do="close" data-key="scrim"></div>
<div class="sheet ${cls}" role="dialog" aria-label="${esc(title)}" data-key="sheet-${S.sheet?.kind}">${sheetEdgeFor[S.theme]()}
<header><div><h1>${title}</h1>${under ? `<p>${under}</p>` : ""}</div><button class="icon" data-do="close" aria-label="Close">${ic("close")}</button></header>
<div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ""}</div>`;

/** How far a plan is: a trail up a hill, a chart's scale bar, or a boat on its route. */
export function progress(done, all) {
  const t = all ? done / all : 0;
  const art = {
    wonderland: `<svg viewBox="0 0 200 26" preserveAspectRatio="none"><defs><clipPath id="pg"><rect width="${200 * t}" height="26"/></clipPath></defs><path id="hill" d="M0 25 24 19l16 3 28-10 14 3 26-8 18 5 30-11 20 6 24-5V26H0z" fill="var(--sunk)"/><path d="M0 25 24 19l16 3 28-10 14 3 26-8 18 5 30-11 20 6 24-5V26H0z" fill="var(--accent)" clip-path="url(#pg)"/></svg>`,
    "haro-strait": `<svg viewBox="0 0 200 14" preserveAspectRatio="none">${Array.from({ length: all }, (_, k) => `<rect x="${(200 / all) * k}" y="${k % 2 ? 7 : 1}" width="${200 / all}" height="6" fill="var(--${k < done ? "mark" : "soft"})" opacity="${k < done ? 1 : 0.4}"/>`).join("")}<path d="M0 1H200V13H0z" fill="none" stroke="var(--soft)" stroke-width="1"/></svg>`,
    "rich-passage": `<svg viewBox="0 0 200 16" preserveAspectRatio="none"><path d="M4 12H196" stroke="var(--soft)" stroke-width="2" stroke-dasharray="6 5"/><path d="M4 12H${4 + 192 * t}" stroke="var(--sun)" stroke-width="3"/></svg><i class="stop"></i><i class="stop end"></i>`,
  }[S.theme];
  return `<div class="progress" role="img" aria-label="${done} of ${all} done">${art}</div>`;
}
export const stepper = (go, value, text) => `<span class="step"><button data-do="${go}:-5" aria-label="Less">${ic("minus")}</button><output>${text ?? lasts(value)}</output><button data-do="${go}:5" aria-label="More">${ic("add")}</button></span>`;
export const choice = (name, options, on) => `<div class="choice" role="group">${options.map(([v, t]) => `<button data-do="${name}:${v}" aria-pressed="${String(on) === String(v)}">${t}</button>`).join("")}</div>`;
/** A computer has room for more, so each person keeps one choice for each. */
export const rowsShow = () => (S.wide ? mine().wideRows : mine().rows);
export const item = (id) => find(S.house, Number(id));
