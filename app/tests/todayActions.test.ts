// What the new first page can do to a chore: move a round, do somebody else's, and take
// back a tick. Invented people and chores only. May 3, 2027 is a Monday.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acceptHandoff, askHandoff } from "../server/handoffs.ts";
import * as repo from "../server/repo.ts";
import { doInstead, moveRound, TonightError, tonight } from "../server/tonight.ts";
import { notDone, UndoError, undo } from "../server/undo.ts";
import { week } from "../server/week.ts";
import { type Tonight, UNDO_HEADER } from "../shared/types.ts";
import { on, tz, waitsFixture } from "./waitsFixture.ts";

let f: ReturnType<typeof waitsFixture>;
let alex: number;
let sam: number;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: on("2027-05-03") });
  f = waitsFixture();
  alex = f.t.alex.id;
  sam = f.t.sam.id;
});
afterEach(() => {
  vi.useRealTimers();
});

const day = (n: number) => `2027-05-${String(n).padStart(2, "0")}`;
const go = (n: number) => vi.setSystemTime(on(day(n)));
const ids = (list: Tonight["list"]) => list.map((t) => t.choreId);
const evening = (userId = alex) => tonight(f.t.db, tz, userId);
const list = (userId = alex) => ids(evening(userId).list);
const move = (id: number, to: number) => moveRound(f.t.db, f.alex, tz, alex, id, day(to));
const instead = (id: number, who = sam) =>
  doInstead(f.t.db, who === sam ? f.sam : f.alex, tz, who, id);
const weekly = (title: string, fields: Partial<repo.ChoreInput> = {}) =>
  f.add(title, { cadence: "weekly", typedEstimateMinutes: 10, ...fields });
const dayInWeek = (id: number) =>
  week(f.t.db, tz, alex).days.findIndex((d) => d.rounds.some((r) => r.choreId === id));

describe("moving a round to another day", () => {
  it("moves it later, and off tonight's list", () => {
    const mop = weekly("Mop the floor");
    expect(list()).toEqual([mop]);
    move(mop, 6);
    expect([list(), dayInWeek(mop)]).toEqual([[], 3]);
    expect(f.latest().summary).toBe('Alex moved "Mop the floor" to Thursday, May 6');
    f.undoLatest();
    expect([list(), dayInWeek(mop)]).toEqual([[mop], 0]);
  });

  it("moves it earlier, and today puts it on the list", () => {
    const bins = weekly("Take out the bins", { weekday: 6 });
    expect(dayInWeek(bins)).toBe(5);
    move(bins, 5);
    expect([dayInWeek(bins), f.get(bins).due]).toEqual([2, false]);
    move(bins, 3);
    expect([list(), f.get(bins).due]).toEqual([[bins], true]);
    expect(f.latest().summary).toBe('Alex moved "Take out the bins" to tonight');
    f.done(bins);
    // The next one is on its own day again.
    expect(f.get(bins).points.dueOn).toBe(day(8));
  });

  it("goes back to its own day without a trace", () => {
    const bins = weekly("Take out the bins", { weekday: 6 });
    move(bins, 5);
    move(bins, 8);
    expect(f.get(bins)).toMatchObject({ movedTo: null, movedFrom: null });
  });

  it("changes the day a task is due by, and what waits for it stays", () => {
    const paint = f.add("Buy the paint", { startsOn: day(5), dueOn: day(7) });
    move(paint, 4);
    expect(f.days(paint)).toEqual([day(4), day(4)]);
    move(paint, 3);
    expect(list()).toEqual([paint]);
  });

  it("moves someone else's off their list", () => {
    const rake = weekly("Rake the leaves", { assigneeId: sam });
    evening();
    move(rake, 4);
    expect(list(sam)).toEqual([]);
    move(rake, 3);
    expect(list(sam)).toEqual([rake]);
  });

  it("refuses a day that is over, and one it doesn't run on", () => {
    const mow = weekly("Mow the lawn", { seasonFrom: "05-01", seasonTo: "05-05" });
    expect(() => moveRound(f.t.db, f.alex, tz, alex, mow, day(2))).toThrow("from today on");
    expect(() => move(mow, 6)).toThrow("doesn't run on that day");
  });
});

describe("doing somebody else's chore", () => {
  it("takes it this time, and it goes back afterwards", () => {
    const mop = weekly("Mop the floor");
    evening();
    instead(mop);
    const took = f.latest().id;
    expect([list(), list(sam)]).toEqual([[], [mop]]);
    expect(evening(sam).list[0]?.why).toEqual({ kind: "took", fromId: alex });
    f.done(mop, f.sam);
    expect(f.get(mop).effectiveAssigneeId).toBe(alex);
    f.undoLatest();
    undo(f.t.db, f.sam, tz, took);
    expect(list()).toEqual([mop]);
  });

  it("takes a task for good, and puts it on the list when it is due", () => {
    const books = f.add("Return the books", { dueOn: day(3) });
    const later = f.add("Book the campsite", { dueOn: day(20) });
    evening(sam);
    instead(books);
    instead(later);
    expect(f.get(books).effectiveAssigneeId).toBe(sam);
    expect(list(sam)).toEqual([books]);
  });

  it("answers an ask that is open", () => {
    const mop = weekly("Mop the floor");
    const ask = askHandoff(f.t.db, f.alex, tz, mop, sam);
    expect(instead(mop)).toMatchObject({ id: ask.id, state: "accepted" });
    expect(list(sam)).toEqual([mop]);
  });

  it("refuses your own, and one that is nobody's", () => {
    const mop = weekly("Mop the floor");
    const water = weekly("Water the plants", { whoDoes: "either" });
    expect(() => instead(mop, alex)).toThrow(TonightError);
    expect(() => instead(water)).toThrow("just take it");
    const ask = askHandoff(f.t.db, f.alex, tz, mop, sam);
    acceptHandoff(f.t.db, f.sam, ask.id);
    expect(() => instead(mop)).toThrow("yours already");
  });
});

describe("not done after all", () => {
  it("takes back today's tick", () => {
    const mop = weekly("Mop the floor");
    evening();
    f.done(mop);
    expect(evening().list[0]?.done).not.toBeNull();
    notDone(f.t.db, f.alex, tz, mop);
    expect(evening().list).toMatchObject([{ choreId: mop, done: null }]);
    expect(() => notDone(f.t.db, f.alex, tz, mop)).toThrow(UndoError);
  });

  it("takes back both when two phones ticked it, and works after another change", () => {
    const mop = weekly("Mop the floor");
    evening();
    f.done(mop);
    f.done(mop, f.sam);
    repo.updateChore(f.t.db, f.alex, tz, mop, { typedEstimateMinutes: 25 });
    notDone(f.t.db, f.alex, tz, mop);
    expect(evening().list).toMatchObject([{ choreId: mop, done: null }]);
    expect(f.get(mop).lastDoneAt).toBeNull();
    expect(f.get(mop).estimateMinutes).toBe(25);
  });

  it("leaves yesterday's alone", () => {
    const mop = weekly("Mop the floor");
    f.done(mop);
    go(4);
    expect(() => notDone(f.t.db, f.alex, tz, mop)).toThrow("today");
  });
});

describe("over the API", () => {
  const call = (method: string, path: string, body?: unknown, who = f.t.alex) =>
    f.t.request(who, `/api${path}`, method, body);

  it("says which line undoes a change, and nothing for a read", async () => {
    const mop = weekly("Mop the floor");
    expect((await call("GET", "/tonight")).headers.get(UNDO_HEADER)).toBeNull();
    const moved = await call("PUT", `/chores/${mop}/day`, { day: day(6) });
    expect(await moved.json()).toMatchObject({ movedTo: day(6), movedFrom: day(3) });
    const undoId = moved.headers.get(UNDO_HEADER);
    expect(undoId).toBe(String(f.latest().id));
    await call("POST", `/history/${undoId}/undo`);
    expect(f.get(mop).movedTo).toBeNull();
    const time = await call("PUT", "/tonight/minutes", { minutes: 45 });
    expect(time.headers.get(UNDO_HEADER)).toBeNull();
  });

  it("takes a task nobody owns onto the list, and one undo puts it back", async () => {
    const books = f.add("Return the books", { assigneeId: null, dueOn: day(3) });
    const put = await call("PUT", `/tonight/chores/${books}`);
    expect([list(), f.get(books).effectiveAssigneeId]).toEqual([[books], alex]);
    await call("POST", `/history/${put.headers.get(UNDO_HEADER)}/undo`);
    expect([list(), f.get(books).effectiveAssigneeId]).toEqual([[], null]);
    expect(ids(evening().anyone)).toEqual([books]);
  });

  it("does a chore for someone and takes a tick back", async () => {
    const mop = weekly("Mop the floor");
    const res = await call("POST", `/tonight/chores/${mop}/instead`, undefined, f.t.sam);
    expect((await res.json()) as Tonight).toMatchObject({ list: [{ choreId: mop }] });
    await call("POST", `/chores/${mop}/done`, undefined, f.t.sam);
    expect((await call("DELETE", `/chores/${mop}/done`, undefined, f.t.sam)).status).toBe(204);
    expect(evening(sam).list).toMatchObject([{ choreId: mop, done: null }]);
  });
});
