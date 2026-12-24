// What Cody picks for an evening, and what a person can change. Invented people and
// chores only. May 3, 2027 is a Monday.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agreeHandoff } from "../server/handoffs.ts";
import * as repo from "../server/repo.ts";
import {
  addToTonight,
  setTonightMinutes,
  setUsualEvenings,
  TonightError,
  takeOffTonight,
  tonight,
} from "../server/tonight.ts";
import { USUAL_EVENINGS } from "../shared/tonight.ts";
import type { Tonight, TonightChore } from "../shared/types.ts";
import { on, tz, waitsFixture } from "./waitsFixture.ts";

let f: ReturnType<typeof waitsFixture>;
let alex: number;
let sam: number;
let minimum: number;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: on("2027-05-03") });
  f = waitsFixture();
  alex = f.t.alex.id;
  sam = f.t.sam.id;
  minimum = repo.listTags(f.t.db).find((t) => t.builtin)?.id as number;
});
afterEach(() => {
  vi.useRealTimers();
});

const evening = (userId = alex) => tonight(f.t.db, tz, userId);
const names = (e: Tonight, list: readonly Pick<TonightChore, "choreId">[]) =>
  list.map((t) => e.chores.find((c) => c.id === t.choreId)?.title);
const onList = (userId = alex) => names(evening(userId), evening(userId).list);
const canWait = (userId = alex) => names(evening(userId), evening(userId).rest);
const why = (title: string) => {
  const e = evening();
  const id = e.chores.find((c) => c.title === title)?.id;
  return [...e.list, ...e.rest].find((t) => t.choreId === id)?.why;
};
const minutes = (m: number, userId = alex) => setTonightMinutes(f.t.db, f.alex, tz, userId, m);
/** A chore of Alex's that takes `m` minutes. */
const chore = (title: string, m: number, fields: Partial<repo.ChoreInput> = {}) =>
  f.add(title, { cadence: "weekly", typedEstimateMinutes: m, ...fields });

describe("what Cody picks", () => {
  it("fills the time: minimum, then dates, then what holds others up, then the longest wait", () => {
    vi.setSystemTime(on("2027-05-01"));
    chore("Mop the floor", 10);
    vi.setSystemTime(on("2027-05-02"));
    chore("Dust the shelves", 10);
    vi.setSystemTime(on("2027-05-03"));
    chore("Water the plants", 10);
    const wash = chore("Wash the towels", 10);
    f.wait(chore("Fold the towels", 10), wash);
    chore("Return the books", 10, { cadence: "once", dueOn: "2027-05-03" });
    chore("Run the dishwasher", 10, { cadence: "daily", tagIds: [minimum] });
    minutes(60);

    expect(onList()).toEqual([
      "Run the dishwasher",
      "Return the books",
      "Wash the towels",
      "Mop the floor",
      "Dust the shelves",
      "Water the plants",
    ]);
    expect(why("Run the dishwasher")).toEqual({ kind: "minimum" });
    expect(why("Return the books")).toEqual({ kind: "date", dueOn: "2027-05-03" });
    expect(why("Wash the towels")).toEqual({ kind: "holds", title: "Fold the towels" });
    expect(why("Mop the floor")).toEqual({ kind: "since", dueOn: "2027-05-01" });
    expect(why("Water the plants")).toEqual({ kind: "today" });
  });

  it("stops when the time is full, and a short one can still fit after a long one", () => {
    chore("A long one", 25);
    chore("Bigger than what is left", 20);
    chore("Clear the counter", 5);
    expect(evening().minutes).toBe(30);
    expect(onList()).toEqual(["A long one", "Clear the counter"]);
    expect(canWait()).toEqual(["Bigger than what is left"]);
  });

  it("always has at least one, and every minimum chore", () => {
    chore("Clean the oven", 90);
    expect(onList()).toEqual(["Clean the oven"]);
    chore("Run the dishwasher", 20, { cadence: "daily", tagIds: [minimum] });
    chore("Take out the trash", 20, { cadence: "daily", tagIds: [minimum] });
    minutes(5);
    expect(onList()).toEqual(["Run the dishwasher", "Take out the trash"]);
    expect(canWait()).toEqual(["Clean the oven"]);
  });

  it("leaves out a task that is ready but not due yet, and one that waits", () => {
    chore("Book the campsite", 10, { cadence: "once", dueOn: "2027-05-20" });
    const first = chore("Buy the paint", 10, { cadence: "once", dueOn: "2027-05-03" });
    f.wait(chore("Paint the shed", 10, { cadence: "once", dueOn: "2027-05-03" }), first);
    expect(onList()).toEqual(["Buy the paint"]);
    expect(canWait()).toEqual([]);
  });

  it("puts a tag that goes first ahead of dates", () => {
    const tag = repo.createTag(f.t.db, f.alex, {
      name: "Before guests",
      color: "#2e6fab",
      points: 0,
      goesFirst: true,
    });
    chore("Return the books", 10, { cadence: "once", dueOn: "2027-05-03" });
    chore("Tidy the hall", 10, { tagIds: [tag.id] });
    expect(onList()).toEqual(["Tidy the hall", "Return the books"]);
    expect(why("Tidy the hall")).toEqual({ kind: "first", tag: "Before guests" });
  });
});

describe("a list that is set once", () => {
  it("never brings another chore when one is done, and keeps the done one in its place", () => {
    const mop = chore("Mop the floor", 20);
    chore("Sweep the porch", 10);
    chore("Wipe the windows", 20);
    expect(onList()).toEqual(["Mop the floor", "Sweep the porch"]);
    f.done(mop);
    const e = evening();
    expect(names(e, e.list)).toEqual(["Mop the floor", "Sweep the porch"]);
    expect(e.list[0]?.done).toMatchObject({ byId: alex });
    expect(names(e, e.rest)).toEqual(["Wipe the windows"]);
  });

  it("is the same list for whoever looks, and says nothing about the other one's time", () => {
    chore("Mop the floor", 20, { assigneeId: sam });
    chore("Sweep the porch", 20, { assigneeId: sam });
    chore("Water the plants", 10, { assigneeId: sam });
    const seen = evening(alex).others;
    expect(seen).toHaveLength(1);
    expect(names(evening(alex), seen[0]?.list ?? [])).toEqual(onList(sam));
    expect(onList(sam)).toEqual(["Mop the floor", "Water the plants"]);
    expect(Object.keys(seen[0] ?? {})).toEqual(["userId", "list"]);
    expect(Object.keys(seen[0]?.list[0] ?? {})).toEqual(["choreId", "done"]);
  });

  it("leaves a chore that turns up later to wait, and picks afresh the next day", () => {
    chore("Mop the floor", 10);
    expect(onList()).toEqual(["Mop the floor"]);
    chore("Air the rug", 10);
    expect(onList()).toEqual(["Mop the floor"]);
    expect(canWait()).toEqual(["Air the rug"]);
    vi.setSystemTime(on("2027-05-04"));
    expect(onList()).toEqual(["Air the rug", "Mop the floor"]);
  });

  it("still picks when the first look of the day found nothing", () => {
    expect(onList()).toEqual([]);
    chore("Mop the floor", 10);
    expect(onList()).toEqual(["Mop the floor"]);
  });

  it("drops a chore that is removed, goes to someone else, or moves to another day", () => {
    const gone = chore("Clean the fan", 5);
    const given = chore("Mop the floor", 5);
    const moved = chore("Return the books", 5, { cadence: "once", dueOn: "2027-05-03" });
    chore("Water the plants", 5);
    expect(onList()).toHaveLength(4);
    repo.archiveChore(f.t.db, f.alex, tz, gone);
    repo.updateChore(f.t.db, f.alex, tz, given, { assigneeId: sam });
    repo.updateChore(f.t.db, f.alex, tz, moved, { startsOn: "2027-05-08", dueOn: "2027-05-09" });
    expect(onList()).toEqual(["Water the plants"]);
  });

  it("counts what they did today without it being on the list", () => {
    chore("Mop the floor", 30);
    const extra = chore("Sort the mail", 20);
    expect(onList()).toEqual(["Mop the floor"]);
    f.done(extra);
    expect(onList()).toEqual(["Mop the floor", "Sort the mail"]);
    expect(canWait()).toEqual([]);
  });

  it("gives a handed-over chore to the one who took it, and says why", () => {
    const id = chore("Shake the rug", 10, { cadence: "every", everyDays: 3 });
    chore("Water the plants", 30, { assigneeId: sam });
    expect([onList(alex), onList(sam)]).toEqual([["Shake the rug"], ["Water the plants"]]);
    agreeHandoff(f.t.db, f.alex, tz, id, sam);
    expect(onList(alex)).toEqual([]);
    expect(onList(sam)).toEqual(["Water the plants", "Shake the rug"]);
    expect(evening(sam).list[1]?.why).toEqual({ kind: "took", fromId: alex });
  });
});

describe("a person's time", () => {
  it("starts from the default, and each weekday has its own", () => {
    expect(evening().usual).toEqual(USUAL_EVENINGS);
    chore("Mop the floor", 40);
    chore("Water the plants", 10);
    setUsualEvenings(f.t.db, f.alex, tz, alex, [60, 50, 20, 20, 20, 20, 90]);
    expect(evening().minutes).toBe(50);
    expect(onList()).toHaveLength(2);
    vi.setSystemTime(on("2027-05-04"));
    expect(evening().minutes).toBe(20);
    expect(evening(sam).usual).toEqual(USUAL_EVENINGS);
  });

  it("picks tonight again when the time changes, and keeps what is done or added", () => {
    const done = chore("Clear the counter", 10);
    chore("Mop the floor", 20);
    chore("Wipe the windows", 20);
    const added = chore("Air the rug", 5);
    minutes(30);
    expect(onList()).toEqual(["Air the rug", "Clear the counter"]);
    f.done(done);
    addToTonight(f.t.db, f.alex, tz, alex, added);
    minutes(60);
    expect(onList().sort()).toEqual([
      "Air the rug",
      "Clear the counter",
      "Mop the floor",
      "Wipe the windows",
    ]);
    minutes(15);
    expect(onList()).toContain("Clear the counter");
  });

  it("changes tonight only, and a new usual time leaves a hand-set evening alone", () => {
    chore("Mop the floor", 10);
    minutes(90);
    expect(evening().usual).toEqual(USUAL_EVENINGS);
    setUsualEvenings(f.t.db, f.alex, tz, alex, [60, 45, 30, 30, 30, 30, 60]);
    expect(evening().minutes).toBe(90);
    vi.setSystemTime(on("2027-05-10"));
    expect(evening().minutes).toBe(45);
  });

  it("writes one line of history for each change, and never a number", () => {
    minutes(90);
    setUsualEvenings(f.t.db, f.alex, tz, alex, [60, 45, 30, 30, 30, 30, 60]);
    setUsualEvenings(f.t.db, f.alex, tz, alex, [60, 45, 30, 30, 30, 30, 60]);
    const rows = f.t.db
      .prepare("SELECT summary, before, after FROM history WHERE entity = 'evening'")
      .all();
    expect(rows.map((r) => r.summary)).toEqual([
      "Alex changed their time for tonight",
      "Alex changed their usual evenings",
    ]);
    expect(rows.every((r) => r.before === null && r.after === null)).toBe(true);
  });
});

describe("putting a chore on tonight's list", () => {
  it("takes one that can wait, or one from later in the week, and says you added it", () => {
    chore("Mop the floor", 30);
    const waits = chore("Wipe the windows", 20);
    const later = chore("Take out the bins", 10, { weekday: 4 });
    expect(onList()).toEqual(["Mop the floor"]);
    addToTonight(f.t.db, f.alex, tz, alex, waits);
    addToTonight(f.t.db, f.alex, tz, alex, later);
    expect(onList()).toEqual(["Mop the floor", "Wipe the windows", "Take out the bins"]);
    expect(why("Take out the bins")).toEqual({ kind: "added" });
    expect(f.latest().summary).toBe('Alex put "Take out the bins" on tonight\'s list');

    takeOffTonight(f.t.db, f.alex, tz, alex, waits);
    expect(onList()).toEqual(["Mop the floor", "Take out the bins"]);
    expect(canWait()).toEqual(["Wipe the windows"]);
  });

  it("can't take off what Cody picked, or add what isn't yours", () => {
    const mop = chore("Mop the floor", 30);
    const theirs = chore("Water the plants", 10, { assigneeId: sam });
    evening();
    takeOffTonight(f.t.db, f.alex, tz, alex, mop);
    expect(onList()).toEqual(["Mop the floor"]);
    expect(() => addToTonight(f.t.db, f.alex, tz, alex, theirs)).toThrow(TonightError);
  });
});

describe("over the API", () => {
  it("answers each change with the evening as it is now", async () => {
    const id = chore("Mop the floor", 20);
    chore("Wipe the windows", 20);
    const send = async (path: string, method: string, body?: unknown) => {
      const res = await f.t.request(f.t.alex, `/api/tonight${path}`, method, body);
      return { status: res.status, body: (await res.json()) as Tonight };
    };
    expect((await send("", "GET")).body.list).toHaveLength(1);
    expect((await send("/minutes", "PUT", { minutes: 60 })).body.list).toHaveLength(2);
    expect((await send("/usual", "PUT", { usual: [5, 5, 5, 5, 5, 5, 5] })).body.usual[0]).toBe(5);
    expect((await send(`/chores/${id}`, "PUT")).status).toBe(200);
    expect((await send(`/chores/${id}`, "DELETE")).status).toBe(200);
    expect((await send("/minutes", "PUT", { minutes: 4 })).status).toBe(400);
    expect((await send("/usual", "PUT", { usual: [30] })).status).toBe(400);
    expect((await send("/chores/999", "PUT")).status).toBe(404);
  });
});
