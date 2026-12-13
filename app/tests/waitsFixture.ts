// Short names for the writes the tests about waits make over and over. Invented
// people only. Set the clock before calling `waitsFixture`.

import * as repo from "../server/repo.ts";
import { undo } from "../server/undo.ts";
import type { HistoryEntry } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

export const tz = "America/Los_Angeles";

/** Midday in Los Angeles on a date. */
export const on = (ymd: string) => new Date(`${ymd}T20:00:00Z`);

export const titles = (list: readonly { title: string }[]) => list.map((c) => c.title);

export function waitsFixture() {
  const t = makeApp();
  const { db } = t;
  const alex: repo.Actor = { userId: t.alex.id, via: "app" };
  const sam: repo.Actor = { userId: t.sam.id, via: "app" };
  const history = () => repo.listHistory(db, 100, t.alex.id);
  const latest = () => history()[0] as HistoryEntry;
  const get = (id: number) => repo.getChore(db, id, tz, t.alex.id);
  return {
    t,
    alex,
    sam,
    history,
    latest,
    get,
    undoLatest: () => undo(db, alex, tz, latest().id),
    /** A task of Alex's, unless the fields say otherwise. */
    add: (title: string, fields: Partial<repo.ChoreInput> = {}) =>
      repo.createChore(db, alex, tz, {
        title,
        areaId: null,
        assigneeId: t.alex.id,
        cadence: "once",
        ...fields,
      }).id,
    chores: () => repo.listChores(db, tz, t.alex.id),
    /** `id` waits for each of the others. */
    wait: (id: number, ...forIds: number[]) => {
      for (const first of forIds) repo.addWait(db, alex, tz, id, first);
    },
    done: (id: number, who = alex) => repo.completeChore(db, who, tz, id),
    /** "Show from" and "Due by". */
    days: (id: number) => [get(id).startsOn, get(id).dueOn],
  };
}
