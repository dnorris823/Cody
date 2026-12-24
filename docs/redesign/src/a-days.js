// Direction A, Days. You read it by day. One page runs from now to later, and
// every line already holds its answer. A tap unfolds a line where it is.

import { PLANS } from "./household.js";
import { dayName, dayNumber, eventsOn, eventsTonight, lasts, minutes, monthDay, nowFor, dueOf, onDay, other, shortDay, stateOf, upForGrabs, waitingToday } from "./model.js";
import { areaRows, askLine, bar, checkLine, count, esc, eventRow, eventText, face, homes, icon, listPhone, listWide, names, newLine, offerLine, planLine, row, runningLine, searchBox, splitBar, splitRows, topStrip, weekBlock, withMinimum } from "./parts.js";
import { scene, strip } from "./art.js";
import { brief } from "./week.js";
import { S } from "./state.js";

const TABS = [["home", "days", "Days"], ["list", "list", "List"], ["add"], ["house", "house", "House"], ["cody"]];

/** As many names as fit in about two lines, then how many more there are. */
export function fit(items, chars) {
  let used = 0;
  let n = 0;
  while (n < items.length && (n === 0 || used + items[n].title.length + 2 <= chars)) used += items[n++].title.length + 2;
  return names(items, n);
}
/** A day's chores, yours first, with each person's initial in front of their own. */
export function byPerson(items, chars) {
  const people = [S.me, other(S.me).id, null];
  const each = people.map((p) => items.filter((i) => S.who(i) === p)).filter((l) => l.length);
  const total = items.reduce((n, i) => n + i.title.length + 2, 0);
  return each
    .map((l) => {
      const own = l.reduce((n, i) => n + i.title.length + 2, 0);
      return `<span class="whose">${face(S.who(l[0]), "xs")} ${fit(l, total <= chars ? 999 : Math.max(18, (chars * own) / total))}</span>`;
    })
    .join(" ");
}
/** The day, and under it how long its chores take. */
const stamp = (day) => {
  const min = minutes(onDay(S.house, day));
  return `<span class="day-side"><span class="day-name"><b>${shortDay(day)}</b> ${dayNumber(day)}</span>${min ? `<small>${brief(min)}</small>` : ""}</span>`;
};

export function dayLine(d, day, o = {}) {
  const events = eventsOn(day);
  const items = onDay(S.house, day);
  const open = d.open.has(`day${day}`);
  const text = open
    ? `<span class="day-text"><b>${dayName(day)}, ${monthDay(day)}</b></span>`
    : `<span class="day-text">${events.length ? `<span class="evs">${eventText(day)}</span>` : ""}${items.length ? `<span class="todo">${byPerson(items, o.chars ?? 150)}</span>` : events.length ? "" : `<span class="todo">Nothing yet</span>`}</span>`;
  return `<div class="day ${open ? "open" : ""}" data-depth="${Math.min(6, day)}" data-item="day" data-day="${day}"><button class="day-line" data-do="fold:day${day}" aria-expanded="${open}">${stamp(day)}${text}<span class="fold">${icon("down", 16)}</span></button>
    ${open ? `<ul class="rows">${events.map(eventRow).join("")}${items.map((i) => row(i, { who: true })).join("")}</ul>` : ""}</div>`;
}
function spanLine(d, key, title, from, to) {
  const days = Array.from({ length: to - from + 1 }, (_, n) => from + n);
  const events = [...new Set(days.flatMap(eventsOn))];
  const items = S.house.items.filter((i) => !i.done && i.every !== "daily" && dueOf(i) >= from && dueOf(i) <= to).sort((a, b) => dueOf(a) - dueOf(b));
  const open = d.open.has(key);
  return `<div class="day ${open ? "open" : ""}" data-depth="7"><button class="day-line" data-do="fold:${key}" aria-expanded="${open}"><span class="day-name wide">${title}</span><span class="day-text"><span class="evs">${count(items.length, "thing")} to do${events.length ? `, ${count(events.length, "event")}` : ""}</span></span><span class="fold">${icon("down", 16)}</span></button>
    ${open ? `<ul class="rows">${items.map((i) => row(i, { who: true, due: true })).join("")}</ul>` : ""}</div>`;
}

/** Yours by tonight. A long evening folds after six, so the week stays in sight. */
export function nowRows(d, who, max = 7) {
  const list = S.house.items.filter((i) => S.just.has(i.id) && S.justWho.get(i.id) === who);
  const mine = [...nowFor(S.house, who), ...list].sort((a, b) => S.order(a) - S.order(b));
  const all = d.open.has(`all${who}`) || mine.length <= max;
  const shown = all ? mine : mine.slice(0, max - 1);
  const waits = waitingToday(S.house, who);
  if (!mine.length) return `<div class="all-done"><span class="art">${scene(S.look)}</span><p>${who === S.me ? "That's everything for tonight." : `${other(S.me).name} is done for tonight.`}</p></div>`;
  const o = { quiet: who !== S.me };
  return `<ul class="rows">${withMinimum(shown, (i) => row(i, o))}${all ? waits.map((i) => row(i, o)).join("") : ""}</ul>${all ? "" : `<button class="more" data-do="fold:all${who}">${mine.length - shown.length} more: ${esc(mine.slice(max - 1).map((i) => i.title).join(", "))}</button>`}`;
}
export const nowHead = (who, title) => {
  const list = nowFor(S.house, who);
  return `<div class="head"><h2>${title}</h2><span>${list.length ? `${list.length} left, ${lasts(minutes(list))}` : "All done"}</span>${who === S.me && list.length ? `<button class="link" data-do="one">Pick one for me</button>` : ""}</div>`;
};

function phone(d) {
  const them = other(S.me);
  const theirs = nowFor(S.house, them.id);
  const grabs = upForGrabs(S.house);
  const tonight = eventsTonight();
  const showThem = d.open.has("them");
  const showGrabs = d.open.has("grabs");
  const nobodyNow = grabs.filter((i) => dueOf(i) <= 0);
  return `<div class="scroll" data-scroll="home">
    ${topStrip("Tuesday, April 13", `<button class="sign" data-do="soon:The month"><span>Month</span></button>`)}
    ${newLine()}${runningLine()}
    ${tonight.length ? `<button class="line tonight" data-do="event:${tonight[0].id}"><span class="line-main"><b class="label">Tonight</b> ${eventText(0, tonight)}</span></button>` : ""}
    ${nowHead(S.me, "Yours now")}
    ${nowRows(d, S.me)}
    ${nobodyNow.length ? `<ul class="rows">${nobodyNow.map((i) => row(i, { take: true })).join("")}</ul>` : ""}
    ${askLine()}
    <button class="line them" data-do="fold:them" aria-expanded="${showThem}">${face(them.id)}<span class="line-main"><b>${them.name} has ${theirs.length} left, about ${lasts(minutes(theirs))}</b>${showThem ? "" : `<small>${names(theirs)}</small>`}</span><span class="fold">${icon("down", 16)}</span></button>
    ${showThem ? nowRows(d, them.id, 99) : ""}
    ${[1, 2, 3, 4, 5, 6].map((n) => dayLine(d, n)).join("")}
    ${spanLine(d, "next", "Next week", 7, 13)}
    ${spanLine(d, "later", "Later", 14, 99)}
    ${grabs.length ? `<button class="line them" data-do="fold:grabs" aria-expanded="${showGrabs}">${face(null)}<span class="line-main"><b>Nobody has ${count(grabs.length, "task")}</b>${showGrabs ? "" : ` <small class="same">${fit(grabs, 26)}</small>`}</span><span class="fold">${icon("down", 16)}</span></button>` : ""}
    ${showGrabs ? `<ul class="rows">${grabs.map((i) => row(i, { take: true, due: true })).join("")}</ul>` : ""}
    <div class="head"><h2>Plans</h2><button class="link" data-do="cody:plan">New plan</button></div>
    ${PLANS.map(planLine).join("")}
    ${offerLine()}${checkLine()}
  </div>${bar(d, TABS)}`;
}

function house(d) {
  return `<div class="scroll" data-scroll="house">${topStrip("This week")}
    <div class="week-block">${weekBlock()}</div>
    <div class="head"><h2>Areas</h2><span>time a week, and whose</span><button class="link" data-do="soon:Adding an area">Add</button></div>
    ${areaRows()}
    <div class="head"><h2>Everything else</h2></div>${homes()}
  </div>${bar(d, TABS)}`;
}

function wide(d) {
  const them = other(S.me);
  const grabs = upForGrabs(S.house);
  const top = topBar(d, [["home", "Days"], ["list", "List"], ["house", "House"]]);
  if (d.page === "list") return `${top}<div class="scroll pad" data-scroll="wlist">${listWide(d)}</div>`;
  if (d.page === "house")
    return `${top}<div class="scroll pad" data-scroll="whouse"><div class="cols three"><section><div class="head"><h2>This week</h2></div>${weekBlock()}</section><section><div class="head"><h2>Areas</h2></div>${areaRows()}</section><section><div class="head"><h2>Everything else</h2></div>${homes()}</section></div></div>`;
  return `${top}<div class="scroll pad" data-scroll="whome">
    ${runningLine()}
    <div class="cols days-top">
      <section>${nowHead(S.me, "Yours now")}${nowRows(d, S.me, 99)}${askLine()}</section>
      <section>${nowHead(them.id, `${them.name}'s now`)}${nowRows(d, them.id, 99)}</section>
      <section><div class="head"><h2>Nobody has yet</h2></div><ul class="rows">${grabs.map((i) => row(i, { take: true, due: true })).join("")}</ul>
        <div class="head"><h2>Plans</h2></div>${PLANS.map(planLine).join("")}${offerLine()}${checkLine()}</section>
    </div>
    <div class="week-cols">${[0, 1, 2, 3, 4, 5, 6].map((n) => weekCol(n)).join("")}</div>
    <div class="split-foot"><b>The week's repeating chores</b>${splitBar({ labels: true })}</div>
  </div>`;
}
/** One day as a column, with everything in it. */
export function weekCol(n) {
  const items = n === 0 ? [] : onDay(S.house, n);
  return `<section class="day-col" data-depth="${n}" data-item="day" data-day="${n}"><h3>${n === 0 ? "Tonight" : shortDay(n)} <span>${dayNumber(n)}</span></h3>
    ${(n === 0 ? eventsTonight() : eventsOn(n)).map((e) => `<button class="mini ev" data-item="event" data-do="event:${e.id}">${eventText(n, [e]).replace(/ data-item="event"/, "").replace("at the same time", "overlaps")}</button>`).join("")}
    ${items.map((i) => `<button class="mini" data-item="chore" data-do="chore:${i.id}">${face(S.who(i), "xs")}<span>${esc(i.title)}</span></button>`).join("")}</section>`;
}
export function topBar(d, tabs) {
  return `<header class="wide-top"><span class="art">${strip(S.look, 560, S.dark)}</span><h1>Tuesday, April 13</h1><nav>${tabs.map(([p, l]) => `<button class="${d.page === p ? "on" : ""}" data-do="page:${p}">${l}</button>`).join("")}</nav><button class="secondary" data-do="add">${icon("plus", 18)}Add</button><button class="secondary cody" data-do="cody">${icon("spark", 16)}Cody</button></header>`;
}

export function days(d) {
  if (d.wide) return wide(d);
  if (d.page === "list") return `<div class="scroll" data-scroll="list">${searchBox(d)}${listPhone(d)}</div>${bar(d, TABS)}`;
  if (d.page === "house") return house(d);
  return phone(d);
}
export { stateOf };
