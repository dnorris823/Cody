// The three pages and the sheets that open over them.

import { endFor, footFor, lineFor, markDrop, markFor, sceneFor } from "../../themes/pnw/src/art.js";
import { PLANS, TAGS } from "./household.js";
import { areaOf, askingSunday, byDue, canWait, dayName, dayNumber, dateOf, dueOf, eventsOn, everyLabel, groupOf, healthOf, isLate, lastLabel, lasts, minutes, monthDay, onDay, other, person, pick, picked, planLeft, planOf, planTasks, reasonFor, shortDay, spanOf, stateOf, tagOf, timeOf, tonightFor, upForGrabs, waitingFor, weekdayOf, weekOf, whoOf } from "./model.js";
import { mine, S, them } from "./state.js";
import { btn, choice, edge, esc, eventLine, events, face, heading, ic, item, progress, row, rowsShow, sheet, stepper } from "./ui.js";

const NEXT = [1, 2, 3, 4, 5, 6];

// ------------------------------------------------------------------- today

const names = (items) => items.map((i) => `<span class="word${i.doneNow ? " done" : ""}" data-word>${esc(i.title)}</span>`).join("<i>,</i> ");
const finished = (who) => { const all = picked(S.house, who); return all.length > 0 && all.every((i) => i.doneNow); };

function askLine() {
  const ask = S.house.ask;
  if (!ask || ask.state !== "asked" || ask.to !== S.me) return "";
  return `<div class="ask" data-key="ask" data-line>${face(ask.from, true)}<span><b>${esc(item(ask.chore).title)}</b> for ${person(ask.from).name}?</span><button class="take yes" data-do="ask:yes">Take it</button><button class="take" data-do="ask:no">No</button></div>`;
}
function restPart() {
  const rest = canWait(S.house, S.me);
  if (!rest.length) return "";
  return `<button class="rest" data-do="rest" aria-expanded="${S.rest}" data-key="rest"><span>The rest can wait</span><i class="rule" aria-hidden="true"></i>${ic("down")}</button>${S.rest ? `<div class="rows waiting" data-key="restrows">${rest.map((i) => row(i, { up: true })).join("")}</div>` : ""}`;
}
/** Tonight for the person signed in: the events, what fits their time, and what can wait. */
function tonight() {
  const all = picked(S.house, S.me);
  const time = S.house.times[S.me][weekdayOf(0)];
  const over = finished(S.me);
  const head = heading(over ? "That's tonight" : "Yours tonight", `<button class="time" data-do="time" aria-label="${time} minutes tonight. Change it">${lasts(time)}</button>`);
  if (over && !S.just) {
    return `${head}<div class="ended" data-key="ended"><div class="scene end" data-keep="${S.theme}">${endFor(S.theme)}</div><p>All ${all.length} done.</p></div>${restPart()}`;
  }
  return `${head}<div class="rows" data-key="rows" data-drop="who:${S.me}">${all.map((i) => row(i, { tonight: true })).join("")}</div>${restPart()}`;
}
/** The other person's evening: their names, on a line of their own. */
function theirs() {
  const o = them();
  // What they asked you to take is in the ask above, so it isn't said twice.
  const asked = S.house.ask?.state === "asked" && S.house.ask.to === S.me ? S.house.ask.chore : null;
  const all = picked(S.house, o.id).filter((i) => i.id !== asked);
  if (!all.length) return "";
  return `<button class="theirs" data-key="theirs" data-sam data-do="them" aria-label="${o.name}'s evening">${face(o.id)}<span>${finished(o.id) ? `${o.name} is done for tonight.` : names(all)}</span></button>`;
}

/** The line of seven days. On a phone it stays in reach, above the bar or under the top. */
function line() {
  const mins = weekOf(S.house, S.me);
  const [w, tail] = S.wide ? [1280, 60] : [390, 46];
  const week = [0, ...NEXT];
  const at = S.month ? (S.day < 7 ? S.day : null) : S.day;
  const tools = `<div class="tools"><button class="icon" data-do="month" aria-pressed="${S.month}" aria-label="${S.month ? "Back to the week" : "The month"}">${ic("month")}</button></div>`;
  return `<div class="line${S.month ? " open" : ""}" data-key="line"><div class="mark" style="transform:translate(${(at ?? 0) * 100}%, ${markDrop(S.theme, mins[at ?? 0]).toFixed(1)}px)${at === null ? ";opacity:0" : ""}"><i>${markFor[S.theme]}</i></div><div class="art" data-keep="${S.theme}${S.wide}${mins}">${lineFor(S.theme, mins, w, tail)}</div><div class="week"><div class="days">${week.map((d) => `<button data-do="day:${d}" aria-pressed="${S.day === d}" aria-label="${dayName(d)}, ${lasts(mins[d])}"><b>${shortDay(d)} <span>${dayNumber(d)}</span></b><small>${mins[d] < 60 ? `${mins[d]} min` : `${Math.floor(mins[d] / 60)}h ${mins[d] % 60 || ""}`}</small></button>`).join("")}</div>${tools}</div></div>`;
}
/** The month, inside the line. The chosen day opens under it. */
function month() {
  const first = -(dateOf(0).getUTCDate() - 1);
  let start = first;
  for (let n = 0; n < S.monthOf; n++) start += new Date(Date.UTC(dateOf(start).getUTCFullYear(), dateOf(start).getUTCMonth() + 1, 0)).getUTCDate();
  const long = new Date(Date.UTC(dateOf(start).getUTCFullYear(), dateOf(start).getUTCMonth() + 1, 0)).getUTCDate();
  const from = start - weekdayOf(start);
  const weeks = Math.ceil((long + weekdayOf(start)) / 7);
  const label = dateOf(start).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  const cell = (d) => {
    const inside = d >= start && d < start + long;
    const evs = S.house.noCalendar ? [] : eventsOn(d);
    const plan = S.house.noCalendar ? null : PLANS.find((p) => d >= p.on && d <= p.ends);
    return `<button class="cell${inside ? "" : " out"}${d < 0 ? " past" : ""}${plan ? " plan" : ""}" data-do="day:${d}" aria-pressed="${S.day === d}" aria-label="${dayName(d)}, ${monthDay(d)}${evs.length ? `, ${evs.map((e) => e.title).join(", ")}` : ""}"><b>${dayNumber(d)}</b>${S.wide ? `<span class="in">${evs.map((e) => `<em>${timeOf(e)} ${esc(e.title)}</em>`).join("")}</span>` : `<span class="dots">${evs.slice(0, 3).map(() => "<i></i>").join("")}</span>`}</button>`;
  };
  return `<div class="month" data-key="month"><div class="mhead"><button class="icon" data-do="months:-1" aria-label="The month before"${S.monthOf ? "" : " disabled"}>${ic("left")}</button><h2>${label}</h2><button class="icon" data-do="months:1" aria-label="The next month">${ic("right")}</button></div>
<div class="wdays">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<span>${d}</span>`).join("")}</div><div class="cells">${Array.from({ length: weeks * 7 }, (_, n) => cell(from + n)).join("")}</div></div>`;
}

/** A day opened up: every event with its place, then each person's own rows. */
function dayRows(d, evs = events(d).length > 0) {
  const own = onDay(S.house, d).filter((i) => !askingSunday(i));
  const group = (who) => own.filter((i) => whoOf(S.house, i) === who);
  const part = (who) => { const list = group(who); return list.length ? `<div class="whose">${face(who, true)}<div class="rows">${list.map((i) => row(i, { take: who === null && i.kind === "task" })).join("")}</div></div>` : ""; };
  return `${evs ? `<div class="evs full">${events(d).map((e) => eventLine(e, true) ).join("")}</div>` : ""}${part(S.me)}${part(them().id)}${part(null)}${own.length || events(d).length ? "" : `<p class="none">Nothing yet.</p>`}<button class="plus" data-do="add:${d}">${ic("add")}<span>Add to ${d === 0 ? "tonight" : d < 7 ? dayName(d) : monthDay(d)}</span></button>`;
}
/** One line for each person, for when every day shows its chores. */
const whoLines = (d) => [S.me, them().id, null].map((who) => {
  const own = onDay(S.house, d).filter((i) => whoOf(S.house, i) === who && !askingSunday(i));
  return own.length ? `<div class="wholine">${face(who, true)}<span>${names(own)}</span></div>` : "";
}).join("");
function dayBlock(d) {
  const isOpen = S.open.has(d);
  const evs = events(d);
  return `<div class="day${isOpen ? " open" : ""}" data-key="d${d}" data-day="${d}"><button class="dayhead" data-do="fold:${d}" aria-expanded="${isOpen}"><span class="d"><b>${shortDay(d)}</b><small>${dayNumber(d)}</small></span><span class="evs">${evs.length ? evs.map((e) => eventLine(e, isOpen)).join("") : `<span class="ev none">${S.house.noCalendar ? "" : "Nothing on the calendar"}</span>`}</span></button>${isOpen ? `<div class="inside">${dayRows(d, false)}</div>` : mine().chores ? `<div class="inside slim">${whoLines(d)}</div>` : ""}</div>`;
}
const planLine = (p) => {
  const left = planLeft(S.house, p.id);
  const now = left.filter((i) => ["now", "ready"].includes(stateOf(S.house, i))).length;
  return `<button class="planline" data-do="plan:${p.id}" data-key="p${p.id}" data-line><span class="d"><b>${monthDay(p.on).split(" ")[0]}</b><small>${dayNumber(p.on)}</small></span><span class="pn"><b>${p.title}</b><small>${now} to do now, ${left.length - now} later</small></span>${progress(planTasks(S.house, p.id).length - left.length, planTasks(S.house, p.id).length)}</button>`;
};
function grabs() {
  const list = upForGrabs(S.house).filter((i) => dueOf(i) < 7);
  return list.length ? `<div class="grabs" data-key="grabs"><h3>Nobody has these yet</h3><div class="rows">${list.map((i) => row(i, { take: true, day: `by ${shortDay(dueOf(i))}`, minutes: false })).join("")}</div></div>` : "";
}
/** Cody asks one thing at a time, and never above the week. */
function codyAsks() {
  if (S.house.offer) return `<div class="codyask" data-key="offer" data-line><span><b>Weekend at the lake</b> is on ${monthDay(39)}. Shall I list what to do before it?</span><button class="take yes" data-do="offer:yes">Yes</button><button class="take" data-do="offer:no">No</button></div>`;
  const made = S.house.items.filter((i) => i.made);
  return made.length && !S.house.noCalendar ? `<div class="codyask" data-key="made" data-line><span>Cody made <b>${made.length} chores</b> that nobody has looked over.</span><button class="take yes" data-do="view:made">Look</button></div>` : "";
}

/** The first page of a new house. */
function welcome() {
  return `<div class="welcome" data-key="welcome"><h2>Start with the house</h2><p>Talk for a few minutes about what needs doing. Cody turns it into chores, and you look them over.</p>${btn("tell", `${ic("mic")} Tell Cody about the house`)}</div>`;
}
const week = () => (S.house.noCalendar ? `<div class="welcome" data-key="nocal"><h2>Your week goes here</h2><p>Connect a calendar, and the next six days show up under the line.</p>${btn("calendar", "Connect a calendar", "q")}</div>` : NEXT.map(dayBlock).join(""));
const foot = () => `<div class="foot" data-key="foot" data-keep="${S.theme}${S.wide}">${footFor(S.theme)}</div>`;
const scene = () => `<div class="top" data-key="top"><div class="scene" data-keep="${S.theme}${S.wide}">${sceneFor(S.theme, S.wide)}</div><h1>${dayName(0)}<span>, ${dateOf(0).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}</span></h1></div>`;

function todayPhone() {
  const evs = events(0);
  return `<main class="page today" data-key="today">${scene()}<section class="now">${evs.length ? `<button class="evs tonight" data-do="evening">${evs.map((e) => eventLine(e)).join("")}</button>` : ""}${tonight()}${askLine()}${theirs()}${S.house.noCalendar ? welcome() : ""}</section>
${line()}<i class="peg" data-key="peg"></i><section class="next">${S.month ? `${month()}<div class="day open picked"><div class="inside"><h3>${dayName(S.day)}, ${monthDay(S.day)}</h3>${S.day === 0 ? `<div class="evs full">${eventsOn(0).map((e) => eventLine(e, true)).join("")}</div>` : dayRows(S.day)}</div></div>` : week()}
${S.month || S.house.noCalendar ? "" : `<button class="also" data-do="chores">${mine().chores ? "Show only events" : "Show everyone's chores too"}</button>${PLANS.map(planLine).join("")}${grabs()}${codyAsks()}`}${foot()}</section></main>`;
}

/** The computer: tonight for both of you on top, and the week you can move things about in. */
function todayWide() {
  const o = them();
  const evs = events(0);
  const board = (d) => {
    const own = (who) => (d === 0 ? [] : onDay(S.house, d).filter((i) => whoOf(S.house, i) === who && !askingSunday(i)));
    const chip = (i) => `<button class="chip${i.doneNow ? " done" : ""}" data-do="chore:${i.id}" data-drag="${i.id}" data-item="${i.id}">${esc(i.title)}</button>`;
    const part = (who) => (own(who).length ? `<div class="whose">${face(who, true)}<div>${own(who).map(chip).join("")}</div></div>` : "");
    return `<div class="col${S.day === d ? " on" : ""}" data-day="${d}" data-drop="day:${d}">${d === 0 ? `<div class="evs">${(S.house.noCalendar ? [] : eventsOn(0)).map((e) => eventLine(e)).join("")}</div><p class="hint">Tonight's chores are above.</p>` : `<div class="evs">${events(d).map((e) => eventLine(e)).join("")}</div>${part(S.me)}${part(o.id)}${part(null)}<button class="plus" data-do="add:${d}" aria-label="Add to ${dayName(d)}">${ic("add")}</button>`}</div>`;
  };
  return `<main class="page today" data-key="today">${scene()}<section class="now"><div class="col1">${evs.length ? `<div class="evs tonight">${evs.map((e) => eventLine(e, true)).join("")}</div>` : ""}${tonight()}</div>
<div class="col2" data-drop="who:${o.id}">${S.house.noCalendar ? "" : `${heading(`${o.name} tonight`)}<div class="rows">${picked(S.house, o.id).filter((i) => !(S.house.ask?.state === "asked" && S.house.ask.to === S.me && S.house.ask.chore === i.id)).map((i) => row(i, { minutes: false })).join("")}</div>${askLine()}${codyAsks()}`}${S.house.noCalendar ? welcome() : ""}</div>
<div class="col3">${S.house.noCalendar ? "" : `${heading("Plans")}${PLANS.map(planLine).join("")}${grabs()}`}</div></section>
${line()}<section class="next">${S.month ? month() : S.house.noCalendar ? week() : `<div class="board">${[0, ...NEXT].map(board).join("")}</div>`}${foot(70)}</section></main>`;
}
export const today = () => (S.wide ? todayWide() : todayPhone());

// ------------------------------------------------------------------- the list

export const VIEWS = [
  ["all", "Everything", {}],
  ["mine", "Mine", { who: "me" }],
  ["theirs", "", { who: "other" }],
  ["waiting", "Waiting", { when: "late" }],
  ["easy", "Low energy", { energy: "low", sort: "quick" }],
  ["grabs", "Nobody has it", { who: "none" }],
  ["p1", "Juno turns 1", { plan: "1" }],
  ["p2", "Beach trip", { plan: "2" }],
  ["sunday", "Asking on Sunday", { sunday: true }],
  ["made", "New from Cody", { made: "unchecked" }],
];
export const viewOf = (id) => VIEWS.find(([v]) => v === id) ?? VIEWS[0];
const viewName = ([id, name]) => (id === "theirs" ? them().name : name);
export function listed() {
  const v = { ...viewOf(mine().view)[2], ...mine().filter };
  const all = pick(S.house, v, S.me);
  return { v, all: v.sunday ? all.filter(askingSunday) : all };
}
const opt = (v, t, on) => `<option value="${v}"${String(on) === String(v) ? " selected" : ""}>${t}</option>`;
export function list() {
  const k = mine();
  const { v, all } = listed();
  const show = rowsShow();
  const changed = Object.entries(k.filter).some(([, val]) => val);
  let last = null;
  const groups = all.map((i) => {
    const g = groupOf(S.house, v, i);
    const top = g !== last && g ? `<h3 data-key="g${g}">${g === "From earlier days" ? "Waiting" : g}</h3>` : "";
    last = g;
    const late = isLate(i) && whoOf(S.house, i) === S.me;
    return `${top}${row(i, { who: show.who, minutes: show.minutes, place: show.area && !S.wide, column: show.area && S.wide, last: show.last, since: late, made: k.view === "made", up: k.view === "sunday" && whoOf(S.house, i) === S.me })}`;
  }).join("");
  const pickers = `<div class="filters" data-key="filters">
<label>Who<select data-filter="who">${opt("", "Anyone", v.who)}${opt("me", "Me", v.who)}${opt("other", them().name, v.who)}${opt("none", "Nobody yet", v.who)}</select></label>
<label>Area<select data-filter="area">${opt("", "Any", v.area)}${S.house.areas.map((a) => opt(a.id, a.name, v.area)).join("")}</select></label>
<label>When<select data-filter="when">${opt("", "Any day", v.when)}${opt("now", "By tonight", v.when)}${opt("week", "This week", v.when)}${opt("done", "Done", v.when)}</select></label>
<label>Tag<select data-filter="tag">${opt("", "Any", v.tag)}${TAGS.map((t) => opt(t.id, t.name, v.tag)).join("")}</select></label>
<label>Sort<select data-filter="sort">${[["due", "By day"], ["area", "By area"], ["who", "By person"], ["quick", "Quickest first"], ["name", "A to Z"], ["last", "Longest ago"]].map(([a, b]) => opt(a, b, v.sort ?? "due")).join("")}</select></label></div>`;
  const rowsMenu = `<div class="rowsmenu" data-key="rowsmenu"><span>Rows show</span>${[["area", "Area"], ["minutes", "Minutes"], ["who", "Person"], ["last", "Last done"]].map(([id, t]) => `<button data-do="rowshow:${id}" aria-pressed="${show[id]}">${show[id] ? ic("tick") : ""}${t}</button>`).join("")}</div>`;
  const views = `<nav class="views" aria-label="Views">${VIEWS.filter(([id]) => S.house.noCalendar ? ["all", "mine"].includes(id) : true).map((x) => `<button data-do="view:${x[0]}" aria-pressed="${k.view === x[0]}">${viewName(x)}${k.view === x[0] && changed ? `<i class="dot" title="Changed since you saved it"></i>` : ""}</button>`).join("")}</nav>`;
  return `<main class="page list" data-key="list"><div class="slim-edge" aria-hidden="true">${edge()}</div><div class="find"><label>${ic("search")}<input type="search" placeholder="Find a chore, a person or a day" value="${esc(k.filter.q ?? "")}" data-filter="q" aria-label="Find"></label><button class="icon" data-do="filters" aria-pressed="${Boolean(S.filters)}" aria-label="Filters and rows">${ic("filter")}</button></div>
${S.wide ? "" : views}${S.wide ? `<div class="split">${views}<div class="table">` : ""}${S.filters ? pickers + rowsMenu : ""}${changed ? `<div class="save" data-key="save"><span>${all.length ? `${all.length} here` : "Nothing here"}</span><button class="take" data-do="saveview:me">Keep it like this for me</button><button class="take" data-do="saveview:both">For both of us</button><button class="take" data-do="clear">Clear</button></div>` : ""}
${k.view === "sunday" && all.length ? `<p class="why">These waited three evenings, so they left tonight's list. Cody asks about each one once, on Sunday.</p>` : ""}
<div class="rows" data-key="listrows">${groups || `<div class="empty"><div class="scene end" data-keep="${S.theme}l">${endFor(S.theme)}</div><p>Nothing here.</p></div>`}</div>${S.wide ? "</div></div>" : ""}</main>`;
}

// ------------------------------------------------------------------- the house

const LINKS = [["History", "What changed, with undo"], ["Notes", "Wi-Fi, shoe sizes, the furnace filter"], ["Plan templates", "Start a plan from one"], ["Perks", "Off. Turn on points to use them"], ["Settings", "Names, notifications, calendars, theme"]];
export function house() {
  const areas = S.house.areas.map((a) => {
    const h = healthOf(S.house, a.id) ?? 0;
    const next = S.house.items.filter((i) => i.area === a.id && stateOf(S.house, i) !== "done").sort(byDue)[0];
    const n = next ? dueOf(next) : null;
    return `<div class="area" data-key="a${a.id}"><button class="who" data-do="owner:${a.id}" aria-label="${person(a.owner)?.name ?? "Nobody"} looks after ${a.name}. Change it">${face(a.owner)}</button><button class="an" data-do="area:${a.id}"><b>${a.name}</b><small>${next ? `Next: ${esc(next.title.toLowerCase())}${n > 0 ? `, ${n === 1 ? "tomorrow" : n < 7 ? dayName(n) : monthDay(n)}` : ""}` : "Nothing yet"}</small></button><span class="fresh">${h > 0.72 ? "Fresh" : h > 0.56 ? "Good" : "Soon"}</span></div>`;
  }).join("");
  return `<main class="page house" data-key="house"><div class="slim-edge" aria-hidden="true">${edge()}</div><div class="cols"><section>${heading("Who looks after what")}<div class="areas">${areas}</div></section>
<section>${S.house.noCalendar ? "" : `${heading("Plans")}${PLANS.map(planLine).join("")}`}
${heading("Going away")}<div class="away"><p>${S.house.paused ? `The house stands still from ${monthDay(24)} to ${monthDay(27)}. ${S.house.paused.length} chores carry on.` : "Pause the house for a trip. Nothing piles up while you're gone."}</p>${btn("pause", S.house.paused ? "Change it" : "Pause the house", "q")}</div>
${heading("Everything else")}<div class="links">${LINKS.map(([t, w]) => `<button data-do="soon:${t}"><b>${t}</b><small>${w}</small></button>`).join("")}</div></section></div>${foot()}</main>`;
}

// ------------------------------------------------------------------- the sheets

const weekPick = (go, on) => `<div class="weekpick">${[0, ...NEXT].map((d) => `<button data-do="${go}:${d}" aria-pressed="${on === d}"><b>${shortDay(d)}</b><small>${dayNumber(d)}</small></button>`).join("")}</div>`;
export const SHEETS = {
  chore({ id }) {
    const i = item(id);
    const who = whoOf(S.house, i);
    const o = them();
    const isMine = who === S.me;
    const onList = tonightFor(S.house, S.me).ids.includes(i.id);
    const due = dueOf(i);
    const kind = i.turns ? "turns" : i.either ? "either" : who === null ? "none" : who;
    const [, why] = reasonFor(S.house, i);
    const whyText = askingSunday(i) ? "It waited three evenings, so it left tonight's list. Cody asks about it on Sunday." : onList && !i.doneNow ? `Picked for tonight. ${esc(why)}.` : due <= 0 && isMine ? "It can wait. Your time tonight is full." : due > 0 ? `Comes up ${due === 1 ? "tomorrow" : due < 7 ? dayName(due) : monthDay(due)}.` : "";
    const acts = [
      btn(`done:${i.id}`, i.doneNow ? "Not done after all" : "Done"),
      i.doneNow ? "" : btn(`start:${i.id}`, `${ic("play")} Start`, "q"),
      i.doneNow ? "" : onList ? btn(`later:${i.id}`, "Not tonight", "q") : isMine ? btn(`pull:${i.id}`, "Do it tonight", "q") : "",
      i.doneNow ? "" : who === null ? btn(`take:${i.id}`, "I'll take it", "q") : btn(`hand:${i.id}`, isMine ? `Ask ${o.name}` : `Do it for ${o.name}`, "q"),
    ].join("");
    const held = waitingFor(S.house, i);
    return sheet(esc(i.title), `${held ? `<p class="why">Waits for "${esc(held.title)}".</p>` : whyText ? `<p class="why">${whyText}</p>` : ""}<div class="acts">${acts}</div>
<h3>Who does it</h3>${choice(`who:${i.id}`, [[1, "Alex"], [2, "Sam"], ...(i.kind === "chore" ? [["turns", "Take turns"], ["either", "Whoever gets to it"]] : [["none", "Nobody yet"]])], kind)}${i.turns ? `<p class="hint">${isMine ? `Your turn now. It's ${o.name}'s once you've done it.` : `${o.name}'s turn now. It's yours after that.`}</p>` : ""}
${i.steps.length ? `<h3>Steps</h3><div class="steps">${i.steps.map((s, k) => `<button data-do="step:${i.id}:${k}" aria-pressed="${s.done}"><i>${s.done ? ic("tick") : ""}</i>${esc(s.text)}</button>`).join("")}</div>` : ""}
<h3>Move this one to</h3>${weekPick(`move:${i.id}`, due < 0 ? 0 : due)}
<dl><div><dt>Comes round</dt><dd>${everyLabel(i)}</dd></div><div><dt>Takes</dt><dd>${stepper(`mins:${i.id}`, i.min ?? 10)}</dd></div>${lastLabel(i) ? `<div><dt>Last done</dt><dd>${lastLabel(i)}</dd></div>` : ""}${i.tags.length ? `<div><dt>Tags</dt><dd>${i.tags.map((t) => tagOf(t).name).join(", ")}</dd></div>` : ""}${i.first ? `<div><dt>Start with</dt><dd>${esc(i.first)}</dd></div>` : ""}</dl>`,
      { under: [planOf(i.plan)?.title ?? areaOf(S.house, i.area)?.name, i.made ? "Made with Cody" : ""].filter(Boolean).join(". "), foot: `<button class="take" data-do="soon:History">What changed</button><button class="take" data-do="remove:${i.id}">Remove</button>` });
  },
  time() {
    const mins = S.house.times[S.me];
    const wd = weekdayOf(0);
    const all = picked(S.house, S.me);
    const rest = canWait(S.house, S.me);
    const asking = S.house.items.filter((i) => askingSunday(i) && whoOf(S.house, i) === S.me);
    return sheet("Your time tonight", `<div class="big">${stepper("tonight", mins[wd])}</div>
<h3>What fits, and why</h3><ol class="whys">${all.map((i) => `<li class="${i.doneNow ? "done" : ""}"><b>${esc(i.title)}</b><span>${esc(S.house.tonight[S.me].pulled.includes(i.id) ? "You added it" : reasonFor(S.house, i)[1])}</span><em>${i.min} min</em></li>`).join("")}</ol>
<p class="hint">Cody fills your time in this order: your minimum list, then what has a date, then what somebody waits on, then what has waited longest. There is always at least one.</p>
${rest.length ? `<h3>Can wait</h3><div class="rows">${rest.map((i) => row(i, { up: true })).join("")}</div>` : ""}${asking.length ? `<p class="hint">${asking.map((i) => `"${esc(i.title)}"`).join(" and ")} waited three evenings, so Cody asks about it on Sunday.</p>` : ""}
<h3>Your usual week</h3><div class="usual">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<div class="${d === wd ? "on" : ""}"><button data-do="usual:${d}:10" aria-label="More on ${d}">${ic("add")}</button><span class="bar"><i style="transform:scaleY(${Math.min(1, mins[d] / 120).toFixed(2)})"></i></span><output>${mins[d]}</output><button data-do="usual:${d}:-10" aria-label="Less on ${d}">${ic("minus")}</button><b>${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]}</b></div>`).join("")}</div>
<p class="hint">Minutes for the house on each evening. Only you set yours.</p>`, { cls: "timesheet" });
  },
  evening() {
    return sheet(`${dayName(0)}, ${monthDay(0)}`, `<div class="evs full">${eventsOn(0).map((e) => `${eventLine(e, true)}<p class="hint">${spanOf(e)}</p>`).join("")}</div>`);
  },
  them() {
    const o = them();
    return sheet(`${o.name} tonight`, `<div class="rows">${picked(S.house, o.id).map((i) => row(i, { minutes: false })).join("")}</div><p class="hint">Tap one to do it for ${o.name}.</p>`);
  },
  plan({ id }) {
    const p = planOf(id);
    const all = planTasks(S.house, id);
    const left = planLeft(S.house, id);
    const now = left.filter((i) => ["now", "ready"].includes(stateOf(S.house, i)));
    const later = left.filter((i) => !now.includes(i));
    const by = (i) => `by ${dueOf(i) < 0 ? shortDay(dueOf(i)) : dueOf(i) < 7 ? shortDay(dueOf(i)) : monthDay(dueOf(i))}`;
    const rows = (items) => `<div class="rows">${items.map((i) => row(i, { who: true, day: by(i), minutes: false, take: false })).join("")}</div>`;
    return sheet(p.title, `${progress(all.length - left.length, all.length)}${now.length ? `<h3>To do now</h3>${rows(now)}` : ""}<h3>Later</h3>${rows(later)}
${p.kind === "trip" ? `<h3>While you're away</h3><div class="away"><p>${S.house.paused ? `The house stands still from ${monthDay(p.on)} to ${monthDay(p.ends)}. ${S.house.paused.length} chores carry on.` : `Pause the house from ${monthDay(p.on)} to ${monthDay(p.ends)}? Nothing piles up.`}</p>${btn("pause", S.house.paused ? "Change it" : "Choose what carries on", "q")}</div>` : ""}`,
      { under: `${dayName(p.on)}, ${monthDay(p.on)}${p.ends > p.on ? ` to ${monthDay(p.ends)}` : ""}. ${p.on} days away`, foot: `<button class="take" data-do="cody:plan${id}">Ask Cody about it</button><button class="take" data-do="add:plan${id}">Add a task</button>` });
  },
  pause() {
    const on = S.sheet.on ?? S.house.paused ?? [22, 23, 18];
    const could = S.house.items.filter((i) => i.kind === "chore" && (i.every === "daily" || (typeof i.every === "number" && i.every <= 3) || i.id === 19)).sort((a, b) => Number(on.includes(b.id)) - Number(on.includes(a.id)) || a.title.localeCompare(b.title));
    return sheet("Pause the house", `<div class="dates"><span><small>From</small><b>${shortDay(24)}, ${monthDay(24)}</b></span><span><small>To</small><b>${shortDay(27)}, ${monthDay(27)}</b></span></div>${choice("pausewho", [["both", "Both of us"], ["me", "Only me"]], S.sheet.who ?? "both")}
<h3>These carry on</h3><div class="ticks">${could.map((i) => `<button data-do="carry:${i.id}" aria-pressed="${on.includes(i.id)}"><i>${on.includes(i.id) ? ic("tick") : ""}</i>${esc(i.title)}</button>`).join("")}</div>
<p class="hint">Paused days never count as waiting. When you're back, chores return over a week and not all on one day.</p>`, { under: "For Beach trip", foot: `${btn("pausesave", "Pause it")}${S.house.paused ? `<button class="take" data-do="pauseoff">Don't pause</button>` : ""}` });
  },
  owner({ id }) {
    const a = S.house.areas.find((x) => x.id === id);
    const o = them();
    const isMine = a.owner === S.me;
    return sheet(a.name, `<p class="why">${isMine ? "You look after it." : `${o.name} looks after it.`} Whoever looks after an area notices what it needs.</p><div class="acts">${isMine ? btn(`giveowner:${id}`, `Ask ${o.name} to take it`) : btn(`takeowner:${id}`, "Offer to take it")}${btn(`area:${id}`, "See its chores", "q")}</div><p class="hint">The other person says yes first. Chores that take turns stay as they are.</p>`);
  },
  add() {
    return sheet("Add", addBody(), { cls: "adding", foot: `${btn("addsave", S.sheet.read?.title ? "Add it" : "Add", S.sheet.text?.trim() ? "" : "off")}<button class="take" data-do="tell">${ic("mic")} Talk or paste a list</button>` });
  },
};

/** What Cody's add box understood, with each piece marked in the line and one tap to undo. */
export function addBody() {
  const { text = "", read = {}, added = [], set = {} } = S.sheet;
  const marks = read.marks ?? [];
  let back = "";
  let at = 0;
  for (const m of [...marks].sort((a, b) => a.at - b.at)) { back += `${esc(text.slice(at, m.at))}<mark>${esc(text.slice(m.at, m.at + m.len))}</mark>`; at = m.at + m.len; }
  back += esc(text.slice(at));
  const get = { ...read, ...set };
  const when = get.every && get.every !== "once" ? everyLabel({ kind: "chore", ...get }) : get.due > 6 ? `By ${monthDay(get.due)}` : null;
  const lines = text.split("\n").filter((l) => l.trim());
  return `<div class="addbox"><div class="under" aria-hidden="true">${back} </div><textarea rows="1" data-add placeholder="Buy wipes by Friday for Sam" aria-label="What needs doing?" data-key="addtext">${esc(text)}</textarea></div>
${lines.length > 1 ? `<div class="got"><p>That's ${lines.length} lines.</p>${btn("tellfrom", "Let Cody sort them")}</div>` : `<div class="got">${marks.length ? marks.map((m, k) => `<button class="gotit" data-do="unmark:${k}" aria-label="${esc(m.says)}. Tap to undo"><b>${esc(m.says)}</b>${ic("close")}</button>`).join("") : `<p>${text.trim() ? "No day in there, so it goes on the list." : "Say when, who and how long in the same line, and it's filled in."}</p>`}</div>`}
<dl class="fields"><div><dt>When</dt><dd>${weekPick("addday", get.every && get.every !== "once" ? -1 : get.due)}</dd></div>${when ? `<div><dt></dt><dd><b>${when}</b></dd></div>` : ""}<div><dt>Who</dt><dd>${choice("addwho", [["none", "Nobody yet"], [1, "Alex"], [2, "Sam"]], get.who ?? "none")}</dd></div><div><dt>Takes</dt><dd>${stepper("addmin", get.min ?? 10)}</dd></div><div><dt>Where</dt><dd><select data-addarea aria-label="Area">${opt("", "Work it out", get.area)}${S.house.areas.map((a) => opt(a.id, a.name, get.area)).join("")}</select></dd></div></dl>
${added.length ? `<h3>Added just now</h3><ul class="added">${added.map((a) => `<li>${ic("tick")} ${esc(a)}</li>`).join("")}</ul>` : ""}`;
}
