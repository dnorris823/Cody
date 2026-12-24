// What is true on the page now. Every device shows the same household, so a
// chore ticked off in one direction is done in all three.

import { dueOf, newHouse, whoOf } from "./model.js";

export const S = {
  house: newHouse(),
  me: 1,
  points: false,
  isNew: false,
  size: "m",
  look: "cascade",
  light: "auto",
  dark: false,
  views: [],
  /** Done a moment ago. They stay in place, struck through, until they fold away. */
  just: new Set(),
  justWho: new Map(),
  justOrder: new Map(),
  asked: new Set(),
  running: null,
  toast: null,
  before: null,
  who: (i) => whoOf(S.house, i),
  /** Where a chore sits in a list of what to do now: the minimum first, then the longest waiting. */
  order: (i) =>
    S.justOrder.get(i.id) ??
    (i.tags.includes("min") ? 0 : 1e6) + (dueOf(i) + 400) * 1e3 + i.title.charCodeAt(0) * 4 + i.title.charCodeAt(1) / 64,
};
