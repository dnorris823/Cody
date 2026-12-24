// What the mock knows about the household: when each thing is due, whose it is, and
// what fits tonight. The due rules are the app's own, and measure/ checks them against
// the real app. What fits tonight is new. Days are counted from today, so 0 is today.

import { AREAS, ASK, CALENDARS, CHORES, EVENTS, OFFER, PEOPLE, PLANS, TAGS, TASKS, TIMES, TODAY } from "./household.js";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function dateOf(offset) {
  const d = new Date(`${TODAY}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d;
}
export const weekdayOf = (offset) => dateOf(offset).getUTCDay();
export const dayName = (offset) => DAYS[weekdayOf(offset)];
export const shortDay = (offset) => dayName(offset).slice(0, 3);
export const monthDay = (offset) => `${MONTHS[dateOf(offset).getUTCMonth()]} ${dateOf(offset).getUTCDate()}`;
export const dayNumber = (offset) => dateOf(offset).getUTCDate();

export function newHouse() {
  const items = [
    ...CHORES.map((c) => ({ ...c, kind: "chore", tags: [...c.tags], steps: (c.steps ?? []).map((text) => ({ text, done: false })) })),
    ...TASKS.map((t) => ({ ...t, kind: "task", every: "once", tags: [...t.tags], steps: [] })),
    ...PLANS.flatMap((p) =>
      p.tasks.map((t) => ({ ...t, kind: "task", every: "once", plan: p.id, area: null, energy: "medium", tags: [], steps: [], due: p.on + t.due, from: p.on + t.due - (t.show ?? 7) })),
    ),
  ];
  return {
    items,
    areas: AREAS.map((a) => ({ ...a })),
    ask: { ...ASK, state: "asked" },
    offer: { ...OFFER },
    times: Object.fromEntries(Object.entries(TIMES).map(([who, days]) => [who, [...days]])),
    tonight: {},
    nextId: 100,
  };
}
/** A house on its first day: two people, one area, one chore, no calendar yet. */
export function emptyHouse() {
  const house = newHouse();
  house.items = house.items.filter((i) => i.id === 1);
  house.areas = house.areas.filter((a) => a.id === 1);
  return { ...house, ask: null, offer: null, noCalendar: true };
}

export const person = (id) => PEOPLE.find((p) => p.id === id) ?? null;
export const other = (me) => PEOPLE.find((p) => p.id !== me);
export const calendar = (id) => CALENDARS.find((c) => c.id === id);
export const tagOf = (id) => TAGS.find((t) => t.id === id);
export const planOf = (id) => PLANS.find((p) => p.id === id) ?? null;
export const find = (house, id) => house.items.find((i) => i.id === id);
export const areaOf = (house, id) => house.areas.find((a) => a.id === id) ?? null;

/** Whose it is this time: whoever took it, else the person set, else the area's owner. */
export function whoOf(house, item) {
  if (house.ask?.state === "taken" && house.ask.chore === item.id) return house.ask.to;
  if (item.either) return null; // Whoever gets to it.
  return item.who ?? areaOf(house, item.area)?.owner ?? null;
}

/** The day it is due next, counted from today. Below 0 has waited since then. */
export function dueOf(item) {
  if (item.moved !== undefined) return item.moved; // Someone moved this round to another day.
  if (item.kind === "task") return item.due ?? item.from ?? item.added ?? 0;
  if (item.ago === null || item.ago === undefined) {
    if (item.weekday === undefined) return 0;
    return (item.weekday - weekdayOf(0) + 7) % 7;
  }
  if (item.every === "daily") return 1 - item.ago;
  if (typeof item.every === "number") return item.every - item.ago;
  if (item.weekday === undefined) return 7 - item.ago;
  let day = 1 - item.ago;
  while (weekdayOf(day) !== item.weekday) day++;
  return day;
}

const finished = (item) => item.kind === "task" && Boolean(item.done);
export function waitingFor(house, item) {
  if (finished(item) || (item.kind === "chore" && dueOf(item) > 0)) return null;
  for (const id of item.waits ?? []) {
    const first = find(house, id);
    if (first.kind === "task" ? !first.done : first.ago >= item.ago) return first;
  }
  return null;
}
export const holdsUp = (house, item) => house.items.filter((i) => (i.waits ?? []).includes(item.id));

/** "done", "waiting", "now", "ready" (can be done early) or "later". */
export function stateOf(house, item) {
  if (finished(item)) return "done";
  if (waitingFor(house, item)) return "waiting";
  if (dueOf(item) <= 0) return "now";
  return item.kind === "task" && (item.from ?? -99) <= 0 ? "ready" : "later";
}
export const isLate = (item) => !finished(item) && dueOf(item) < 0 && !item.flexible;

// ---------------------------------------------------------------- what fits tonight

/** A chore that slipped three times is off the nightly list, and Cody asks about it on Sunday. */
export const askingSunday = (item) => (item.slips ?? 0) >= 3 && !item.tags.includes("min") && item.due === undefined && !finished(item);

/** Why Cody would pick it, best reason first. The number is its place in the order. */
export function reasonFor(house, item) {
  if (item.tags.includes("min")) return [0, "On your minimum list"];
  if (item.kind === "task" && item.due !== undefined) return [1, item.due < 0 ? `Was due ${dayName(item.due)}` : "Due today"];
  const next = holdsUp(house, item).find((i) => dueOf(i) <= 0 && !finished(i));
  if (next) return [2, `"${next.title}" waits on it`];
  const due = dueOf(item);
  return [3, due < 0 ? `Waiting since ${dayName(due)}` : "Its day is today"];
}
const inOrder = (house) => (a, b) => reasonFor(house, a)[0] - reasonFor(house, b)[0] || dueOf(a) - dueOf(b) || Number(Boolean(a.flexible)) - Number(Boolean(b.flexible)) || a.title.localeCompare(b.title);

/**
 * Tonight's list for one person: Minimum chores, then what has a date, then what
 * somebody else waits on, then what has waited longest, until their time is full.
 * It is worked out once and kept, so ticking one off never pulls another one in.
 */
export function tonightFor(house, who) {
  if (house.tonight[who]) return house.tonight[who];
  const time = house.times[who][weekdayOf(0)];
  const could = nowFor(house, who).filter((i) => !askingSunday(i)).sort(inOrder(house));
  const ids = [];
  let used = 0;
  for (const i of could) {
    if (i.tags.includes("min") || used + (i.min ?? 10) <= time || !ids.length) {
      ids.push(i.id);
      used += i.min ?? 10;
    }
  }
  house.tonight[who] = { ids, pulled: [], pushed: [] };
  return house.tonight[who];
}
/** What is on tonight's list, done or not. */
export const picked = (house, who) => tonightFor(house, who).ids.map((id) => find(house, id)).filter(Boolean);
/** Due by tonight, and not on the list. */
export const canWait = (house, who) => {
  const { ids } = tonightFor(house, who);
  return nowFor(house, who).filter((i) => !ids.includes(i.id) && !askingSunday(i)).sort(inOrder(house));
};
/** Works tonight out again, for when the time changes. */
export const refit = (house, who) => { delete house.tonight[who]; };

const first = (item) => (item.tags.includes("min") ? 0 : 1);
export const byDue = (a, b) => first(a) - first(b) || dueOf(a) - dueOf(b) || a.title.localeCompare(b.title);

/** What one person has to do by tonight. */
export const nowFor = (house, who) =>
  house.items.filter((i) => stateOf(house, i) === "now" && whoOf(house, i) === who).sort(byDue);
export const waitingToday = (house, who) =>
  house.items.filter((i) => stateOf(house, i) === "waiting" && dueOf(i) <= 0 && whoOf(house, i) === who);
/** Tasks nobody has that could be done now. */
export const upForGrabs = (house) =>
  house.items
    .filter((i) => i.kind === "task" && whoOf(house, i) === null && ["now", "ready"].includes(stateOf(house, i)))
    .sort((a, b) => dueOf(a) - dueOf(b));
export const doneToday = (house, who) => house.items.filter((i) => i.doneNow === who || (i.kind === "chore" && i.ago === 0 && !i.doneNow && whoOf(house, i) === who));
/** Takes a chore off tonight, or puts one on. */
export function push(house, who, id) {
  const t = tonightFor(house, who);
  t.ids = t.ids.filter((n) => n !== id);
  t.pushed.push(id);
}
export function pull(house, who, id) {
  const t = tonightFor(house, who);
  if (!t.ids.includes(id)) t.ids.push(id);
  t.pulled.push(id);
}
/** The next day a chore comes back by itself after "Not tonight". */
export function nextDayFor(item) {
  if (item.kind === "chore" && item.every === "weekly" && item.weekday !== undefined) return 7;
  return 1;
}
export function finish(house, item, who) {
  item.doneNow = who;
  if (item.kind === "task") item.done = who;
  else { item.agoBefore = item.ago; item.ago = 0; item.moved = undefined; if (item.turns) item.who = other(whoOf(house, item)).id; }
}
/** Everything that falls on one later day. Daily chores only ever show on today. */
export const onDay = (house, day) =>
  house.items
    .filter((i) => i.every !== "daily" && !finished(i) && dueOf(i) === day)
    .sort((a, b) => (whoOf(house, a) ?? 9) - (whoOf(house, b) ?? 9) || a.title.localeCompare(b.title));

const clock = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}${m || h < 12 ? `:${String(m).padStart(2, "0")}` : ":00"}`;
};
export const timeOf = (e) => (e.at ? clock(e.at) : "");
export const spanOf = (e) => {
  if (!e.at) return e.days > 1 ? `${monthDay(e.day)} to ${monthDay(e.day + e.days - 1)}` : "All day";
  const half = (t) => (Number(t.split(":")[0]) < 12 ? "a.m." : "p.m.");
  return half(e.at) === half(e.to) ? `${clock(e.at)} to ${clock(e.to)} ${half(e.to)}` : `${clock(e.at)} ${half(e.at)} to ${clock(e.to)} ${half(e.to)}`;
};
export const eventsOn = (day) =>
  EVENTS.filter((e) => day >= e.day && day < e.day + (e.days ?? 1)).sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
/** The other event at the same time, if there is one. */
export const clashOf = (e) =>
  e.at ? (EVENTS.find((o) => o.id !== e.id && o.day === e.day && o.at && o.at < e.to && e.at < o.to) ?? null) : null;
/** What is still to come today. It is 5:40 in the afternoon. */
export const eventsTonight = () => eventsOn(0).filter((e) => e.to > "17:40");

export const planTasks = (house, id) => house.items.filter((i) => i.plan === id).sort((a, b) => dueOf(a) - dueOf(b));
export const planLeft = (house, id) => planTasks(house, id).filter((i) => !i.done);

export const minutes = (items) => items.reduce((sum, i) => sum + (i.min ?? 10), 0);
export function lasts(min) {
  if (min < 60) return `${min} min`;
  const rest = min % 60;
  return rest ? `${Math.floor(min / 60)} h ${rest} min` : `${min / 60} h`;
}
/** One person's minutes on each of seven days, from today. Later days count what comes back every day. */
export const weekOf = (house, who) =>
  Array.from({ length: 7 }, (_, n) =>
    minutes(n === 0 ? picked(house, who).filter((i) => !i.doneNow) : house.items.filter((i) => !finished(i) && whoOf(house, i) === who && (i.every === "daily" || dueOf(i) === n))),
  );
/** How fresh an area is, from 0 to 1. */
export function healthOf(house, id) {
  const own = house.items.filter((i) => i.area === id && i.kind === "chore");
  if (!own.length) return null;
  const each = own.map((i) => {
    const gap = i.every === "daily" ? 1 : i.every === "weekly" ? 7 : i.every;
    return Math.max(0, Math.min(1, 1 - ((i.ago ?? 0) / gap) * 0.5));
  });
  return each.reduce((a, b) => a + b, 0) / each.length;
}

export function everyLabel(i) {
  if (i.kind === "task") return "Once";
  const base =
    i.every === "daily" ? "Every day" : i.every === 30 ? "Every month" : typeof i.every === "number" ? `Every ${i.every} days` : i.weekday === undefined ? "Every week" : `Every ${DAYS[i.weekday]}`;
  return i.flexible ? `${base} or so` : base;
}
export const dueLabel = (day) =>
  day === 0 ? "today" : day === 1 ? "tomorrow" : day === -1 ? "yesterday" : day > 1 && day < 7 ? shortDay(day) : day < 0 && day > -7 ? shortDay(day) : monthDay(day);
export const sinceLabel = (day) => `since ${day > -7 ? shortDay(day) : monthDay(day)}`;
export const lastLabel = (i) =>
  i.kind === "task" || i.ago === null || i.ago === undefined ? "" : i.ago === 0 ? "today" : i.ago === 1 ? "yesterday" : `${i.ago} days ago`;

/** What it pays, for people who turned points on. */
export const pointsOf = (i) => ({ low: 1, medium: 2, high: 3 })[i.energy] + Math.min(1, Math.floor((i.min ?? 0) / 15)) + (i.tags.includes("min") ? 1 : 0) + (i.tags.includes("yuck") ? 2 : 0);

/** The chores and tasks one view shows, in its order. */
export function pick(house, view, me) {
  const words = (view.q ?? "").trim().toLowerCase();
  const who = view.who === "me" ? me : view.who === "other" ? other(me).id : view.who;
  const shown = house.items.filter((i) => {
    const state = stateOf(house, i);
    const due = dueOf(i);
    if (view.when === "done" ? !(state === "done" || (i.kind === "chore" && i.ago === 0)) : state === "done") return false;
    if (view.when === "now" && !(due <= 0)) return false;
    if (view.when === "late" && !isLate(i)) return false;
    if (view.when === "late" && askingSunday(i)) return false;
    if (view.when === "week" && due > 6) return false;
    if (view.when === "thu" && due !== 2) return false;
    if (who === "none" ? whoOf(house, i) !== null : who && who !== "all" && whoOf(house, i) !== Number(who)) return false;
    if (view.area && view.area !== "all" && i.area !== Number(view.area)) return false;
    if (view.plan === "none" ? i.plan : view.plan && view.plan !== "all" && i.plan !== Number(view.plan)) return false;
    if (view.tag && view.tag !== "all" && !i.tags.includes(view.tag)) return false;
    if (view.kind && view.kind !== "all" && i.kind !== view.kind) return false;
    if (view.energy && view.energy !== "all" && i.energy !== view.energy) return false;
    if (view.max && (i.min ?? 99) > view.max) return false;
    if (view.made === "unchecked" && !i.made) return false;
    if (words) {
      const text = [i.title, areaOf(house, i.area)?.name, person(whoOf(house, i))?.name, planOf(i.plan)?.title, due > 0 && due < 7 ? dayName(due) : due <= 0 ? "today now" : "", everyLabel(i)].join(" ").toLowerCase();
      if (!words.split(/\s+/).every((w) => text.includes(w))) return false;
    }
    return true;
  });
  const place = (i) => planOf(i.plan)?.title ?? areaOf(house, i.area)?.name ?? "No area";
  const order = {
    due: (a, b) => dueOf(a) - dueOf(b) || byDue(a, b),
    quick: (a, b) => (a.min ?? 99) - (b.min ?? 99) || byDue(a, b),
    area: (a, b) => place(a).localeCompare(place(b)) || dueOf(a) - dueOf(b),
    who: (a, b) => (whoOf(house, a) ?? 9) - (whoOf(house, b) ?? 9) || dueOf(a) - dueOf(b),
    name: (a, b) => a.title.localeCompare(b.title),
    last: (a, b) => (b.ago ?? -1) - (a.ago ?? -1),
    points: (a, b) => pointsOf(b) - pointsOf(a) || byDue(a, b),
  }[view.sort ?? "due"];
  return shown.sort(order);
}
/** The heading a row sits under, for the sorts that have headings. */
export function groupOf(house, view, i) {
  const sort = view.sort ?? "due";
  if (sort === "area") return planOf(i.plan)?.title ?? areaOf(house, i.area)?.name ?? "No area";
  if (sort === "who") return person(whoOf(house, i))?.name ?? "Nobody yet";
  if (sort !== "due") return null;
  const due = dueOf(i);
  if (due < 0 && !i.flexible) return "From earlier days";
  if (due <= 0) return "Today";
  if (due === 1) return "Tomorrow";
  if (due < 7) return `${dayName(due)}, ${monthDay(due)}`;
  return due < 14 ? "Next week" : "Later";
}

/**
 * Reads a typed line the way the add box does. Plain rules on the phone: it
 * doesn't ask Cody, so it is free and works at once. `marks` says which words it
 * understood, and `not` holds the ones somebody turned back into plain words.
 */
export function readLine(text, house, not = []) {
  let rest = text;
  const out = { every: "once", marks: [] };
  const take = (re, use, says) => {
    const m = rest.match(re);
    if (!m || not.includes(m[0].trim().toLowerCase())) return false;
    use(m);
    const lead = m[0].length - m[0].trimStart().length;
    out.marks.push({ at: m.index + lead, len: m[0].trim().length, word: m[0].trim().toLowerCase(), says: says() });
    rest = rest.slice(0, m.index) + " ".repeat(m[0].length) + rest.slice(m.index + m[0].length);
    return true;
  };
  const repeat = () => everyLabel({ kind: "chore", ...out });
  const byDay = () => (out.due === 0 ? "Tonight" : out.due < 7 ? `By ${dayName(out.due)}` : `By ${monthDay(out.due)}`);
  const dayFrom = (word) => {
    const w = word.toLowerCase();
    if (w === "today" || w === "tonight") return 0;
    if (w === "tomorrow") return 1;
    const target = DAYS.findIndex((d) => d.toLowerCase().startsWith(w.slice(0, 3)));
    return (target - weekdayOf(0) + 7) % 7 || 7;
  };
  const names = "sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?";
  const repeats =
    take(/\bevery\s+(\d+)\s+days?\b/i, (m) => (out.every = Math.min(30, Math.max(2, Number(m[1])))), repeat) ||
    take(new RegExp(`\\bevery\\s+(${names})\\b`, "i"), (m) => {
      out.every = "weekly";
      out.weekday = DAYS.findIndex((d) => d.toLowerCase().startsWith(m[1].toLowerCase().slice(0, 3)));
    }, repeat) ||
    take(/\b(every day|daily)\b/i, () => (out.every = "daily"), repeat) ||
    take(/\b(every week|weekly)\b/i, () => (out.every = "weekly"), repeat) ||
    take(/\b(every month|monthly)\b/i, () => (out.every = 30), repeat);
  if (!repeats) {
    take(new RegExp(`\\b(?:by |on |due )?(today|tonight|tomorrow|${names})\\b`, "i"), (m) => (out.due = dayFrom(m[1])), byDay) ||
      take(/\b(?:by |on |due )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})\b/i, (m) => {
        const month = MONTHS.findIndex((x) => x.toLowerCase() === m[1].toLowerCase());
        const day = Math.round((Date.UTC(2027, month, Number(m[2]), 12) - dateOf(0)) / 864e5);
        out.due = day;
      }, byDay);
  }
  take(/\b(\d{1,3})\s*(?:min|mins|minutes)\b/i, (m) => (out.min = Number(m[1])), () => `${out.min} min`);
  take(new RegExp(`\\bfor (${PEOPLE.map((p) => p.name).join("|")})\\b|\\b(${PEOPLE.map((p) => p.name).join("|")})\\s*$`, "i"), (m) => {
    out.who = PEOPLE.find((p) => p.name.toLowerCase() === (m[1] ?? m[2]).toLowerCase()).id;
  }, () => `For ${person(out.who).name}`);
  const area = house.areas.find((a) => new RegExp(`\\b${a.name.replace(/s$/, "")}s?\\b`, "i").test(rest));
  if (area) out.area = area.id; // The word stays in the name.
  const title = rest.replace(/\s+/g, " ").trim();
  out.title = title.charAt(0).toUpperCase() + title.slice(1);
  return out;
}
