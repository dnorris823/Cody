// Who each round of a chore belongs to: its owner, each person in turn, or whoever gets to
// it. Invented people and chores only. May 3, 2027 is a Monday.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agreeHandoff } from "../server/handoffs.ts";
import * as repo from "../server/repo.ts";
import { addToTonight, notTonight, TonightError, tonight } from "../server/tonight.ts";
import { week } from "../server/week.ts";
import { standingCarrier } from "../shared/load.ts";
import type { Chore, Tonight } from "../shared/types.ts";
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

const go = (n: number) => vi.setSystemTime(on(`2027-05-${String(n).padStart(2, "0")}`));
const ids = (list: Tonight["list"]) => list.map((t) => t.choreId);
const evening = (userId = alex) => tonight(f.t.db, tz, userId);
const whose = (id: number) => f.get(id).effectiveAssigneeId;
const change = (id: number, input: Partial<repo.ChoreInput>) =>
  repo.updateChore(f.t.db, f.alex, tz, id, input);
/** A chore of Alex's that comes round every 2 days. */
const chore = (title: string, fields: Partial<repo.ChoreInput> = {}) =>
  f.add(title, { cadence: "every", everyDays: 2, typedEstimateMinutes: 10, ...fields });
const whoInWeek = (id: number) =>
  week(f.t.db, tz, alex).days.map((d) => d.rounds.find((r) => r.choreId === id)?.whoId ?? null);

describe("a chore that takes turns", () => {
  it("stays with the person who has it, and goes over once they did it", () => {
    const id = chore("Shake the rug");
    expect(f.get(id)).toMatchObject({ whoDoes: "owner", turnOrder: [] });
    f.done(id);
    go(5);
    // Alex did it last, and turns start with Alex all the same: Alex has it tonight.
    change(id, { whoDoes: "turns" });
    expect(f.get(id)).toMatchObject({ whoDoes: "turns", turnOrder: [alex, sam] });
    expect(f.latest().summary).toBe('"Shake the rug" takes turns now');
    go(6);
    f.done(id);
    expect(f.get(id)).toMatchObject({ effectiveAssigneeId: sam, turnOrder: [sam, alex] });
    go(8);
    f.done(id, f.sam);
    expect(whose(id)).toBe(alex);
  });

  it("stays someone's turn when the other person did it for them", () => {
    const id = chore("Shake the rug", { whoDoes: "turns" });
    go(4);
    f.done(id, f.sam);
    expect(whose(id)).toBe(alex);
    f.undoLatest();
    expect(whose(id)).toBe(alex);
  });

  it("starts with the area's owner when nobody is set", () => {
    const { id: hall } = repo.createArea(f.t.db, f.alex, { name: "Hall", ownerId: sam });
    const id = chore("Shake the rug", { whoDoes: "turns", assigneeId: null, areaId: hall });
    expect(whose(id)).toBe(sam);
  });

  it("goes round everyone when there are more than two", () => {
    const kit = repo.createUser(f.t.db, f.alex, { name: "Kit" });
    const id = chore("Shake the rug", { whoDoes: "turns" });
    const order: Array<number | null> = [];
    for (const n of [4, 6, 8, 10]) {
      go(n);
      order.push(whose(id));
      f.done(id, { userId: whose(id), via: "app" });
    }
    expect(order).toEqual([alex, sam, kit.id, alex]);
  });

  it("alternates in the week ahead, and starts with whoever took this round", () => {
    const id = chore("Shake the rug", { whoDoes: "turns" });
    expect(whoInWeek(id)).toEqual([alex, null, sam, null, alex, null, sam]);
    agreeHandoff(f.t.db, f.alex, tz, id, sam);
    expect(whose(id)).toBe(sam);
    // Sam does Alex's round, and then it is still Alex's turn.
    expect(whoInWeek(id)).toEqual([sam, null, alex, null, sam, null, alex]);
  });

  it("counts a daily one toward your minutes every other day", () => {
    chore("Feed the cat", { cadence: "daily", everyDays: null, whoDoes: "turns" });
    expect(week(f.t.db, tz, alex).days.map((d) => d.minutes)).toEqual([10, 0, 10, 0, 10, 0, 10]);
    expect(week(f.t.db, tz, sam).days.map((d) => d.minutes)).toEqual([0, 10, 0, 10, 0, 10, 0]);
  });

  it("is on tonight's list of whoever has the turn", () => {
    const id = chore("Shake the rug", { whoDoes: "turns" });
    expect([ids(evening().list), ids(evening(sam).list)]).toEqual([[id], []]);
    go(4);
    f.done(id);
    // Alex did it today, so it stays there, done. The next round isn't due yet.
    expect(evening().list).toMatchObject([{ choreId: id, done: { byId: alex } }]);
    go(6);
    expect([ids(evening().list), ids(evening(sam).list)]).toEqual([[], [id]]);
  });

  it("ends when the chore goes to one person, and undo brings the turn back", () => {
    const id = chore("Shake the rug", { whoDoes: "turns" });
    go(4);
    f.done(id);
    expect(whose(id)).toBe(sam);
    change(id, { whoDoes: "owner" });
    expect(f.get(id)).toMatchObject({ whoDoes: "owner", effectiveAssigneeId: alex });
    expect(f.latest().summary).toBe(`"Shake the rug" is Alex's now`);
    f.undoLatest();
    expect(f.get(id)).toMatchObject({ whoDoes: "turns", effectiveAssigneeId: sam });
    change(id, { assigneeId: sam });
    expect(f.get(id)).toMatchObject({ whoDoes: "owner", effectiveAssigneeId: sam });
  });

  it("is never a task", () => {
    const task = f.add("Return the books", { whoDoes: "turns" });
    expect(f.get(task)).toMatchObject({ whoDoes: "owner", effectiveAssigneeId: alex });
    const id = chore("Shake the rug", { whoDoes: "turns" });
    change(id, { cadence: "once" });
    expect(f.get(id)).toMatchObject({ whoDoes: "owner", turnOrder: [] });
  });

  it("goes over the API, and an old form that sends the same person changes nothing", async () => {
    const id = chore("Shake the rug");
    const patch = async (body: unknown) =>
      (await (await f.t.request(f.t.alex, `/api/chores/${id}`, "PATCH", body)).json()) as Chore;
    expect(await patch({ whoDoes: "turns" })).toMatchObject({ whoDoes: "turns" });
    expect(await patch({ title: "Shake the rugs", assigneeId: alex })).toMatchObject({
      whoDoes: "turns",
    });
    expect(await patch({ whoDoes: "nobody" })).toMatchObject({ error: expect.any(String) });
  });
});

describe("a chore for whoever gets to it", () => {
  it("is nobody's, and both people see it", () => {
    const id = chore("Water the plants", { whoDoes: "either" });
    expect(whose(id)).toBeNull();
    expect(standingCarrier(f.get(id), [])).toBeNull();
    for (const who of [alex, sam]) {
      const e = evening(who);
      expect([ids(e.list), ids(e.rest), ids(e.anyone)]).toEqual([[], [], [id]]);
      expect(e.chores.map((c) => c.id)).toEqual([id]);
    }
  });

  it("leaves both once somebody puts it on their list, and comes back with Not tonight", () => {
    const id = chore("Water the plants", { whoDoes: "either" });
    addToTonight(f.t.db, f.alex, tz, alex, id);
    expect([ids(evening().list), ids(evening().anyone)]).toEqual([[id], []]);
    const other = evening(sam);
    expect([other.anyone, other.others]).toEqual([
      [],
      [{ userId: alex, list: [{ choreId: id, done: false }] }],
    ]);
    notTonight(f.t.db, f.alex, tz, alex, id);
    expect([ids(evening().list), ids(evening(sam).anyone)]).toEqual([[], [id]]);
    expect(f.get(id).movedTo).toBeNull();
  });

  it("counts for whoever did it", () => {
    const id = chore("Water the plants", { whoDoes: "either" });
    f.done(id, f.sam);
    expect(ids(evening(sam).list)).toEqual([id]);
    expect([ids(evening().list), ids(evening().anyone)]).toEqual([[], []]);
  });

  it("holds what has no owner too, and still not someone else's chore", () => {
    const task = f.add("Return the books", { assigneeId: null, dueOn: "2027-05-03" });
    f.add("Book the campsite", { assigneeId: null, dueOn: "2027-05-20" });
    const theirs = chore("Rake the leaves", { assigneeId: sam });
    expect(ids(evening().anyone)).toEqual([task]);
    expect(() => addToTonight(f.t.db, f.alex, tz, alex, theirs)).toThrow(TonightError);
  });

  it("asks everyone on Sunday when nobody got to it for two weeks", () => {
    const id = chore("Water the plants", { whoDoes: "either" });
    chore("Wipe the counters", { cadence: "daily", everyDays: null });
    evening();
    go(17);
    const ask = { choreId: id, whoId: null, why: "never", since: "2027-05-03" };
    expect([evening().asking, evening(sam).asking]).toEqual([[ask], [ask]]);
  });
});
