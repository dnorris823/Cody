// What is true on the page now, and the few ways it changes.

import { emptyHouse, newHouse, other, person } from "./model.js";

/** What each person's rows show and where they left the list. Each of them has their own. */
const kept = () => ({ rows: { area: false, minutes: true, who: true, last: false }, wideRows: { area: true, minutes: true, who: true, last: true }, view: "all", filter: {}, chores: false });

export const S = {
  house: newHouse(),
  me: 1,
  theme: "wonderland",
  mode: "light",
  /** Minutes since midnight, for the light in the scene. It is 5:40 in the household. */
  clock: 17 * 60 + 40,
  wide: false,
  page: "today",
  /** The day the line points at, and whether the month is open. */
  day: 0,
  month: false,
  monthOf: 0,
  open: new Set(),
  rest: false,
  sheet: null,
  chat: [],
  running: null,
  toast: null,
  before: null,
  just: null,
  kept: { 1: kept(), 2: kept() },
  shared: null,
};
export const mine = () => S.kept[S.me];
export const them = () => other(S.me);
export const meNow = () => person(S.me);

/** Changes the household, and keeps what it was so one tap can put it back. */
export function change(text, act, { undo = true } = {}) {
  const before = structuredClone(S.house);
  act(S.house);
  S.before = undo ? before : null;
  S.toast = text ? { text, undo } : null;
}
export function undo() {
  if (S.before) S.house = S.before;
  S.before = null;
  S.toast = null;
  S.just = null;
}
export function startOver(isNew = false) {
  Object.assign(S, { house: isNew ? emptyHouse() : newHouse(), me: 1, page: "today", day: 0, month: false, monthOf: 0, open: new Set(), rest: false, sheet: null, chat: [], running: null, toast: null, before: null, just: null, kept: { 1: kept(), 2: kept() }, shared: null });
}
