// Pieces all three directions share: rows, sheets, the add box, the full list.
// Each returns a string of HTML. Nothing here keeps state. `d` is one device on
// the page, and `S` is the household they all share.

import {
  areaMinutes, areaOf, byDue, calendar, clashOf, dayName, dueLabel, dueOf, eventsOn, everyLabel, find, groupOf, healthOf,
  holdsUp, isLate, lastLabel, lasts, minutes, monthDay, nowFor, onDay, other, person, pick, planLeft, planOf, planTasks,
  pointsOf, readLine, roundWeek, shortDay, sinceLabel, spanOf, split, stateOf, tagOf, timeOf, upForGrabs, waitingFor, whoOf,
} from "./model.js";
import { AREAS, BRIEF, EVENTS, PEOPLE, PLANS, TAGS, TOLD } from "./household.js";
import { marker, strip } from "./art.js";
import { reflection, splitLine } from "./week.js";
import { S } from "./state.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const PATHS = {
  days: "M4 6h16M4 11h16M4 16h10M4 21h7",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  house: "M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  lanes: "M4 4h7v16H4zM13 4h7v16h-7z",
  week: "M5 6h14v14H5zM5 10h14M9 3v4M15 3v4",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  down: "M6 9l6 6 6-6",
  forward: "M9 5l7 7-7 7",
  check: "M5 12.5 9.5 17 19 7.5",
  menu: "M4 7h16M4 12h16M4 17h16",
  mic: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6",
  attach: "M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10 17.5a2 2 0 0 1-3-3l7.5-7.5",
  send: "M12 19V5M6 11l6-6 6 6",
  find: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20",
  clock: "M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4",
  dice: "M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8.5 8.5h.01M12 12h.01M15.5 15.5h.01",
  spark: "M12 3c.7 4.6 3.4 7.3 8 8-4.6.7-7.3 3.4-8 8-.7-4.6-3.4-7.3-8-8 4.6-.7 7.3-3.4 8-8z",
};
export const icon = (name, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${name === "spark" ? "currentColor" : "none"}" stroke="currentColor" stroke-width="${name === "spark" ? 0 : 1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

export const face = (id, size = "") => {
  const p = person(id);
  return p
    ? `<span class="face ${size}" style="background:${p.color}" title="${p.name}">${p.name[0]}</span>`
    : `<span class="face nobody ${size}" title="Nobody yet">?</span>`;
};
const check = (i) =>
  `<button class="check" data-do="done:${i.id}" aria-label="Mark &quot;${esc(i.title)}&quot; done"><span>${icon("check", 18)}</span></button>`;
const pts = (i) => (S.points ? `<b class="pts">+${pointsOf(i)}</b>` : "");

/**
 * What a row says besides its name: only what is out of the ordinary. `quiet` is
 * for the other person's list. It leaves out how long a chore has waited, because
 * the Family page never shows that (DECISIONS.md, 2026-12-08).
 */
export function factOf(i, { day = false, place = false, due = false, short = false, quiet = false, brief = false } = {}) {
  const out = [];
  const wait = waitingFor(S.house, i);
  if (wait) out.push(`after "${esc(wait.title)}"`);
  else if (isLate(i) && !quiet) out.push(`<b class="late">${sinceLabel(dueOf(i))}</b>`);
  else if (due && dueOf(i) !== 0) out.push(dueLabel(dueOf(i)));
  if (place) out.push(esc(planOf(i.plan)?.title ?? areaOf(S.house, i.area)?.name ?? ""));
  else if (i.plan && !day) out.push(esc(planOf(i.plan).title));
  if (i.made && !wait) out.push(`<span class="made">new from Cody</span>`);
  // Half a phone is narrow, so the minutes give way to the other two.
  if (i.min && !wait && !brief && !(short && out.length > 1)) out.push(`${i.min} min`);
  return out.filter(Boolean).join(", ");
}

/** One chore or task, on one line when its name lets it. */
export function row(i, o = {}) {
  const fresh = S.just.has(i.id);
  const wait = !fresh && waitingFor(S.house, i);
  const run = S.running?.id === i.id;
  return `<li class="row ${fresh || stateOf(S.house, i) === "done" ? "is-done" : ""} ${fresh ? "just" : ""} ${wait ? "is-waiting" : ""}" data-item="chore">
    ${fresh ? `<span class="check on"><span>${icon("check", 18)}</span></span>` : check(i)}
    <button class="row-main" data-do="chore:${i.id}">
      <span class="name">${esc(i.title)}</span>
      <span class="fact">${run ? '<b class="running">Started</b> ' : ""}${factOf(i, o)}${pts(i)}</span>
    </button>
    ${o.take ? `<button class="small-button" data-do="take:${i.id}">I'll take it</button>` : ""}
    ${o.who ? face(whoOf(S.house, i)) : ""}
  </li>`;
}
export const eventRow = (e) => {
  const clash = clashOf(e);
  return `<li class="row event" data-item="event"><button class="row-main" data-do="event:${e.id}">
    <span class="when" style="--cal:${calendar(e.cal).color}">${e.at ? timeOf(e) : "All day"}</span>
    <span class="name">${esc(e.title)}</span>${clash ? `<span class="fact clash">overlaps ${esc(clash.title)}</span>` : ""}
  </button></li>`;
};
/** Events as one run of text, such as "3:40 Dentist, 4:00 Parent and teacher chat (overlap)". */
export function eventText(day, list = eventsOn(day)) {
  const parts = list.map((e) => `<span data-item="event"><b class="time" style="--cal:${calendar(e.cal).color}">${e.at ? timeOf(e) : ""}</b>${esc(e.title)}</span>`);
  const clash = list.some(clashOf);
  return parts.join(", ") + (clash ? ' <em class="clash">at the same time</em>' : "");
}
export const names = (items, max = 9) => {
  const some = items.slice(0, max).map((i) => `<span data-item="chore">${esc(i.title)}</span>`);
  return some.join(", ") + (items.length > max ? `, and ${items.length - max} more` : "");
};
export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function askLine() {
  const a = S.house.ask;
  if (a?.state !== "asked" || a.to !== S.me) return "";
  const i = find(S.house, a.chore);
  return `<div class="line ask" data-item="ask"><button class="line-main" data-do="chore:${i.id}"><b>${person(a.from).name} asks:</b> can you do ${esc(i.title.charAt(0).toLowerCase() + i.title.slice(1))}?</button>
    <button class="small-button" data-do="ask:taken">Take it</button><button class="small-button quiet" data-do="ask:no">No</button></div>`;
}
export function runningLine() {
  if (!S.running) return "";
  const i = find(S.house, S.running.id);
  return `<div class="line running-line"><span class="line-main"><b class="clock" data-clock>0:00</b> ${esc(i.title)}</span>
    <button class="small-button" data-do="done:${i.id}">Done</button><button class="small-button quiet" data-do="stop">Stop</button></div>`;
}
/** For someone new. It is one line and not a card, so their chores still come first. */
export const newLine = () =>
  S.isNew
    ? `<div class="line offer"><span class="line-main"><b>New here?</b> Tell Cody about the house, and it writes the chores.</span><button class="small-button cody" data-do="tell">${icon("spark", 14)}Tell Cody</button><button class="small-button quiet" data-do="not-new">Hide</button></div>`
    : "";
/** Rows, with a line under the minimum. Everything below it can wait. */
export function withMinimum(items, draw) {
  const last = items.findLastIndex((i) => i.tags.includes("min"));
  return items.map((i, n) => draw(i) + (n === last && n < items.length - 1 ? `<li class="cut"><span>The rest can wait</span></li>` : "")).join("");
}
export function offerLine() {
  if (!S.house.offer) return "";
  const e = EVENTS.find((x) => x.id === S.house.offer.event);
  return `<div class="line offer" data-item="offer"><span class="line-main"><b>${esc(e.title)}</b>, ${monthDay(e.day)}. Shall I list what to do before it?</span>
    <button class="small-button cody" data-do="cody:plan">${icon("spark", 14)}Yes</button><button class="small-button quiet" data-do="offer-no">No</button></div>`;
}
export function planLine(p) {
  const left = planLeft(S.house, p.id);
  const ready = left.filter((i) => ["now", "ready"].includes(stateOf(S.house, i)));
  return `<button class="line plan-line" data-do="plan:${p.id}" data-item="plan"><span class="plan-days"><b>${p.on}</b> days</span>
    <span class="line-main"><b>${esc(p.title)}</b><small>${left.length} left, ${ready.length} to do now: ${esc(ready.slice(0, 3).map((i) => i.title).join(", "))}</small></span>${icon("forward", 16)}</button>`;
}

// ------------------------------------------------------------ the list

export const VIEWS = [
  { id: "all", name: "All", v: {} },
  { id: "mine", name: "Mine", v: { who: "me" } },
  { id: "late", name: "Late", v: { when: "late" } },
  ...[...PLANS].reverse().map((p) => ({ id: `plan${p.id}`, name: p.title, v: { plan: p.id } })),
  { id: "quick", name: "Under 10 min", v: { max: 9, sort: "quick" } },
  { id: "low", name: "Low energy", v: { energy: "low" } },
  { id: "nobody", name: "Nobody's yet", v: { who: "none" } },
  { id: "made", name: "From Cody", v: { made: "unchecked" } },
];
const option = (value, label, now) => `<option value="${value}" ${String(value) === String(now) ? "selected" : ""}>${esc(label)}</option>`;
export function pickerChip(d, key, options, off) {
  const now = d.f[key] ?? off;
  const on = String(now) !== String(off);
  const label = options.find(([v]) => String(v) === String(now))?.[1] ?? options[0][1];
  return `<label class="chip ${on ? "on" : ""}"><span>${esc(label)}${icon("down", 14)}</span><select data-set="f.${key}" aria-label="${key}">${options.map(([v, l]) => option(v, l, now)).join("")}</select></label>`;
}
export const SORTS = () => [
  ["due", "Due first"], ["quick", "Quickest first"], ["area", "By area"], ["who", "By person"], ["name", "A to Z"], ["last", "Longest since done"],
  ...(S.points ? [["points", "Most points"]] : []),
];
export function filterChips(d) {
  const me = person(S.me).name;
  return [
    pickerChip(d, "who", [["all", "Anyone"], ["me", me], ["other", other(S.me).name], ["none", "Nobody yet"]], "all"),
    pickerChip(d, "when", [["any", "Any day"], ["now", "By tonight"], ["late", "Late"], ["week", "Next 7 days"], ["done", "Done"]], "any"),
    pickerChip(d, "area", [["all", "Any area"], ...S.house.areas.map((a) => [a.id, a.name])], "all"),
    pickerChip(d, "plan", [["all", "Any plan"], ["none", "Not in a plan"], ...PLANS.map((p) => [p.id, p.title])], "all"),
    pickerChip(d, "tag", [["all", "Any tag"], ...TAGS.map((t) => [t.id, t.name])], "all"),
    pickerChip(d, "energy", [["all", "Any energy"], ["low", "Low energy"], ["medium", "Medium energy"], ["high", "High energy"]], "all"),
    pickerChip(d, "made", [["all", "Made by anyone"], ["unchecked", "New from Cody"]], "all"),
    pickerChip(d, "kind", [["all", "Chores and tasks"], ["chore", "Chores"], ["task", "Tasks"]], "all"),
  ].join("");
}
export function grouped(view, rows, o = {}) {
  let last = null;
  const out = [];
  for (const i of rows) {
    const g = groupOf(S.house, view, i);
    if (g !== last && g !== null) {
      const own = rows.filter((x) => groupOf(S.house, view, x) === g);
      out.push(`<li class="group"><b>${esc(g)}</b><span>${own.length}${view.when === "now" ? `, ${lasts(minutes(own))}` : ""}</span></li>`);
      last = g;
    }
    out.push(row(i, { place: (view.sort ?? "due") !== "area", who: view.sort !== "who", due: (view.sort ?? "due") !== "due", ...o }));
  }
  return out.join("");
}
/** The full list on a phone: saved views, then filters, then rows. */
export const searchBox = (d) =>
  `<div class="search">${icon("find", 20)}<input id="find-${d.key}" data-type="find" value="${esc(d.find ?? "")}" placeholder="Find a chore, a person or a day" aria-label="Find">${d.find ? `<button class="icon" data-do="clear-find" aria-label="Clear">${icon("close", 18)}</button>` : ""}</div>`;
export function listPhone(d) {
  const rows = pick(S.house, d.find?.trim() ? { ...d.f, q: d.find } : d.f, S.me);
  const views = [...VIEWS, ...S.views];
  const active = views.find((v) => v.id === d.view);
  const changed = active && !same(active.v, d.f);
  return `<div class="tabs" data-scroll="views">${views
    .map((v) => `<button class="${d.view === v.id ? "on" : ""}" data-do="view:${v.id}">${esc(v.name)} <small>${pick(S.house, v.v, S.me).length}</small></button>`)
    .join("")}${changed ? `<button class="save" data-do="save-view">${icon("plus", 16)}Save this view</button>` : ""}</div>
    <div class="chips" data-scroll="chips">${pickerChip(d, "sort", SORTS(), "due")}${filterChips(d)}</div>
    <ul class="rows">${grouped(d.f, rows)}</ul>
    ${rows.length ? "" : `<p class="none">Nothing matches. <button class="link" data-do="view:all">Show everything</button></p>`}`;
}
export const same = (a, b) => {
  const clean = (v) => JSON.stringify(Object.entries(v).filter(([k, x]) => x && x !== "all" && x !== "any" && !(k === "sort" && x === "due") && !(k === "q")).sort());
  return clean(a) === clean(b);
};
/** The same list on a computer: every field in a column, and a heading to sort by. */
export function table(d, view = d.f, rows = pick(S.house, view, S.me)) {
  const head = (key, label, cls = "") => `<th class="${cls}" ${(view.sort ?? "due") === key ? 'aria-sort="ascending"' : ""}><button data-do="sort:${key}">${label}</button></th>`;
  let last = null;
  return `<table class="table"><thead><tr><th></th>${head("name", "What")}${head("who", "Who")}${head("area", "Area or plan")}<th>How often</th>${head("due", "Due")}${head("quick", "Takes", "num")}${head("last", "Last done")}<th>Tags</th>${S.points ? head("points", "Points", "num") : ""}</tr></thead><tbody>${rows
    .map((i) => {
      const g = groupOf(S.house, view, i);
      const top = g !== last && g !== null ? `<tr class="group"><td colspan="10"><b>${esc(g)}</b></td></tr>` : "";
      last = g;
      const wait = waitingFor(S.house, i);
      return `${top}<tr class="${S.just.has(i.id) ? "is-done just" : ""} ${wait ? "is-waiting" : ""}" data-item="chore"><td>${check(i)}</td><td><button class="cell-name name" data-do="chore:${i.id}">${esc(i.title)}</button></td><td>${face(whoOf(S.house, i), "sm")}<span class="who-name"> ${esc(person(whoOf(S.house, i))?.name ?? "Nobody yet")}</span></td><td>${esc(planOf(i.plan)?.title ?? areaOf(S.house, i.area)?.name ?? "")}</td><td>${everyLabel(i)}</td><td>${wait ? `after "${esc(wait.title)}"` : isLate(i) ? `<span class="late">${sinceLabel(dueOf(i))}</span>` : dueLabel(dueOf(i))}</td><td class="num">${i.min ? `${i.min} min` : ""}</td><td>${lastLabel(i)}</td><td>${i.tags.map((t) => `<span class="dot" style="--c:${tagOf(t).color}"></span>${esc(tagOf(t).name)}`).join(" ")}</td>${S.points ? `<td class="num">${pointsOf(i)}</td>` : ""}</tr>`;
    })
    .join("")}</tbody></table>`;
}
export const listWide = (d) => {
  const views = [...VIEWS, ...S.views];
  const active = views.find((v) => v.id === d.view);
  return `<div class="toolbar">${searchBox(d)}<div class="tabs">${views.map((v) => `<button class="${d.view === v.id ? "on" : ""}" data-do="view:${v.id}">${esc(v.name)} <small>${pick(S.house, v.v, S.me).length}</small></button>`).join("")}${active && !same(active.v, d.f) ? `<button class="save" data-do="save-view">${icon("plus", 16)}Save this view</button>` : ""}</div>
    <div class="chips">${filterChips(d)}</div></div>${table(d, d.f, pick(S.house, d.find?.trim() ? { ...d.f, q: d.find } : d.f, S.me))}`;
};

// ------------------------------------------------------------ the split

export function splitBar(o = {}) {
  const parts = split(S.house);
  return `<div class="split" data-item="split" role="img" aria-label="${parts.map((p) => `${person(p.id).name} ${p.percent}%`).join(", ")} of the week's chore time">${parts
    .map((p) => `<span style="width:${p.percent}%;background:${person(p.id).color}">${o.labels ? `${person(p.id).name} ${p.percent}%` : ""}</span>`)
    .join("")}</div>`;
}
export const splitRows = () =>
  `<ul class="facts">${split(S.house).map((p) => `<li>${face(p.id, "sm")}<b>${person(p.id).name}</b><span>${roundWeek(p.minutes)} a week</span><b class="num">${p.percent}%</b></li>`).join("")}</ul>`;
export const areaRows = () =>
  `<ul class="areas">${S.house.areas
    .map((a) => {
      const h = healthOf(S.house, a.id);
      return `<li data-item="area"><button class="area-name" data-do="area:${a.id}">${esc(a.name)}</button><span class="fresh" title="How fresh it is"><i style="width:${Math.round((h ?? 0) * 100)}%;--h:${Math.round((h ?? 0) * 100)}%"></i></span><span class="mins">${roundWeek(areaMinutes(S.house, a.id))}</span><button class="owner" data-do="owner:${a.id}" aria-label="${esc(a.name)} is ${person(a.owner).name}'s. Change the owner">${face(a.owner)}</button></li>`;
    })
    .join("")}</ul>`;

// ------------------------------------------------------------ sheets

const field = (label, body) => `<label class="field"><span>${label}</span>${body}</label>`;
const select = (set, options, now) => `<select data-set="${set}">${options.map(([v, l]) => option(v, l, now)).join("")}</select>`;
const EVERY = [["once", "Once"], ["daily", "Every day"], [2, "Every 2 days"], [3, "Every 3 days"], ["weekly", "Every week"], [14, "Every 14 days"], [30, "Every month"]];
const everyOptions = (i) => {
  const now = i.weekday === undefined ? i.every : `day${i.weekday}`;
  const list = [...EVERY, ...[1, 2, 3, 4, 5, 6, 0].map((w) => [`day${w}`, `Every ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][w]}`])];
  if (!list.some(([v]) => String(v) === String(now))) list.push([now, `Every ${now} days`]);
  return [list, now];
};
const areaOptions = () => [["", "No area"], ...S.house.areas.map((a) => [a.id, a.name])];
const dayOptions = (now) => {
  const list = [["", "No day"], ...Array.from({ length: 14 }, (_, n) => [n, n === 0 ? "Today" : n === 1 ? "Tomorrow" : `${shortDay(n)}, ${monthDay(n)}`])];
  if (now !== undefined && now !== null && now !== "" && !list.some(([v]) => v === now)) list.push([now, monthDay(now)]);
  return list;
};
const MINS = [["", "Not sure"], [5, "5 min"], [10, "10 min"], [15, "15 min"], [20, "20 min"], [25, "25 min"], [30, "30 min"], [45, "45 min"], [60, "1 hour"]];
const ENERGY = [["low", "Low"], ["medium", "Medium"], ["high", "High"]];

export function choreSheet(i) {
  const [everyList, everyNow] = everyOptions(i);
  const mine = whoOf(S.house, i);
  const wait = (i.waits ?? []).map((id) => find(S.house, id));
  const held = holdsUp(S.house, i);
  const them = other(S.me);
  const run = S.running?.id === i.id;
  const state = stateOf(S.house, i);
  const sub = [i.plan ? planOf(i.plan).title : null, state === "waiting" ? `waits for "${waitingFor(S.house, i).title}"` : isLate(i) ? `${sinceLabel(dueOf(i))}` : `due ${dueLabel(dueOf(i))}`, lastLabel(i) ? `last done ${lastLabel(i)}` : null].filter(Boolean);
  return {
    title: i.title,
    sub: sub.join(", ").replace(/^./, (c) => c.toUpperCase()),
    body: `<div class="buttons"><button class="primary" data-do="done:${i.id}">Done</button>${run ? `<button class="secondary" data-do="stop">Stop</button>` : `<button class="secondary" data-do="start:${i.id}">Start</button>`}${mine === null ? `<button class="secondary" data-do="take:${i.id}">I'll take it</button>` : mine === S.me ? `<button class="secondary" data-do="hand:${i.id}">${S.asked.has(i.id) ? `Asked ${them.name}` : `Ask ${them.name}`}</button>` : `<button class="secondary" data-do="take-once:${i.id}">Do it for ${them.name}</button>`}</div>
    ${i.first ? `<p class="note">Start with: ${esc(i.first.charAt(0).toLowerCase() + i.first.slice(1))}</p>` : ""}
    <div class="fields">
      ${field("Who", select(`i.${i.id}.who`, [["", areaOf(S.house, i.area)?.owner ? `Area owner, ${person(areaOf(S.house, i.area).owner).name}` : "Nobody yet"], ...PEOPLE.map((p) => [p.id, p.name])], i.who ?? ""))}
      ${field("How often", select(`i.${i.id}.every`, everyList, everyNow))}
      ${i.kind === "task" ? field("Due by", select(`i.${i.id}.due`, dayOptions(i.due), i.due ?? "")) : field("Runs", select(`i.${i.id}.season`, [["", "All year"], ["s", i.season ? "Apr 1 to Oct 31" : "Part of the year"], ["d", "Between dates"]], i.season ? "s" : ""))}
      ${i.plan ? field("Plan", select(`i.${i.id}.plan`, [["", "No plan"], ...PLANS.map((p) => [p.id, p.title])], i.plan)) : field("Area", select(`i.${i.id}.area`, areaOptions(), i.area ?? ""))}
      ${field("Takes", select(`i.${i.id}.min`, MINS, i.min ?? ""))}
      ${field("Energy", select(`i.${i.id}.energy`, ENERGY, i.energy))}
    </div>
    <div class="tags">${TAGS.map((t) => `<button class="chip ${i.tags.includes(t.id) ? "on" : ""}" data-do="tag:${i.id}:${t.id}"><span><i class="dot" style="--c:${t.color}"></i>${esc(t.name)}</span></button>`).join("")}</div>
    ${i.made ? `<p class="made-note">Made with Cody on April 3, when Alex told Cody about the house. Nobody has checked it yet. <button class="link" data-do="keep:${i.id}">Keep it as it is</button></p>` : i.checked ? `<p class="made-note">Made with Cody on April 3, when Alex told Cody about the house. ${person(i.checked).name} checked it.</p>` : ""}
    ${wait.length ? `<p class="links"><b>Waits for</b> ${wait.map((w) => `<button class="link" data-do="chore:${w.id}">${esc(w.title)}</button>`).join(", ")}</p>` : ""}
    ${held.length ? `<p class="links"><b>Holds up</b> ${held.map((w) => `<button class="link" data-do="chore:${w.id}">${esc(w.title)}</button>`).join(", ")}</p>` : ""}
    ${i.steps.length ? `<div class="steps"><b>Steps</b>${i.steps.map((s, n) => `<button class="${s.done ? "on" : ""}" data-do="step:${i.id}:${n}"><i>${s.done ? icon("check", 14) : ""}</i>${esc(s.text)}</button>`).join("")}</div>` : ""}
    <div class="foot"><button class="link" data-do="soon:Adding a wait">Add what it waits for</button><button class="link" data-do="soon:Steps you write yourself">${i.steps.length ? "Edit the steps" : "Add steps"}</button><button class="link" data-do="soon:Recent changes">Recent changes</button>${S.points ? `<button class="link" data-do="soon:The points receipt">Worth ${pointsOf(i)} points</button>` : ""}<button class="link bad" data-do="remove:${i.id}">Remove</button></div>`,
  };
}

/** What the add box understood, as words a person can change. */
export function addSheet(d) {
  const text = d.add ?? "";
  const lines = text.split("\n").filter((l) => l.trim());
  if (lines.length > 1) {
    return {
      title: "Add",
      sub: "",
      body: `<textarea id="add-${d.key}" data-type="add" rows="4" aria-label="What needs doing">${esc(text)}</textarea>
        <p class="note plain">That's ${lines.length} lines. Cody can sort them into chores, tasks and areas.</p>
        <div class="buttons"><button class="primary cody" data-do="tell-lines">${icon("spark", 16)}Sort it out</button></div>`,
    };
  }
  const read = { ...readLine(text, S.house), ...(d.addSet ?? {}) };
  const [everyList] = everyOptions(read);
  const everyNow = read.weekday === undefined ? read.every : `day${read.weekday}`;
  const whoNow = read.who ?? "";
  const owner = areaOf(S.house, read.area)?.owner;
  return {
    title: "Add",
    sub: "",
    body: `<textarea id="add-${d.key}" data-type="add" rows="1" placeholder="Sweep the garage every 2 weeks" aria-label="What needs doing">${esc(text)}</textarea>
      <div class="fields">
        ${field("How often", select("add.every", everyList, everyNow))}
        ${read.every === "once" ? field("Due by", select("add.due", dayOptions(read.due), read.due ?? "")) : field("Takes", select("add.min", MINS, read.min ?? ""))}
        ${field("Who", select("add.who", [["", owner ? `Area owner, ${person(owner).name}` : "Nobody yet"], ...PEOPLE.map((p) => [p.id, p.name])], whoNow))}
        ${field("Area", select("add.area", areaOptions(), read.area ?? ""))}
        ${d.addMore ? `${read.every === "once" ? field("Takes", select("add.min", MINS, read.min ?? "")) : ""}${field("Energy", select("add.energy", ENERGY, read.energy ?? "medium"))}${field("Plan", select("add.plan", [["", "No plan"], ...PLANS.map((p) => [p.id, p.title])], read.plan ?? ""))}${field("Runs", select("add.season", [["", "All year"], ["s", "Part of the year"], ["d", "Between dates"]], ""))}${field("First step", `<input placeholder="Open the cupboard">`)}` : ""}
      </div>
      ${d.addMore ? `<div class="tags">${TAGS.map((t) => `<button class="chip ${(read.tags ?? []).includes(t.id) ? "on" : ""}" data-do="add-tag:${t.id}"><span><i class="dot" style="--c:${t.color}"></i>${esc(t.name)}</span></button>`).join("")}</div>` : ""}
      <div class="buttons"><button class="primary" data-do="add-save" ${read.title ? "" : "disabled"}>Add${read.title ? ` "${esc(read.title.length > 22 ? `${read.title.slice(0, 21)}…` : read.title)}"` : ""}</button>${d.addMore ? "" : `<button class="link" data-do="add-more">More fields</button>`}</div>
      <p class="note plain">Type it in one line, such as "wash the car every 14 days" or "buy wipes by Friday for Sam". Paste several lines and Cody can sort them.</p>`,
  };
}

export function codySheet(d) {
  const about = d.sheetFrom ? find(S.house, d.sheetFrom) : null;
  const asks = [
    about ? [`steps`, `Break "${about.title}" into steps`] : null,
    ["tonight", "What's left for us tonight?"],
    ["plan", "Plan a trip, a birthday or a visit"],
    ["reset", "Plan the week together, out loud"],
    ["brief", "Write me a brief for tomorrow"],
    S.points ? ["perks", "Suggest some perks"] : null,
  ].filter(Boolean);
  const answer = {
    tonight: PEOPLE.map((p) => {
      const l = nowFor(S.house, p.id);
      return `${p.name} has ${l.length} left, about ${lasts(minutes(l))}: ${l.map((i) => i.title.charAt(0).toLowerCase() + i.title.slice(1)).join(", ")}.`;
    }).join(" "),
    plan: "Tell me what's coming up. I write the list, and you look it over before it's saved. This is New plan, moved here.",
    reset: "Put the phone between you and talk. This opens the Sunday reset, which stays as it is today.",
    brief: "Tomorrow starts with the car service at 8:30, and baby group is at 10. Recycling goes out, and it's grocery day.",
    steps: "I suggest steps, and you edit them before they're saved. This is Break it down, moved here.",
    perks: "I suggest a set of perks, and you confirm them. This is Ask Cody on the Perks page, moved here.",
  }[d.said];
  return {
    title: "Cody",
    sub: "",
    tools: `<button class="icon" data-do="soon:Past chats" aria-label="Past chats">${icon("clock", 20)}</button>`,
    body: `${d.said ? `<p class="bubble me">${esc(asks.find(([k]) => k === d.said)?.[1] ?? "")}</p><p class="bubble">${esc(answer)}</p>` : `<p class="note plain">${esc(BRIEF)} <small>Cody's brief, 7:00 this morning.</small></p>`}
      <div class="asks"><button data-do="tell"><span>Tell Cody about the house<small>Say it all. Cody writes the chores.</small></span>${icon("mic", 18)}</button>${toCheck().length ? `<button data-do="check"><span>Check what Cody made<small>${count(toCheck().length, "thing")} nobody has looked at</small></span>${icon("forward", 16)}</button>` : ""}${asks.filter(([k]) => k !== d.said).map(([k, l]) => `<button data-do="say:${k}">${esc(l)}${icon("forward", 16)}</button>`).join("")}</div>
      <div class="composer"><button class="icon" data-do="soon:Files and photos" aria-label="Attach">${icon("attach", 20)}</button><input placeholder="Ask Cody" aria-label="Ask Cody"><button class="icon" data-do="soon:Voice typing" aria-label="Talk">${icon("mic", 20)}</button><button class="icon go" data-do="say:tonight" aria-label="Send">${icon("spark", 18)}</button></div>`,
  };
}

export function planSheet(id) {
  const p = planOf(id);
  const all = planTasks(S.house, id);
  const left = all.filter((i) => !i.done);
  return {
    title: p.title,
    sub: `${dayName(p.on)}, ${monthDay(p.on)}${p.ends > p.on ? ` to ${monthDay(p.ends)}` : ""}. ${p.on} days left, ${all.length - left.length} of ${all.length} done.`,
    body: `<ul class="rows">${left.map((i) => row(i, { day: true, who: true, due: true })).join("")}</ul>
      <div class="foot"><button class="link" data-do="add">Add a task</button><button class="link" data-do="soon:Changing the plan">Change the plan</button><button class="link" data-do="soon:Saving it as a template">Save as a template</button><button class="link" data-do="soon:Closing the plan">Close it</button><button class="link bad" data-do="soon:Removing the plan">Remove</button></div>`,
  };
}
export function eventSheet(id) {
  const e = EVENTS.find((x) => x.id === id);
  const clash = clashOf(e);
  return {
    title: e.title,
    sub: `${dayName(e.day)}, ${monthDay(e.day)}, ${spanOf(e)}`,
    body: `${clash ? `<p class="note plain">Overlaps ${esc(clash.title)}, ${spanOf(clash)}.</p>` : ""}<p class="note plain">On the ${calendar(e.cal).name} calendar.${e.where ? ` ${esc(e.where)}.` : ""} Cody only reads the calendar, so change it in Google Calendar.</p>`,
  };
}
export function daySheet(day) {
  const events = eventsOn(day);
  const items = day === 0 ? nowFor(S.house, S.me).concat(nowFor(S.house, other(S.me).id)) : onDay(S.house, day);
  return {
    title: `${dayName(day)}, ${monthDay(day)}`,
    sub: "",
    body: `<ul class="rows">${events.map(eventRow).join("")}${items.map((i) => row(i, { who: true })).join("")}</ul><div class="foot"><button class="link" data-do="add">Add something that day</button></div>`,
  };
}
export function grabsSheet() {
  const list = upForGrabs(S.house);
  return { title: "Nobody has these yet", sub: "Whoever takes one first gets it.", body: `<ul class="rows">${list.map((i) => row(i, { take: true, due: true })).join("")}</ul>` };
}
export function areaSheet(id) {
  const a = areaOf(S.house, id);
  const items = S.house.items.filter((i) => i.area === id && !i.done).sort((x, y) => dueOf(x) - dueOf(y) || byDue(x, y));
  return {
    title: a.name,
    sub: [a.about, `${person(a.owner).name}'s, ${roundWeek(areaMinutes(S.house, id))} a week`].filter(Boolean).join(". "),
    body: `<ul class="rows">${items.map((i) => row(i, { due: true, day: true })).join("")}</ul><div class="foot"><button class="link" data-do="add">Add something here</button><button class="link" data-do="soon:Renaming an area">Rename</button></div>`,
  };
}
export function oneSheet(d) {
  const list = nowFor(S.house, S.me);
  const i = list[(d.oneAt ?? 0) % Math.max(1, list.length)];
  if (!i) return { title: "Nothing left", sub: "", body: `<p class="note">Enjoy the couch.</p>` };
  return {
    title: i.title,
    sub: `About ${i.min ?? 10} min`,
    body: `${i.first ? `<p class="note">Start with: ${esc(i.first.toLowerCase())}</p>` : ""}<div class="buttons tall"><button class="primary" data-do="done:${i.id}">Done</button><button class="secondary" data-do="one-next">Not this one</button><button class="secondary" data-do="one-roll">${icon("dice", 18)}Roll the dice</button></div>`,
  };
}

// ------------------------------------------------------------ Tell Cody, and checking it

export const toCheck = () => S.house.items.filter((i) => i.made && !i.done);
/** One line, and only while there is something to check. */
export const checkLine = () => {
  const n = toCheck().length;
  return n ? `<button class="line check-line" data-do="check" data-item="check"><span class="line-main"><b>Cody made ${count(n, "thing")}</b> nobody has checked. A few at a time is fine.</span>${icon("forward", 16)}</button>` : "";
};
export function tellSheet(d) {
  const t = d.tell ?? { step: "talk", text: "" };
  const steps = `<ol class="talk-steps">${[["talk", "Talk"], ["found", "Save"], ["saved", "Check"]].map(([k, l]) => `<li class="${t.step === k ? "on" : ""}">${l}</li>`).join("")}</ol>`;
  if (t.step === "talk")
    return {
      title: "Tell Cody",
      sub: "Say everything on your mind about running the house.",
      body: `${steps}<div class="talk"><button class="mic ${t.on ? "on" : ""}" data-do="tell-mic" aria-label="${t.on ? "Pause" : "Start listening"}">${icon("mic", 30)}</button><p><b>${t.on ? "Listening" : "Tap to start"}</b><small>Order and half sentences don't matter.</small></p></div>
        <textarea id="tell-${d.key}" data-type="tellText" rows="6" placeholder="Your words show up here. Fix them, or type instead." aria-label="What you said">${esc(t.text)}</textarea>
        <div class="buttons"><button class="primary cody" data-do="tell-done" ${t.text.trim() ? "" : "disabled"}>${icon("spark", 16)}Done talking</button></div>
        <p class="note plain">If you're stuck, walk through the house: each room, outside, the car, the cat, and what is coming up. What you say stays on this phone until you save.</p>`,
    };
  if (t.step === "found") {
    const by = Map.groupBy(TOLD.chores, (c) => c.place);
    return {
      title: "Cody found 6 things",
      sub: "Save it all now. Fix or remove each one later.",
      body: `${steps}<ul class="found">${[...by].map(([place, list]) => `<li><b>${place}</b>${place === TOLD.area ? " <small>new area</small>" : ""}${list.map((c) => `<p>${c.title}<small>${[everyLabel({ kind: c.every === "once" ? "task" : "chore", every: c.every }), `${c.min} min`, c.guess].filter(Boolean).join(", ")}</small></p>`).join("")}</li>`).join("")}<li><b>Notes</b><p>${TOLD.note}</p></li></ul>
        <div class="buttons"><button class="primary" data-do="tell-save">Save all 6</button><button class="link" data-do="tell-back">Back</button></div>`,
    };
  }
  return {
    title: "Saved 6 things",
    sub: "",
    body: `${steps}<p class="note plain">Cody guessed some of it. Look it over when you have a minute. Until then none of it sends a notification.</p><div class="buttons"><button class="primary" data-do="check">Check what Cody made</button><button class="secondary" data-do="tell-more">Tell Cody more</button></div>`,
  };
}
export function checkSheet() {
  const by = Map.groupBy(toCheck(), (i) => areaOf(S.house, i.area)?.name ?? "No area");
  const n = toCheck().length;
  return {
    title: "Check what Cody made",
    sub: n ? `${count(n, "thing")} left. Every tap saves, so stop whenever you like.` : "",
    body: n
      ? [...by].map(([place, list]) => `<section class="checks"><div class="head"><h2>${esc(place)}</h2>${list.length > 1 ? `<button class="link" data-do="keep:${list.map((i) => i.id).join("-")}">Keep all ${list.length}</button>` : ""}</div>${list.map((i) => `<div class="check-row"><button class="line-main" data-do="chore:${i.id}">${esc(i.title)}<small>${[everyLabel(i), i.min ? `${i.min} min` : "", person(whoOf(S.house, i))?.name ?? "nobody yet", i.guess].filter(Boolean).map(esc).join(", ")}</small></button><button class="small-button" data-do="keep:${i.id}">Keep</button><button class="small-button quiet" data-do="chore:${i.id}">Edit</button><button class="small-button quiet" data-do="remove:${i.id}">Remove</button></div>`).join("")}</section>`).join("")
      : `<p class="note plain">Nothing to check. Tell Cody more about the house whenever you like.</p><div class="buttons"><button class="secondary" data-do="tell">Tell Cody</button></div>`,
  };
}

/** Where everything without a tab of its own lives. */
export const HOMES = [
  ["Tell Cody", "Say it all, and Cody writes the chores", "tell"],
  ["Check what Cody made", "Keep, fix or remove it", "check"],
  ["Notes", "What Cody knows about us"],
  ["History", "Every change, with undo and high fives"],
  ["Sunday reset", "Plan the week together. Cody's button opens it too"],
  ["Plan templates", "The six that come with Cody, and ours"],
  ["Tags", "Names, colors, and which go first"],
  ["15-minute tidy", "One timer for both of us"],
  ["Settings", "Notifications, briefs, theme, text size, my profile"],
];
export const homes = (more = []) =>
  `<ul class="homes">${[...more, ...HOMES.slice(0, 7), ...(S.points ? [["Perks", "Spend points. You have 372"]] : []), ...HOMES.slice(7)].map(([n, w, to]) => `<li><button data-do="${to ?? `soon:${n}`}"><b>${n}</b><small>${w}</small></button></li>`).join("")}</ul>`;
export const menuSheet = () => ({
  title: person(S.me).name,
  sub: "Signed in",
  body: `<h3>This week's split</h3>${splitLine()}<h3>Areas</h3>${areaRows()}<h3>Everything else</h3>${homes([["Month", "The calendar by month, and which calendars show"]])}`,
});

export function sheet(d) {
  if (!d.sheet) return "";
  const [kind, id] = d.sheet.split(":");
  const at = { chore: () => choreSheet(find(S.house, Number(id))), add: () => addSheet(d), cody: () => codySheet(d), plan: () => planSheet(Number(id)), event: () => eventSheet(id), day: () => daySheet(Number(id)), area: () => areaSheet(Number(id)), one: () => oneSheet(d), grabs: grabsSheet, tell: () => tellSheet(d), check: checkSheet, menu: menuSheet }[kind]();
  return `${d.wide ? "" : `<div class="scrim" data-do="close"></div>`}<section class="sheet ${kind}" role="dialog" aria-label="${esc(at.title)}"><header><div><h2>${esc(at.title)}</h2>${at.sub ? `<p>${esc(at.sub)}</p>` : ""}</div>${at.tools ?? ""}${d.trail?.length ? `<button class="link" data-do="back">Back</button>` : ""}<button class="icon" data-do="close" aria-label="Close">${icon("close", 20)}</button></header><div class="sheet-body" data-scroll="sheet">${at.body}</div></section>`;
}
export const toast = () => (S.toast ? `<div class="toast" role="status"><span>${esc(S.toast.text)}</span>${S.toast.undo ? `<button data-do="undo">Undo</button>` : ""}</div>` : "");

/** The date over a strip of landscape. The sky is plain behind the words, and it costs no row. */
export const topStrip = (title, right = "") => `<header class="top art-top"><span class="art">${strip(S.look, 390, S.dark)}</span><h1>${title}</h1>${right}</header>`;
/** "The week" on the House page and on Side by side's Week. */
export const weekBlock = () => `${splitLine()}${reflection()}<p class="note small-note">${person(S.me).name}'s time stands above the water, and ${other(S.me).name}'s lies below. An even week mirrors itself.</p>`;
export function bar(d, tabs) {
  const at = Math.max(0, tabs.findIndex(([page]) => page === d.page));
  const from = d.barAt ?? at;
  d.barAt = at;
  return `<nav class="bar" aria-label="Main"><span class="marker" data-to="${at}" style="left:${(from + 0.5) * 20}%">${marker(S.look)}</span>${tabs
    .map(([page, name, label]) =>
      page === "add"
        ? `<button class="bar-add" data-do="add">${icon("plus", 24)}<span>Add</span></button>`
        : page === "cody"
          ? `<button class="bar-cody ${d.sheet?.startsWith("cody") ? "on" : ""}" data-do="cody"><i>${icon("spark", 18)}</i><span>Cody</span></button>`
          : `<button class="${d.page === page && !d.sheet ? "on" : ""}" data-do="page:${page}">${icon(name)}<span>${label}</span></button>`,
    )
    .join("")}</nav>`;
}
export { AREAS, upForGrabs, onDay };
