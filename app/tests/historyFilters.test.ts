// Filters and sorting on the History page. Invented people, areas and chores.

import { beforeEach, describe, expect, it } from "vitest";
import * as repo from "../server/repo.ts";
import { DEFAULT_HISTORY_QUERY, historyParams } from "../shared/history.ts";
import type { HistoryEntry } from "../shared/types.ts";
import {
  HISTORY_VIEW_KEY,
  isFiltered,
  readHistoryView,
  writeHistoryView,
} from "../src/lib/historyView.ts";
import { makeApp, testConfig } from "./helpers.ts";

const TZ = testConfig.timezone;
let t: ReturnType<typeof makeApp>;

beforeEach(() => {
  t = makeApp();
  const alex: repo.Actor = { userId: t.alex.id, via: "app" };
  const sam: repo.Actor = { userId: t.sam.id, via: "app" };
  const cody: repo.Actor = { userId: t.alex.id, via: "cody" };
  const kitchen = repo.createArea(t.db, alex, { name: "Kitchen", ownerId: t.alex.id });
  const dishes = repo.createChore(t.db, alex, TZ, {
    title: "Do the dishes",
    areaId: kitchen.id,
    assigneeId: null,
    cadence: "daily",
  });
  repo.createChore(t.db, cody, TZ, {
    title: "Mow the lawn",
    areaId: null,
    assigneeId: t.sam.id,
    cadence: "weekly",
  });
  repo.completeChore(t.db, sam, TZ, dishes.id);
});

const get = (query: Partial<typeof DEFAULT_HISTORY_QUERY>, limit = 100) =>
  t.json<HistoryEntry[]>(
    t.request(
      t.alex,
      `/api/history?${historyParams({ ...DEFAULT_HISTORY_QUERY, ...query }, limit)}`,
    ),
  );
const summaries = (entries: HistoryEntry[]) => entries.map((e) => e.summary);

describe("the history filters", () => {
  it("lists everything newest first by default", async () => {
    const entries = await get({});
    expect(entries.length).toBeGreaterThanOrEqual(4);
    const ids = entries.map((e) => e.id);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
  });

  it("sorts oldest first", async () => {
    const ids = (await get({ order: "oldest" })).map((e) => e.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });

  it("filters by who made the change", async () => {
    const entries = await get({ who: t.sam.id });
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((e) => e.actorId === t.sam.id)).toBe(true);
  });

  it("filters by how the change was made", async () => {
    const byCody = await get({ source: "cody" });
    expect(summaries(byCody)).toEqual([expect.stringContaining("Mow the lawn")]);
    const setup = await get({ source: "system" });
    expect(setup.every((e) => e.via === "system")).toBe(true);
  });

  it("filters by what the change is about", async () => {
    const areas = await get({ what: "areas" });
    expect(areas.length).toBeGreaterThan(0);
    expect(areas.every((e) => e.entity === "area")).toBe(true);
    const chores = await get({ what: "chores" });
    expect(chores.every((e) => e.entity === "chore")).toBe(true);
  });

  it("finds words in the summary, ignoring case, with % and _ taken literally", async () => {
    expect(summaries(await get({ search: "LAWN" }))).toEqual([
      expect.stringContaining("Mow the lawn"),
    ]);
    expect(await get({ search: "%" })).toEqual([]);
    expect(await get({ search: "_" })).toEqual([]);
  });

  it("limits to a time window", async () => {
    const old = new Date(Date.now() - 10 * 86_400_000).toISOString();
    t.db.prepare("UPDATE history SET at = ? WHERE id = (SELECT MIN(id) FROM history)").run(old);
    const all = await get({});
    const week = await get({ when: "week" });
    expect(week.length).toBe(all.length - 1);
    expect((await get({ when: "month" })).length).toBe(all.length);
  });

  it("returns no more than the limit", async () => {
    expect(await get({}, 2)).toHaveLength(2);
  });

  it("offers undo only on the newest change to a thing, even when filtered", async () => {
    // The chore was created by Alex, then completed by Sam. Only the
    // completion is the newest change to it, so a filter that hides the
    // completion must not make the creation look undoable.
    const alexOnly = await get({ who: t.alex.id, what: "chores" });
    const created = alexOnly.find((e) => e.summary.includes("Do the dishes"));
    expect(created?.undoable).toBe(false);
    const samOnly = await get({ who: t.sam.id });
    expect(samOnly.find((e) => e.action === "complete")?.undoable).toBe(true);
  });

  it("refuses a bad filter", async () => {
    const res = await t.request(t.alex, "/api/history?what=planets");
    expect(res.status).toBe(400);
  });
});

describe("the saved history view", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    globalThis.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    } as Storage;
  });

  it("keeps the filters but not the search words", () => {
    writeHistoryView({ ...DEFAULT_HISTORY_QUERY, what: "perks", search: "movie" });
    expect(readHistoryView()).toEqual({ ...DEFAULT_HISTORY_QUERY, what: "perks" });
  });

  it("falls back to the defaults when the saved value is broken", () => {
    store.set(HISTORY_VIEW_KEY, JSON.stringify({ ...DEFAULT_HISTORY_QUERY, what: "planets" }));
    expect(readHistoryView()).toEqual(DEFAULT_HISTORY_QUERY);
  });

  it("knows when the list is filtered, ignoring the sort", () => {
    expect(isFiltered({ ...DEFAULT_HISTORY_QUERY, order: "oldest" })).toBe(false);
    expect(isFiltered({ ...DEFAULT_HISTORY_QUERY, search: "dishes" })).toBe(true);
  });
});
