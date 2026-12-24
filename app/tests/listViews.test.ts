// The full list: which chores show, in what order, and the views people save. Invented
// people and chores only.

import { beforeEach, describe, expect, it } from "vitest";
import * as repo from "../server/repo.ts";
import {
  changedFrom,
  EVERYTHING,
  headingOf,
  type ListFilters,
  type ListView,
  type ListWorld,
  listed,
} from "../shared/listView.ts";
import type { Chore } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const NONE = {
  areaId: null,
  assigneeId: null,
  effectiveAssigneeId: null,
  cadence: "weekly",
  flexible: false,
  tags: [],
  energy: "medium",
  firstStep: null,
  lastDoneAt: null,
  due: false,
  waiting: false,
  movedTo: null,
  dueOn: null,
  closed: null,
  estimateMinutes: null,
  plan: null,
  made: null,
};
let made = 0;
/** A chore that falls due on `day`. May 5, 2027 is today, and a Wednesday. */
const chore = (title: string, day: string | null, more: object = {}): Chore =>
  ({
    ...NONE,
    id: ++made,
    title,
    due: day !== null && day <= "2027-05-05",
    points: { dueOn: day, now: 0 },
    ...more,
  }) as unknown as Chore;

const world: ListWorld = {
  today: "2027-05-05",
  meId: 1,
  areaName: (id) => (id === 7 ? "Kitchen" : undefined),
  personName: (id) => (id === 1 ? "Alex" : id === 2 ? "Sam" : undefined),
  asking: new Set(),
  doneToday: (c) => !c.due && (c.lastDoneAt ?? "") > "2027-05-05",
};
const titles = (all: Chore[], filters: Partial<ListFilters> = {}, search = "") =>
  listed(all, { ...EVERYTHING, ...filters }, search, world).map((c) => c.title);
const heading = (c: Chore, filters: Partial<ListFilters> = {}) =>
  headingOf(c, { ...EVERYTHING, ...filters }, world);

describe("the list", () => {
  it("puts what a finished plan left behind under its own heading, and never tonight", () => {
    const left = chore("Pack the tent", "2027-05-01", {
      cadence: "once",
      dueOn: "2027-05-01",
      due: false,
      plan: { id: 3, title: "Lake weekend", eventOn: "2027-05-02", endsOn: "2027-05-03" },
    });
    const all = [left, chore("Today", "2027-05-05"), chore("Tomorrow", "2027-05-06")];
    expect(titles(all)).toEqual(["Today", "Pack the tent", "Tomorrow"]);
    expect(heading(left)).toBe("Left over from a plan");
    expect(titles(all, { show: "tonight" })).toEqual(["Today"]);
    expect(titles(all, {}, "tonight")).toEqual(["Today"]);
  });

  it("never shows a heading twice", () => {
    const all = [
      chore("Late", "2027-05-01"),
      chore("Flexible", "2027-05-02", { flexible: true }),
      chore("Later", "2027-05-03"),
      chore("Today", "2027-05-05"),
    ];
    const shown = listed(all, EVERYTHING, "", world);
    expect(shown.map((c) => [heading(c), c.title])).toEqual([
      ["Waiting", "Late"],
      ["Waiting", "Later"],
      ["Today", "Flexible"],
      ["Today", "Today"],
    ]);
  });

  it("goes by day, with a heading for each", () => {
    const all = [
      chore("Next month", "2027-06-05"),
      chore("Next week", "2027-05-13"),
      chore("Friday", "2027-05-07"),
      chore("Tomorrow", "2027-05-06"),
      chore("Whenever", "2027-04-01", { cadence: "once" }),
      chore("Today", "2027-05-05"),
      chore("Flexible", "2027-05-04", { flexible: true }),
      chore("Late", "2027-05-01"),
    ];
    const shown = listed(all, EVERYTHING, "", world);
    expect(shown.map((c) => [heading(c), c.title])).toEqual([
      ["Waiting", "Late"],
      ["Today", "Flexible"],
      ["Today", "Today"],
      ["Any day", "Whenever"],
      ["Tomorrow", "Tomorrow"],
      ["Friday, May 7", "Friday"],
      ["Next week", "Next week"],
      ["Later", "Next month"],
    ]);
  });

  it("narrows by person, and a shared view means whoever looks", () => {
    const all = [
      chore("Mine", "2027-05-05", { effectiveAssigneeId: 1 }),
      chore("Sam's", "2027-05-05", { effectiveAssigneeId: 2 }),
      chore("Nobody's", "2027-05-05"),
    ];
    expect(titles(all, { who: "mine" })).toEqual(["Mine"]);
    expect(titles(all, { who: 2 })).toEqual(["Sam's"]);
    expect(titles(all, { who: "nobody" })).toEqual(["Nobody's"]);
  });

  it("narrows by area, tag, energy and kind, with one for none", () => {
    const tag = { id: 4, name: "Outside", points: 0, goesFirst: false, builtin: false };
    const all = [
      chore("Rake", "2027-05-05", { areaId: 7, tags: [tag], energy: "high" }),
      chore("Call", "2027-05-05", { cadence: "once" }),
    ];
    expect(titles(all, { area: 7 })).toEqual(["Rake"]);
    expect(titles(all, { area: "none" })).toEqual(["Call"]);
    expect(titles(all, { tag: 4 })).toEqual(["Rake"]);
    expect(titles(all, { tag: "none" })).toEqual(["Call"]);
    expect(titles(all, { energy: "high" })).toEqual(["Rake"]);
    expect(titles(all, { kind: "tasks" })).toEqual(["Call"]);
  });

  it("knows what waits, what is for tonight, and what Cody asks about on Sunday", () => {
    const late = chore("Late", "2027-05-01");
    const all = [
      late,
      chore("Flexible", "2027-05-01", { flexible: true }),
      chore("Whenever", "2027-05-01", { cadence: "once" }),
      chore("Friday", "2027-05-07"),
      chore("In 9 days", "2027-05-14"),
      chore("Held", "2027-05-05", { due: false, waiting: true }),
    ];
    expect(titles(all, { show: "waiting" })).toEqual(["Late"]);
    expect(titles(all, { show: "tonight" })).toEqual(["Late", "Flexible", "Whenever"]);
    expect(titles(all, { show: "week" })).toEqual(["Late", "Flexible", "Whenever", "Friday"]);
    const asked = { ...world, asking: new Set([late.id]) };
    expect(listed(all, { ...EVERYTHING, show: "sunday" }, "", asked)).toEqual([late]);
  });

  it("hides a finished task, except under Done", () => {
    const all = [
      chore("Bought", null, { cadence: "once", lastDoneAt: "2027-05-04T20:00:00Z" }),
      chore("Swept", "2027-05-11", { lastDoneAt: "2027-05-05T20:00:00Z" }),
      chore("Never", "2027-05-05"),
    ];
    expect(titles(all)).toEqual(["Never", "Swept"]);
    expect(titles(all, { show: "done" })).toEqual(["Swept", "Bought"]);
  });

  it("keeps what was done today under its own heading, a finished task too", () => {
    const bought = chore("Bought", null, { cadence: "once", lastDoneAt: "2027-05-05T18:00:00Z" });
    const all = [bought, chore("Tomorrow", "2027-05-06"), chore("Today", "2027-05-05")];
    expect(titles(all)).toEqual(["Today", "Bought", "Tomorrow"]);
    expect(heading(bought)).toBe("Done today");
    expect(titles(all, { show: "waiting" })).toEqual([]);
  });

  it("finds every word, in the title, the place, the person or the day", () => {
    const all = [
      chore("Wipe the counters", "2027-05-07", { areaId: 7, effectiveAssigneeId: 2 }),
      chore("Wipe the table", "2027-05-05"),
    ];
    expect(titles(all, {}, "wipe")).toHaveLength(2);
    expect(titles(all, {}, "kitchen sam")).toEqual(["Wipe the counters"]);
    expect(titles(all, {}, "friday")).toEqual(["Wipe the counters"]);
    expect(titles(all, {}, "wipe today")).toEqual(["Wipe the table"]);
    expect(titles(all, {}, "wipe garage")).toEqual([]);
  });

  it("sorts, and puts what has no area, person or time last", () => {
    const all = [
      chore("B", "2027-05-05"),
      chore("A", "2027-05-06", { areaId: 7, effectiveAssigneeId: 2, estimateMinutes: 5 }),
    ];
    for (const sort of ["area", "who", "quickest", "name"] as const) {
      expect(titles(all, { sort }), sort).toEqual(["A", "B"]);
    }
    const [b, a] = all as [Chore, Chore];
    expect([heading(a, { sort: "area" }), heading(b, { sort: "area" })]).toEqual([
      "Kitchen",
      "No area",
    ]);
    expect(heading(b, { sort: "who" })).toBe("Nobody yet");
    expect(heading(a, { sort: "name" })).toBeNull();
  });
});

describe("saved views", () => {
  let t: ReturnType<typeof makeApp>;
  beforeEach(() => {
    t = makeApp();
  });
  const views = (user: typeof t.alex) => t.json<ListView[]>(t.request(user, "/api/views"));
  const save = (user: typeof t.alex, body: object) =>
    t.request(user, "/api/views", "POST", { filters: {}, forAll: false, ...body });

  it("keeps only what differs from everything", () => {
    expect(changedFrom(EVERYTHING, { ...EVERYTHING, who: "mine", sort: "name" })).toEqual({
      who: "mine",
      sort: "name",
    });
  });

  it("shows your own and the ones for everyone", async () => {
    await save(t.alex, { name: "Quick ones", filters: { sort: "quickest" } });
    await save(t.sam, { name: "Outside", filters: { area: 3 }, forAll: true });
    expect(await views(t.alex)).toMatchObject([
      { name: "Quick ones", userId: t.alex.id, filters: { sort: "quickest" } },
      { name: "Outside", userId: null },
    ]);
    expect(await views(t.sam)).toMatchObject([{ name: "Outside" }]);
  });

  it("changes, removes and undoes, with a line in the history for each", async () => {
    const view = await t.json<ListView>(save(t.alex, { name: "Quick" }));
    const path = `/api/views/${view.id}`;
    await t.request(t.alex, path, "PATCH", { filters: { energy: "low" } });
    expect(await views(t.alex)).toMatchObject([{ name: "Quick", filters: { energy: "low" } }]);
    const undoLast = async () => {
      const [last] = repo.listHistory(t.db, 1);
      const res = await t.request(t.alex, `/api/history/${last?.id}/undo`, "POST");
      expect(res.status).toBe(200);
    };
    await undoLast();
    expect(await views(t.alex)).toMatchObject([{ filters: {} }]);
    await t.request(t.alex, path, "DELETE");
    expect(await views(t.alex)).toEqual([]);
    await undoLast();
    expect(await views(t.alex)).toMatchObject([{ name: "Quick" }]);
    expect(repo.listHistory(t.db, 5).map((h) => h.summary)).toEqual([
      'Undid: Removed the view "Quick"',
      'Removed the view "Quick"',
      'Undid: Changed the view "Quick"',
      'Changed the view "Quick"',
      'Saved the view "Quick"',
    ]);
  });

  it("leaves somebody else's own view alone", async () => {
    const view = await t.json<ListView>(save(t.alex, { name: "Quick" }));
    expect((await t.request(t.sam, `/api/views/${view.id}`, "DELETE")).status).toBe(404);
    expect(await views(t.alex)).toHaveLength(1);
  });

  it("refuses a secret in the name, and a filter it doesn't know", async () => {
    expect((await save(t.alex, { name: "password: hunter2" })).status).toBe(422);
    expect((await save(t.alex, { name: "Odd", filters: { sort: "worst" } })).status).toBe(400);
    expect(await views(t.alex)).toEqual([]);
  });
});
