// "Not tonight", chores that slip, and Cody's question about them on Sunday. Invented
// people and chores only. May 3, 2027 is a Monday.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acceptHandoff, askHandoff, giveBackHandoff } from "../server/handoffs.ts";
import * as repo from "../server/repo.ts";
import { answerSlip, lessOften, SlipError, slipAsks } from "../server/slips.ts";
import {
  addToTonight,
  notTonight,
  setTonightMinutes,
  TonightError,
  takeOffTonight,
  tonight,
} from "../server/tonight.ts";
import { undo } from "../server/undo.ts";
import { week } from "../server/week.ts";
import { type PutOff, type SlipAnswer, type Tonight, UNDO_HEADER } from "../shared/types.ts";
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

const day = (n: number) => `2027-05-${String(n).padStart(2, "0")}`;
const go = (n: number) => vi.setSystemTime(on(day(n)));
const evening = (userId = alex) => tonight(f.t.db, tz, userId);
const ids = (list: Tonight["list"]) => list.map((t) => t.choreId);
const list = (userId = alex) => ids(evening(userId).list);
const asking = (userId = alex) => evening(userId).asking;
const later = (id: number, userId = alex) =>
  notTonight(f.t.db, userId === alex ? f.alex : f.sam, tz, userId, id);
const answer = (
  id: number,
  how: SlipAnswer,
  more: { dueOn?: string; toId?: number } = {},
  who = f.alex,
) => answerSlip(f.t.db, who, tz, id, { answer: how, ...more });
/** A weekly chore of Alex's, 10 minutes long unless the fields say otherwise. */
const chore = (title: string, fields: Partial<repo.ChoreInput> = {}) =>
  f.add(title, { cadence: "weekly", typedEstimateMinutes: 10, ...fields });
/** Looks at Alex's list on each of these days in May. */
const look = (...days: number[]) => {
  for (const n of days) {
    go(n);
    evening();
  }
};

describe("Not tonight", () => {
  it("takes a chore off the list, and brings it back tomorrow", () => {
    const mop = chore("Mop the floor");
    const dust = chore("Dust the shelves");
    expect(list()).toEqual([dust, mop]);
    expect(later(mop)).toBe(day(4));
    expect([list(), ids(evening().rest)]).toEqual([[dust], []]);
    expect(f.get(mop)).toMatchObject({ due: false, movedTo: day(4), movedFrom: day(3) });
    expect(f.latest().summary).toBe('Alex moved "Mop the floor" to Tuesday, May 4');

    go(4);
    expect(list()).toEqual([dust, mop]);
    // It keeps its place in the line: it has waited since Monday.
    expect(evening().list[1]?.why).toEqual({ kind: "since", dueOn: day(3) });
  });

  it("brings a chore with a set weekday back on that day", () => {
    const bins = chore("Take out the bins", { weekday: 1 });
    expect(later(bins)).toBe(day(10));
    go(5);
    expect(list()).toEqual([]);
    expect(f.get(bins).due).toBe(false);
    go(10);
    expect(list()).toEqual([bins]);
  });

  it("shows on its new day in the week and on the Calendar page", () => {
    const mop = chore("Mop the floor");
    evening();
    later(mop);
    const days = week(f.t.db, tz, alex).days;
    expect(days.map((d) => d.rounds.length)).toEqual([0, 1, 0, 0, 0, 0, 0]);
    expect(days.map((d) => d.minutes)).toEqual([0, 10, 0, 0, 0, 0, 0]);
    const page = repo.choresByDay(f.t.db, tz, day(3), 7, alex);
    expect(page.days.map((d) => d.chores.length)).toEqual([0, 1, 0, 0, 0, 0, 0]);
  });

  it("goes away once the chore is done, and comes back if it wasn't done after all", () => {
    const mop = chore("Mop the floor");
    evening();
    later(mop);
    vi.setSystemTime(new Date(on(day(3)).getTime() + 60_000));
    f.done(mop);
    expect(f.get(mop)).toMatchObject({ due: false, movedTo: null, movedFrom: null });
    expect(f.get(mop).points.dueOn).toBe(day(10));
    f.undoLatest();
    expect(f.get(mop).movedTo).toBe(day(4));
  });

  it("can be undone, and that can be undone too", () => {
    const mop = chore("Mop the floor");
    const dust = chore("Dust the shelves");
    const before = evening();
    later(mop);
    f.undoLatest();
    expect(evening()).toEqual(before);
    expect(list()).toEqual([dust, mop]);
    expect(f.latest().summary).toBe('Undid: Alex moved "Mop the floor" to Tuesday, May 4');
    f.undoLatest();
    expect(list()).toEqual([dust]);
    expect(f.get(mop).movedTo).toBe(day(4));
  });

  it("puts what was added early back on its own day, and that is no slip", () => {
    const trip = f.add("Pack the tent", { dueOn: day(20) });
    addToTonight(f.t.db, f.alex, tz, alex, trip);
    expect(list()).toEqual([trip]);
    expect(later(trip)).toBe(day(20));
    expect(list()).toEqual([]);
    expect(f.get(trip)).toMatchObject({ due: true, movedTo: null });
    f.undoLatest();
    expect(list()).toEqual([trip]);
  });

  it("leaves the day a task is due by alone", () => {
    const books = f.add("Return the books", { dueOn: day(3) });
    evening();
    later(books);
    go(4);
    expect(f.get(books).dueOn).toBe(day(3));
    expect(evening().list).toEqual([
      { choreId: books, why: { kind: "date", dueOn: day(3) }, done: null },
    ]);
  });

  it("can go back on the list the same evening", () => {
    const mop = chore("Mop the floor");
    evening();
    later(mop);
    addToTonight(f.t.db, f.alex, tz, alex, mop);
    expect(evening().list).toMatchObject([{ choreId: mop, why: { kind: "added" } }]);
    takeOffTonight(f.t.db, f.alex, tz, alex, mop);
    expect(list()).toEqual([]);
  });

  it("doesn't bring it back when the time changes", () => {
    const mop = chore("Mop the floor");
    evening();
    later(mop);
    setTonightMinutes(f.t.db, f.alex, tz, alex, 120);
    expect(list()).toEqual([]);
  });

  it("a new schedule ends the move", () => {
    const mop = chore("Mop the floor");
    evening();
    later(mop);
    repo.updateChore(f.t.db, f.alex, tz, mop, { cadence: "daily" });
    expect(f.get(mop)).toMatchObject({ due: true, movedTo: null });
    // They did say not tonight, so it can wait.
    expect([list(), ids(evening().rest)]).toEqual([[], [mop]]);
  });

  it("any other change keeps the move", () => {
    const mop = chore("Mop the floor");
    evening();
    later(mop);
    repo.updateChore(f.t.db, f.alex, tz, mop, { title: "Mop the hall" });
    expect(f.get(mop).movedTo).toBe(day(4));
  });

  it("pays the same as before, and doesn't make an area look clean", () => {
    const { id: kitchen } = repo.createArea(f.t.db, f.alex, { name: "Kitchen", ownerId: alex });
    const mop = chore("Mop the floor", { areaId: kitchen, assigneeId: null });
    go(6);
    const [lines, health] = [f.get(mop).points.lines, repo.listAreasWithHealth(f.t.db, tz)];
    evening();
    later(mop);
    expect(f.get(mop).points.lines).toEqual(lines);
    expect(repo.listAreasWithHealth(f.t.db, tz)).toEqual(health);
  });

  it("refuses what isn't on your list, and what is done", () => {
    const mop = chore("Mop the floor");
    const other = chore("Rake the leaves", { assigneeId: sam });
    expect(() => later(other)).toThrow(TonightError);
    evening();
    f.done(mop);
    expect(() => later(mop)).toThrow('"Mop the floor" is done.');
  });

  it("answers over the API with the evening, the day and the undo", async () => {
    const mop = chore("Mop the floor");
    await f.t.request(f.t.alex, "/api/tonight");
    const res = await f.t.request(f.t.alex, `/api/tonight/chores/${mop}/later`, "POST");
    const body = (await res.json()) as PutOff;
    expect(body).toMatchObject({ backOn: day(4), evening: { list: [], rest: [] } });
    const undoId = res.headers.get(UNDO_HEADER);
    const back = await f.t.request(f.t.alex, `/api/history/${undoId}/undo`, "POST");
    expect(back.status).toBeLessThan(300);
    expect(list()).toEqual([mop]);
    const wrong = await f.t.request(f.t.sam, `/api/tonight/chores/${mop}/later`, "POST");
    expect(wrong.status).toBe(409);
  });
});

describe("a chore that slips", () => {
  it("leaves the list after three evenings, and Cody asks its owner", () => {
    const mop = chore("Mop the floor");
    look(3, 4, 5);
    expect([list(), asking()]).toEqual([[mop], []]);
    go(6);
    const e = evening();
    expect([e.list, e.rest]).toEqual([[], []]);
    expect(e.asking).toEqual([{ choreId: mop, whoId: alex, why: "slipped", since: day(3) }]);
    expect(e.chores.map((c) => c.id)).toEqual([mop]);
    expect(asking(sam)).toEqual([]);
  });

  it("counts Not tonight, on the same evening", () => {
    const mop = chore("Mop the floor");
    look(3, 4, 5);
    later(mop);
    expect(asking()).toMatchObject([{ choreId: mop, why: "slipped" }]);
  });

  it("starts again once it is done", () => {
    const mop = chore("Mop the floor", { cadence: "every", everyDays: 2 });
    look(3, 4, 5);
    f.done(mop);
    look(7, 8, 9);
    expect(asking()).toEqual([]);
    go(10);
    expect(asking()).toMatchObject([{ choreId: mop }]);
  });

  it("doesn't count an evening it could wait, or one nobody looked at", () => {
    const long = chore("Clean the oven", { typedEstimateMinutes: 90 });
    const mop = chore("Mop the floor", { cadence: "daily", tagIds: [minimum] });
    look(3, 4, 5, 6);
    expect(list()).toEqual([mop]);
    expect(ids(evening().rest)).toEqual([long]);
    expect(asking()).toEqual([]);
    const dust = chore("Dust the shelves");
    look(7);
    go(12);
    expect(list()).toContain(dust);
  });

  it("doesn't count one the person added themselves", () => {
    chore("Take out the trash", { cadence: "daily", tagIds: [minimum], typedEstimateMinutes: 30 });
    const mop = chore("Mop the floor");
    for (const n of [3, 4, 5, 6]) {
      go(n);
      evening();
      addToTonight(f.t.db, f.alex, tz, alex, mop);
    }
    go(7);
    expect(asking()).toEqual([]);
    expect(ids(evening().rest)).toEqual([mop]);
  });

  it("doesn't count an evening someone else had it", () => {
    const mop = chore("Mop the floor");
    look(3, 4);
    go(5);
    evening();
    const ask = askHandoff(f.t.db, f.alex, tz, mop, sam);
    acceptHandoff(f.t.db, f.sam, ask.id);
    evening();
    go(6);
    evening();
    giveBackHandoff(f.t.db, f.sam, ask.id);
    expect([list(), asking()]).toEqual([[mop], []]);
    go(7);
    // The 3rd, the 4th, and the 6th, when it was back on Alex's list. Not the 5th.
    expect(asking()).toMatchObject([{ choreId: mop, whoId: alex }]);
  });

  it("doesn't count an evening it waited for something else", () => {
    const mop = chore("Mop the floor");
    look(3, 4, 5);
    const sweep = f.add("Sweep the floor", { assigneeId: sam });
    f.wait(mop, sweep);
    go(6);
    f.done(sweep, f.sam);
    expect(asking()).toEqual([]);
    expect(list()).toEqual([mop]);
    go(7);
    expect(asking()).toMatchObject([{ choreId: mop }]);
  });

  it("never takes daily chores, minimum chores or what has a date off the list", () => {
    const kept = [
      chore("Wipe the counters", { cadence: "daily" }),
      chore("Take the vitamins", { tagIds: [minimum] }),
      f.add("Return the books", { dueOn: day(3), typedEstimateMinutes: 5 }),
    ];
    look(3, 4, 5, 6, 7);
    expect(list().sort()).toEqual(kept.sort());
    expect(asking()).toEqual([]);
  });

  it("asks about one that was due for two weeks and never picked, and leaves it in place", () => {
    chore("Wipe the counters", { cadence: "daily", tagIds: [minimum] });
    const oven = chore("Clean the oven", { typedEstimateMinutes: 90 });
    look(3, 10, 16);
    expect(asking()).toEqual([]);
    go(17);
    expect(asking()).toEqual([{ choreId: oven, whoId: alex, why: "never", since: day(3) }]);
    expect(ids(evening().rest)).toEqual([oven]);
  });

  it("counts the two weeks from the first list, not from before there were any", () => {
    chore("Wipe the counters", { cadence: "daily", tagIds: [minimum] });
    chore("Clean the oven", { typedEstimateMinutes: 90 });
    look(20);
    expect(asking()).toEqual([]);
  });
});

describe("the answer on Sunday", () => {
  /** A chore of Alex's that slipped three times. It is Thursday, May 6. */
  const slipped = (title: string, fields: Partial<repo.ChoreInput> = {}) => {
    const id = chore(title, fields);
    look(3, 4, 5);
    go(6);
    expect(asking()).toMatchObject([{ choreId: id }]);
    return id;
  };

  it("keeps it, and starts counting again", () => {
    const mop = slipped("Mop the floor");
    const { undoId } = answer(mop, "keep");
    expect(asking()).toEqual([]);
    expect(f.latest().summary).toBe('Alex kept "Mop the floor" as it is');
    look(7, 8, 9);
    expect(asking()).toEqual([]);
    expect(list()).toEqual([mop]);
    go(10);
    expect(asking()).toMatchObject([{ choreId: mop }]);
    undo(f.t.db, f.alex, tz, undoId as number);
    expect(asking()).toMatchObject([{ choreId: mop }]);
  });

  it("makes it come round half as often, and one undo puts all of it back", () => {
    const mop = slipped("Mop the floor");
    const { undoId } = answer(mop, "less");
    expect(f.get(mop)).toMatchObject({ cadence: "every", everyDays: 14 });
    expect(asking()).toEqual([]);
    undo(f.t.db, f.alex, tz, undoId as number);
    expect(f.get(mop)).toMatchObject({ cadence: "weekly", everyDays: null });
    expect(asking()).toMatchObject([{ choreId: mop }]);
  });

  it("gives a task a day, and never a day that is over", () => {
    const sort = slipped("Sort the photos", { cadence: "once" });
    expect(() => answer(sort, "less")).toThrow(SlipError);
    expect(() => answer(sort, "date")).toThrow("Pick a day from today on.");
    expect(() => answer(sort, "date", { dueOn: day(5) })).toThrow(SlipError);
    answer(sort, "date", { dueOn: day(8) });
    expect(f.get(sort).dueOn).toBe(day(8));
    expect(asking()).toEqual([]);
  });

  it("asks the other person, and counts again if they pass", () => {
    const mop = slipped("Mop the floor");
    expect(answer(mop, "ask", { toId: sam })).toMatchObject({
      undoId: null,
      handoff: { toId: sam, state: "asked" },
    });
    expect(asking()).toEqual([]);
  });

  it("drops it, and undo brings it and the question back", () => {
    const mop = slipped("Mop the floor");
    const { undoId } = answer(mop, "drop");
    expect(f.chores()).toEqual([]);
    undo(f.t.db, f.alex, tz, undoId as number);
    expect(asking()).toMatchObject([{ choreId: mop }]);
  });

  it("is its owner's to give, and only once", () => {
    const mop = slipped("Mop the floor");
    expect(() => answer(mop, "drop", {}, f.sam)).toThrow("is Alex's to answer");
    answer(mop, "keep");
    expect(() => answer(mop, "keep")).toThrow("no question");
  });

  it("never makes a chore come round less than every 30 days", () => {
    const every = (n: number) => lessOften({ cadence: "every", everyDays: n });
    expect([2, 14, 21, 30].map(every)).toEqual([4, 28, 30, null]);
    expect(lessOften({ cadence: "daily", everyDays: null })).toBe(2);
    expect(lessOften({ cadence: "once", everyDays: null })).toBeNull();
  });

  it("shows on the reset for both, apart from what only waits", async () => {
    const mop = slipped("Mop the floor");
    vi.setSystemTime(on(day(5)));
    const late = chore("Rake the leaves", { assigneeId: sam });
    go(6);
    const res = await f.t.request(f.t.sam, "/api/reset");
    const { agenda } = (await res.json()) as { agenda: import("../shared/reset.ts").ResetAgenda };
    expect(agenda.asks).toEqual([
      {
        choreId: mop,
        whoId: alex,
        why: "slipped",
        since: day(3),
        title: "Mop the floor",
        task: false,
        lessOften: 14,
      },
    ]);
    expect(agenda.waiting.map((c) => c.id)).toEqual([late]);
    const sent = await f.t.request(f.t.alex, `/api/chores/${mop}/slip`, "POST", {
      answer: "keep",
    });
    expect(await sent.json()).toEqual({ undoId: f.latest().id });
    expect(slipAsks(f.t.db, tz, f.chores())).toEqual([]);
    const after = await f.t.request(f.t.sam, "/api/reset");
    expect(await after.json()).toMatchObject({ agenda: { asks: [], waiting: [{ id: late }] } });
  });
});
