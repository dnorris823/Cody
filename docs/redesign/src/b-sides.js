// Direction B, Side by side. You read it by person. Each of you has a side of
// the page, tonight and on every day after it. Events cross both sides, because
// Cody can't tell whose event is whose.

import { PEOPLE, PLANS } from "./household.js";
import { byDue, dayName, dayNumber, dueOf, eventsOn, eventsTonight, evenOut, lasts, minutes, monthDay, nowFor, onDay, person, planLeft, shortDay, split, stateOf, upForGrabs, waitingToday, whoOf } from "./model.js";
import { fit, topBar } from "./a-days.js";
import { areaRows, bar, count, esc, eventRow, eventText, face, factOf, homes, icon, listPhone, listWide, newLine, offerLine, planLine, row, runningLine, splitBar, splitRows, withMinimum } from "./parts.js";
import { S } from "./state.js";

const TABS = [["home", "lanes", "Both"], ["week", "week", "Week"], ["add"], ["list", "list", "List"], ["cody"]];
// The person holding the phone is on the left, where the thumb of a right hand reaches less but the eye starts.
const sides = () => [PEOPLE.find((p) => p.id === S.me), PEOPLE.find((p) => p.id !== S.me)];

function cell(i, quiet) {
  const fresh = S.just.has(i.id);
  const state = stateOf(S.house, i);
  const asked = S.house.ask?.state === "asked" && S.house.ask.chore === i.id && S.house.ask.to === S.me;
  return `<li class="cell ${fresh ? "is-done just" : ""} ${state === "waiting" ? "is-waiting" : ""} ${asked ? "asked" : ""}" data-item="chore"><button class="check ${fresh ? "on" : ""}" data-do="done:${i.id}" aria-label="Mark &quot;${esc(i.title)}&quot; done"><span>${icon("check", 18)}</span></button><button class="row-main" data-do="chore:${i.id}"><span class="name">${esc(i.title)}</span><span class="fact">${asked ? `${person(S.house.ask.from).name} asks you` : factOf(i, { short: true, quiet })}</span></button></li>`;
}
function lane(p) {
  const just = S.house.items.filter((i) => S.just.has(i.id) && S.justWho.get(i.id) === p.id);
  const list = [...nowFor(S.house, p.id), ...just].sort((a, b) => S.order(a) - S.order(b));
  return `<ul class="lane">${withMinimum([...list, ...waitingToday(S.house, p.id)], (i) => cell(i, p.id !== S.me)) || `<li class="none">All done</li>`}</ul>`;
}
const head = (p) => {
  const list = nowFor(S.house, p.id);
  return `<div class="lane-head">${face(p.id)}<span><b>${p.name}</b><small>${list.length ? `${list.length} left, ${lasts(minutes(list))}` : "All done"}</small></span></div>`;
};
function dayBand(n) {
  const events = eventsOn(n);
  const items = onDay(S.house, n);
  const none = items.filter((i) => whoOf(S.house, i) === null);
  return `<button class="band" data-do="day:${n}" data-item="day" data-day="${n}"><span class="band-head"><b>${shortDay(n)} ${dayNumber(n)}</b><span>${events.length ? eventText(n) : ""}</span></span>
    <span class="sides">${sides().map((p) => `<span class="side">${fit(items.filter((i) => whoOf(S.house, i) === p.id), 74) || "&nbsp;"}</span>`).join("")}</span>
    ${none.length ? `<span class="middle">Nobody yet: ${fit(none, 80)}</span>` : ""}</button>`;
}
function planBand(p) {
  const left = planLeft(S.house, p.id);
  return `<button class="band" data-do="plan:${p.id}" data-item="plan"><span class="band-head"><b>${esc(p.title)}</b><span>in ${p.on} days, ${left.length} left</span></span>
    <span class="sides">${sides().map((x) => `<span class="side">${fit(left.filter((i) => whoOf(S.house, i) === x.id), 70) || "&nbsp;"}</span>`).join("")}</span>
    <span class="middle">Nobody yet: ${fit(left.filter((i) => whoOf(S.house, i) === null), 90)}</span></button>`;
}

function phone(d) {
  const grabs = upForGrabs(S.house);
  const tonight = eventsTonight();
  return `<div class="scroll lanes" data-scroll="home">
    <header class="top"><h1>Tuesday, April 13</h1><button class="link" data-do="one">Pick one for me</button><button class="icon" data-do="menu" aria-label="The house and everything else">${icon("menu", 22)}</button></header>
    ${newLine()}${runningLine()}
    ${tonight.length ? `<button class="line tonight" data-do="event:${tonight[0].id}"><span class="line-main"><b class="label">Tonight</b> ${eventText(0, tonight)}</span></button>` : ""}
    <div class="sides heads">${sides().map(head).join("")}</div>
    <div class="sides main">${sides().map(lane).join("")}</div>
    ${grabs.length ? `<button class="line middle-line" data-do="grabs">${face(null)}<span class="line-main"><b>Either of you:</b> ${fit(grabs, 90)}</span>${icon("forward", 16)}</button>` : ""}
    ${[1, 2, 3, 4, 5, 6].map(dayBand).join("")}
    ${PLANS.map(planBand).join("")}
    ${offerLine()}
  </div>${bar(d, TABS)}`;
}

/** Each day's load, your side growing left and theirs growing right. */
function loads() {
  const rows = [0, 1, 2, 3, 4, 5, 6].map((n) => {
    const on = n === 0 ? PEOPLE.flatMap((p) => nowFor(S.house, p.id)) : onDay(S.house, n);
    return { n, sides: sides().map((p) => {
      const daily = n === 0 ? 0 : minutes(S.house.items.filter((i) => i.every === "daily" && whoOf(S.house, i) === p.id));
      const own = on.filter((i) => whoOf(S.house, i) === p.id).sort(byDue);
      return { p, daily, own, min: minutes(own) };
    }) };
  });
  const most = Math.max(...rows.flatMap((r) => r.sides.map((s) => s.min + s.daily)));
  return `<div class="loads"><div class="load heads">${sides().map((p) => `<span>${p.name}</span>`).join("<i></i>")}</div>${rows
    .map((r) => `<button class="load" data-do="day:${r.n}" data-item="day" data-day="${r.n}">${r.sides
      .map((s, x) => `<span class="load-side"><span class="load-bar ${x ? "" : "left"}"><i style="width:${(s.min / most) * 58}%;background:${s.p.color}"></i><i class="daily" style="width:${(s.daily / most) * 58}%;background:${s.p.color}"></i><em>${s.min + s.daily ? lasts(s.min + s.daily) : ""}</em></span><span class="load-names">${fit(s.own, 60)}</span></span>`)
      .join(`<b class="load-day">${r.n === 0 ? "Now" : shortDay(r.n)}<small>${dayNumber(r.n)}</small></b>`)}</button>`)
    .join("")}</div><p class="note plain">The pale part of a bar is what comes back every day.</p>`;
}
function fairer() {
  const e = evenOut(S.house);
  const now = split(S.house);
  return `${splitBar({ labels: true })}${splitRows()}${e ? `<div class="line" data-item="idea"><span class="line-main">If ${e.to.name} took ${esc(e.area.name)}, it would be ${e.after[0].percent}% and ${e.after[1].percent}%.</span><button class="small-button" data-do="owner:${e.area.id}">Move it</button></div>` : `<p class="note plain">${Math.abs(now[0].percent - now[1].percent) < 6 ? "That's about even." : ""}</p>`}`;
}
const week = (d) => `<div class="scroll" data-scroll="week"><header class="top"><h1>This week</h1><button class="link" data-do="soon:The month">Month</button></header>
  <div class="head"><h2>The split</h2><span>repeating chores</span></div>${fairer()}
  <div class="head"><h2>Day by day</h2></div>${loads()}
  <div class="head"><h2>Areas</h2><span>time a week, and whose</span></div>${areaRows()}</div>${bar(d, TABS)}`;

function wide(d) {
  const top = topBar(d, [["home", "Both"], ["week", "Split"], ["list", "List"], ["house", "House"]]);
  if (d.page === "list") return `${top}<div class="scroll pad" data-scroll="wlist">${listWide(d)}</div>`;
  if (d.page === "week") return `${top}<div class="scroll pad" data-scroll="wweek"><div class="cols two"><section><div class="head"><h2>Day by day</h2></div>${loads()}</section><section><div class="head"><h2>The split</h2></div>${fairer()}<div class="head"><h2>Areas</h2></div>${areaRows()}</section></div></div>`;
  if (d.page === "house") return `${top}<div class="scroll pad"><div class="cols two"><section><div class="head"><h2>Everything else</h2></div>${homes()}</section><section></section></div></div>`;
  const days = [0, 1, 2, 3, 4, 5, 6];
  const cellFor = (n, who) => {
    const list = n === 0
      ? who === null ? [] : [...nowFor(S.house, who), ...S.house.items.filter((i) => S.just.has(i.id) && S.justWho.get(i.id) === who), ...waitingToday(S.house, who)]
      : onDay(S.house, n).filter((i) => whoOf(S.house, i) === who);
    return `<div class="board-cell ${n === 0 ? "now" : ""}"><ul class="rows">${list.sort((a, b) => S.order(a) - S.order(b)).map((i) => row(i, { brief: true, quiet: who !== S.me })).join("")}</ul></div>`;
  };
  return `${top}<div class="scroll pad" data-scroll="whome">${runningLine()}<div class="board">
    <div></div>${days.map((n) => `<h3 class="${n === 0 ? "now" : ""}" data-item="day" data-day="${n}">${n === 0 ? "Today" : dayName(n)} <span>${dayNumber(n)}</span></h3>`).join("")}
    <div class="board-label">Calendar</div>${days.map((n) => `<div class="board-cell ${n === 0 ? "now" : ""}"><ul class="rows">${(n === 0 ? eventsTonight() : eventsOn(n)).map(eventRow).join("")}</ul></div>`).join("")}
    ${sides().map((p) => `<div class="board-label">${face(p.id)}<b>${p.name}</b><small>${split(S.house).find((s) => s.id === p.id).percent}% of the week</small></div>${days.map((n) => cellFor(n, p.id)).join("")}`).join("")}
    <div class="board-label">${face(null)}<b>Nobody yet</b></div>${days.map((n) => cellFor(n, null)).join("")}
    </div><div class="cols two">${PLANS.map((p) => `<section>${planLine(p)}</section>`).join("")}</div>${offerLine()}</div>`;
}

export function sidesView(d) {
  if (d.wide) return wide(d);
  if (d.page === "list") return `<div class="scroll" data-scroll="list"><header class="top"><h1>List</h1><button class="icon" data-do="menu" aria-label="The house and everything else">${icon("menu", 22)}</button></header>${listPhone(d)}</div>${bar(d, TABS)}`;
  if (d.page === "week") return week(d);
  return phone(d);
}
export { count, monthDay };
