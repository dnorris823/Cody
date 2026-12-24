// Direction B, Side by side. You read it by person. Each of you has a side of
// the page, tonight and on every day after it. Events cross both sides, because
// Cody can't tell whose event is whose.

import { PEOPLE, PLANS } from "./household.js";
import { byDue, dayName, dayNumber, eventsOn, eventsTonight, lasts, minutes, monthDay, nowFor, onDay, person, planLeft, shortDay, split, stateOf, upForGrabs, waitingToday, whoOf } from "./model.js";
import { fit, topBar } from "./a-days.js";
import { areaRows, bar, checkLine, count, esc, eventRow, eventText, face, factOf, homes, icon, listPhone, listWide, newLine, offerLine, planLine, row, runningLine, searchBox, topStrip, weekBlock, withMinimum } from "./parts.js";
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
  return `<button class="band" data-depth="${n}" data-do="day:${n}" data-item="day" data-day="${n}"><span class="band-head"><b>${shortDay(n)} ${dayNumber(n)}</b><span>${events.length ? eventText(n) : ""}</span></span>
    <span class="sides">${sides().map((p) => `<span class="side">${fit(items.filter((i) => whoOf(S.house, i) === p.id), 74) || "&nbsp;"}</span>`).join("")}</span>
    ${none.length ? `<span class="middle">Nobody yet: ${fit(none, 80)}</span>` : ""}</button>`;
}
function planBand(p) {
  const left = planLeft(S.house, p.id);
  return `<button class="band" data-depth="7" data-do="plan:${p.id}" data-item="plan"><span class="band-head"><b>${esc(p.title)}</b><span>in ${p.on} days, ${left.length} left</span></span>
    <span class="sides">${sides().map((x) => `<span class="side">${fit(left.filter((i) => whoOf(S.house, i) === x.id), 70) || "&nbsp;"}</span>`).join("")}</span>
    <span class="middle">Nobody yet: ${fit(left.filter((i) => whoOf(S.house, i) === null), 90)}</span></button>`;
}

function phone(d) {
  const grabs = upForGrabs(S.house);
  const tonight = eventsTonight();
  return `<div class="scroll lanes" data-scroll="home">
    ${topStrip("Tuesday, April 13", `<button class="sign" data-do="menu" aria-label="The house and everything else"><span>House</span></button>`)}
    ${newLine()}${runningLine()}
    ${tonight.length ? `<button class="line tonight" data-do="event:${tonight[0].id}"><span class="line-main"><b class="label">Tonight</b> ${eventText(0, tonight)}</span></button>` : ""}
    <div class="sides heads">${sides().map(head).join("")}</div>
    <div class="sides main">${sides().map(lane).join("")}</div>
    ${grabs.length ? `<button class="line middle-line" data-do="grabs">${face(null)}<span class="line-main"><b>Either of you:</b> ${fit(grabs, 90)}</span>${icon("forward", 16)}</button>` : ""}
    ${[1, 2, 3, 4, 5, 6].map(dayBand).join("")}
    ${PLANS.map(planBand).join("")}
    ${offerLine()}${checkLine()}
  </div>${bar(d, TABS)}`;
}

/** What each day holds, your side and theirs. The picture above it has the minutes. */
function loads() {
  return `<div class="loads">${[0, 1, 2, 3, 4, 5, 6]
    .map((n) => {
      const own = (p) => (n === 0 ? nowFor(S.house, p.id) : onDay(S.house, n).filter((i) => whoOf(S.house, i) === p.id)).sort(byDue);
      const [mine, theirs] = sides().map((p) => fit(own(p), 74));
      return `<button class="load" data-do="day:${n}" data-item="day" data-day="${n}"><span>${mine}</span><b>${n === 0 ? "Now" : shortDay(n)}<small>${dayNumber(n)}</small></b><span>${theirs}</span></button>`;
    })
    .join("")}</div>`;
}
const week = (d) => `<div class="scroll" data-scroll="week">${topStrip("This week", `<button class="sign" data-do="soon:The month"><span>Month</span></button>`)}
  <div class="week-block">${weekBlock()}</div>
  ${loads()}
  <div class="head"><h2>Areas</h2><span>time a week, and whose</span></div>${areaRows()}</div>${bar(d, TABS)}`;

function wide(d) {
  const top = topBar(d, [["home", "Both"], ["week", "Split"], ["list", "List"], ["house", "House"]]);
  if (d.page === "list") return `${top}<div class="scroll pad" data-scroll="wlist">${listWide(d)}</div>`;
  if (d.page === "week") return `${top}<div class="scroll pad" data-scroll="wweek"><div class="cols two"><section><div class="head"><h2>This week</h2></div>${weekBlock()}${loads()}</section><section><div class="head"><h2>Areas</h2></div>${areaRows()}</section></div></div>`;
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
    </div><div class="cols two">${PLANS.map((p) => `<section>${planLine(p)}</section>`).join("")}</div>${offerLine()}${checkLine()}</div>`;
}

export function sidesView(d) {
  if (d.wide) return wide(d);
  if (d.page === "list") return `<div class="scroll" data-scroll="list">${searchBox(d)}${listPhone(d)}</div>${bar(d, TABS)}`;
  if (d.page === "week") return week(d);
  return phone(d);
}
export { count, monthDay };
