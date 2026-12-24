// Direction C, One list. You read it by question. There are no pages: every
// view is the same list, cut another way, and one box at the bottom finds, adds
// and asks Cody.

import { EVENTS, PLANS } from "./household.js";
import { dayName, dueLabel, dueOf, eventsOn, eventsTonight, isLate, lasts, minutes, monthDay, nowFor, onDay, other, pick, readLine, shortDay, stateOf, upForGrabs, waitingToday } from "./model.js";
import { dayLine } from "./a-days.js";
import { askLine, checkLine, esc, eventRow, filterChips, grouped, icon, newLine, offerLine, pickerChip, planLine, row, runningLine, SORTS, same, splitRows, table, withMinimum } from "./parts.js";
import { scene } from "./art.js";
import { splitLine } from "./week.js";
import { S } from "./state.js";

export const listViews = () => {
  const them = other(S.me);
  return [
    { id: "now", name: "Now", n: nowFor(S.house, S.me).length, special: true },
    { id: "week", name: "Next 7 days", special: true, n: [1, 2, 3, 4, 5, 6, 7].flatMap((n) => [...eventsOn(n), ...onDay(S.house, n)]).length },
    { id: "them", name: them.name, v: { who: "other", when: "now" } },
    { id: "late", name: "Late", v: { when: "late" } },
    ...[...PLANS].reverse().map((p) => ({ id: `plan${p.id}`, name: p.title, v: { plan: p.id } })),
    { id: "split", name: "Who does what", v: { sort: "who", kind: "chore" } },
    { id: "all", name: "Everything", v: {} },
    { id: "nobody", name: "Nobody's yet", v: { who: "none" } },
    { id: "quick", name: "Under 10 min", v: { max: 9, sort: "quick" } },
    { id: "low", name: "Low energy", v: { energy: "low" } },
    { id: "made", name: "From Cody", v: { made: "unchecked" } },
    ...S.views,
  ].map((v) => ({ ...v, n: v.n ?? pick(S.house, v.v, S.me).filter((i) => v.v.when !== "now" || stateOf(S.house, i) !== "waiting").length }));
};
const group = (title, note = "") => `<li class="group"><b>${esc(title)}</b><span>${note}</span></li>`;

function dayGroup(n) {
  return `<li class="depth" data-depth="${Math.min(7, n)}" data-item="day" data-day="${n}"><ul class="rows">${group(n === 1 ? `Tomorrow, ${shortDay(n)}` : `${dayName(n)}, ${monthDay(n)}`)}${eventsOn(n).map(eventRow).join("")}${onDay(S.house, n).map((i) => row(i, { who: true })).join("")}</ul></li>`;
}
function nowView() {
  const just = S.house.items.filter((i) => S.just.has(i.id) && S.justWho.get(i.id) === S.me);
  const mine = [...nowFor(S.house, S.me), ...just].sort((a, b) => S.order(a) - S.order(b));
  const grabs = upForGrabs(S.house);
  const ask = askLine();
  return `<ul class="rows">
    ${group("Tuesday, April 13", `yours, ${lasts(minutes(nowFor(S.house, S.me)))} <button class="link" data-do="one">Pick one for me</button>`)}
    ${eventsTonight().map(eventRow).join("")}
    ${withMinimum(mine, (i) => row(i))}${waitingToday(S.house, S.me).map((i) => row(i)).join("")}
    ${ask ? `<li>${ask}</li>` : ""}
    ${[1, 2, 3, 4, 5, 6].map(dayGroup).join("")}
    ${grabs.length ? `${group("Nobody has yet")}${grabs.map((i) => row(i, { take: true, due: true })).join("")}` : ""}
    </ul>${PLANS.map(planLine).join("")}${offerLine()}${checkLine()}`;
}
const weekView = () => `<ul class="rows">${[1, 2, 3, 4, 5, 6, 7].map(dayGroup).join("")}</ul>`;

function found(d) {
  const rows = pick(S.house, { q: d.q }, S.me);
  const events = EVENTS.filter((e) => e.day >= 0 && `${e.title} ${dayName(e.day)}`.toLowerCase().includes(d.q.trim().toLowerCase()));
  return `<ul class="rows">${events.length ? group("On the calendar") : ""}${events.map((e) => eventRow({ ...e })).join("")}${grouped({ sort: "due" }, rows)}</ul>${rows.length + events.length ? "" : `<p class="none">Nothing has that in it.</p>`}`;
}
function boxPanel(d) {
  const read = readLine(d.q, S.house);
  const extra = [read.every !== "once" ? "repeats" : read.due !== undefined ? `by ${dueLabel(read.due)}` : "", read.who ? `for ${read.who === 1 ? "Alex" : "Sam"}` : ""].filter(Boolean).join(", ");
  return `<div class="box-panel">${read.title ? `<button data-do="add-from-box">${icon("plus", 18)}<span>Add "${esc(read.title)}"${extra ? `, ${extra}` : ""}</span></button>` : ""}<button class="cody" data-do="say:tonight">${icon("spark", 16)}<span>Ask Cody "${esc(d.q.trim())}"</span></button></div>`;
}
const box = (d) => `<div class="box-wrap">${d.q?.trim() ? boxPanel(d) : ""}<div class="box">${d.wide ? "" : `<button class="icon" data-do="menu" aria-label="The house and everything else">${icon("menu", 22)}</button>`}<input id="q-${d.key}" data-type="q" value="${esc(d.q ?? "")}" placeholder="Find, add, or ask Cody" aria-label="Find, add, or ask Cody">${d.q ? `<button class="icon" data-do="clear-q" aria-label="Clear">${icon("close", 18)}</button>` : `<button class="icon" data-do="add" aria-label="Add">${icon("plus", 22)}</button><button class="icon go" data-do="cody" aria-label="Cody">${icon("spark", 18)}</button>`}</div></div>`;

function body(d, views) {
  if (d.q?.trim()) return found(d);
  const v = views.find((x) => x.id === d.cview) ?? views[0];
  if (v.id === "now") return nowView();
  if (v.id === "week") return weekView();
  const rows = pick(S.house, d.f, S.me);
  return `${v.id === "split" ? `<div class="pad-x">${splitLine()}</div>` : ""}<div class="chips" data-scroll="chips">${pickerChip(d, "sort", SORTS(), "due")}${filterChips(d)}</div><ul class="rows">${grouped(d.f, rows)}</ul>${rows.length ? "" : `<p class="none">Nothing here.</p>`}`;
}
const changed = (d, views) => {
  const v = views.find((x) => x.id === d.cview);
  return v && !v.special && !same(v.v, d.f);
};

function wide(d) {
  const views = listViews();
  const v = views.find((x) => x.id === d.cview) ?? views[0];
  const them = other(S.me);
  let main;
  if (d.q?.trim()) main = `<div class="head"><h2>"${esc(d.q)}"</h2></div>${table(d, { q: d.q }, pick(S.house, { q: d.q }, S.me))}`;
  else if (v.id === "now")
    main = `${runningLine()}<div class="head"><h2>Now, both of you</h2><span>${lasts(minutes(nowFor(S.house, S.me)))} for you, ${lasts(minutes(nowFor(S.house, them.id)))} for ${them.name}</span></div>${askLine()}${table(d, { sort: d.f.sort ?? "who" }, pick(S.house, { when: "now", sort: d.f.sort ?? "who" }, S.me))}<div class="head"><h2>Nobody has yet</h2></div><ul class="rows">${upForGrabs(S.house).map((i) => row(i, { take: true, due: true })).join("")}</ul>`;
  else if (v.id === "week") main = `<div class="head"><h2>Next 7 days</h2></div>${weekView()}`;
  else main = `<div class="head"><h2>${esc(v.name)}</h2>${changed(d, views) ? `<button class="link" data-do="save-view">Save this view</button>` : ""}</div>${v.id === "split" ? splitRows() : ""}<div class="chips">${filterChips(d)}</div>${table(d)}`;
  return `<div class="c-wide"><aside><h1>Tue, April 13</h1>${views.map((x) => `<button class="${x.id === v.id && !d.q ? "on" : ""}" data-do="cview:${x.id}"><span>${esc(x.name)}</span><small>${x.n}</small></button>`).join("")}<button data-do="menu"><span>The house</span></button><span class="art aside-art">${scene(S.look)}</span></aside>
    <main><div class="scroll pad" data-scroll="cw">${main}</div>${box(d)}</main>
    <aside class="right" data-scroll="cr"><div class="head"><h2>Next 7 days</h2></div>${eventsTonight().length ? `<ul class="rows">${eventsTonight().map(eventRow).join("")}</ul>` : ""}${[1, 2, 3, 4, 5, 6, 7].map((n) => dayLine(d, n, { chars: 200 })).join("")}<div class="head"><h2>Plans</h2></div>${PLANS.map(planLine).join("")}${offerLine()}${checkLine()}</aside></div>`;
}

export function oneList(d) {
  if (d.wide) return wide(d);
  const views = listViews();
  return `<div class="tabs top-tabs" data-scroll="views">${views.map((v) => `<button class="${d.cview === v.id && !d.q ? "on" : ""}" data-do="cview:${v.id}">${esc(v.name)} <small>${v.n}</small></button>`).join("")}${changed(d, views) ? `<button class="save" data-do="save-view">${icon("plus", 16)}Save</button>` : ""}</div>
    <div class="scroll c-list" data-scroll="c-${d.cview}">${newLine()}${runningLine()}${body(d, views)}</div>${box(d)}`;
}
export { isLate, stateOf, dueOf };
