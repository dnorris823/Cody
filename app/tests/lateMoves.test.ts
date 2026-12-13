// A task that finishes late, or that someone moves, takes the tasks waiting for
// it along (issue 200). Invented people, tasks and plans only.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPlan, updatePlan } from "../server/plans.ts";
import * as repo from "../server/repo.ts";
import { undo } from "../server/undo.ts";
import type { Chore } from "../shared/types.ts";
import { isTight, movesBehind } from "../shared/waits.ts";
import { on, titles, tz, waitsFixture } from "./waitsFixture.ts";

let f: ReturnType<typeof waitsFixture>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: on("2027-05-03") });
  f = waitsFixture();
});
afterEach(() => {
  vi.useRealTimers();
});

/** The newest history line about one chore. */
const newestAbout = (id: number) =>
  repo.listHistory(f.t.db, 1, null, { thing: { entity: "chore", id } })[0]?.summary;

describe("a task that finishes late, outside a plan", () => {
  it("moves the tasks that wait for it, through a chain, as one change", () => {
    const { add, wait, done, days, latest, undoLatest, history, sam } = f;
    const first = add("Pick the dates", { dueOn: "2027-05-05" });
    const second = add("Book the train", { startsOn: "2027-05-06", dueOn: "2027-05-10" });
    const third = add("Pack", { dueOn: "2027-05-20" });
    const other = add("Water the plants", { dueOn: "2027-05-20" });
    wait(second, first);
    wait(third, second);

    vi.setSystemTime(on("2027-05-08"));
    done(first, sam);
    expect(days(second)).toEqual(["2027-05-09", "2027-05-13"]);
    expect(days(third)).toEqual([null, "2027-05-23"]);
    expect(days(other)).toEqual([null, "2027-05-20"]);
    expect(latest()).toMatchObject({ action: "complete", undoable: true });
    expect(latest().summary).toContain("2 tasks waiting for it moved later");
    expect(newestAbout(second)).toBe('"Book the train" moved 3 days later');
    const completion = latest().id;

    // The next one runs two days later still, and the last one follows.
    vi.setSystemTime(on("2027-05-15"));
    done(second);
    expect(days(third)).toEqual([null, "2027-05-25"]);
    expect(history().find((h) => h.id === completion)?.undoable).toBe(false);
    undoLatest();
    expect(days(third)).toEqual([null, "2027-05-23"]);
  });

  it("puts every moved date back when the completion is undone", () => {
    const { add, wait, done, days, get, undoLatest } = f;
    const first = add("Pick the dates", { dueOn: "2027-05-05" });
    const second = add("Book the train", { startsOn: "2027-05-06", dueOn: "2027-05-10" });
    const third = add("Pack", { dueOn: "2027-05-20" });
    wait(second, first);
    wait(third, second);
    vi.setSystemTime(on("2027-05-08"));
    done(first);
    undoLatest();
    expect(get(first).lastDoneAt).toBeNull();
    expect(days(second)).toEqual(["2027-05-06", "2027-05-10"]);
    expect(days(third)).toEqual([null, "2027-05-20"]);
    expect(get(second)).toMatchObject({ waiting: true, waitsFor: [{ lateDays: 0 }] });
    // Done again, it moves them by the same number of days.
    done(first);
    expect(days(second)).toEqual(["2027-05-09", "2027-05-13"]);
  });

  it("moves nothing for a task on time, or one with no due day", () => {
    const { add, wait, done, days, latest } = f;
    const onTime = add("Pick the dates", { dueOn: "2027-05-03" });
    const undated = add("Find the tickets");
    const then = add("Pack", { dueOn: "2027-05-20" });
    wait(then, onTime, undated);
    done(onTime);
    vi.setSystemTime(on("2027-05-10"));
    done(undated);
    expect(days(then)).toEqual([null, "2027-05-20"]);
    expect(latest().summary).not.toContain("moved");
  });

  it("uses the largest delay and never adds them up", () => {
    const { add, wait, done, get } = f;
    const a = add("Find the passports", { dueOn: "2027-05-04" });
    const b = add("Wash the bags", { dueOn: "2027-05-05" });
    const c = add("Buy a lock", { dueOn: "2027-05-06" });
    const then = add("Pack", { dueOn: "2027-05-20" });
    wait(then, a, b, c);
    vi.setSystemTime(on("2027-05-07"));
    done(a); // 3 days late
    expect(get(then).dueOn).toBe("2027-05-23");
    done(b); // 2 days late
    expect(get(then).dueOn).toBe("2027-05-23");
    expect(newestAbout(then)).toBe('"Pack" keeps its dates after a delay');
    vi.setSystemTime(on("2027-05-11"));
    done(c); // 5 days late
    expect(get(then).dueOn).toBe("2027-05-25");
  });

  it("doesn't add a delay that came another way round", () => {
    const { add, wait, done, get } = f;
    const start = add("Pick the dates", { dueOn: "2027-05-04" });
    const left = add("Book the train", { dueOn: "2027-05-08" });
    const right = add("Book a room", { dueOn: "2027-05-07" });
    const end = add("Print the tickets", { dueOn: "2027-05-12" });
    wait(left, start);
    wait(end, left, right);
    vi.setSystemTime(on("2027-05-07"));
    done(start); // 3 days late, so left and end move.
    expect([get(left).dueOn, get(end).dueOn]).toEqual(["2027-05-11", "2027-05-15"]);
    vi.setSystemTime(on("2027-05-10"));
    done(right); // 3 days late too, which end already made room for.
    expect(get(end).dueOn).toBe("2027-05-15");
    vi.setSystemTime(on("2027-05-13"));
    done(left); // 2 days past its new day.
    expect(get(end).dueOn).toBe("2027-05-17");
  });

  it("starts the count again once a person picks the day", () => {
    const { add, wait, done, get, undoLatest, t, alex } = f;
    const a = add("Find the passports", { dueOn: "2027-05-04" });
    const b = add("Wash the bags", { dueOn: "2027-05-05" });
    const then = add("Pack", { dueOn: "2027-05-20" });
    wait(then, a, b);
    vi.setSystemTime(on("2027-05-07"));
    done(a);
    repo.updateChore(t.db, alex, tz, then, { dueOn: "2027-05-30" });
    expect(get(then).waitsFor.map((w) => w.lateDays)).toEqual([0, 0]);
    undoLatest();
    expect(Math.max(...get(then).waitsFor.map((w) => w.lateDays))).toBe(3);
    repo.updateChore(t.db, alex, tz, then, { dueOn: "2027-05-30" });
    done(b); // 2 days late
    expect(get(then).dueOn).toBe("2027-06-01");
  });

  it("leaves a repeating chore and a task with no due day as they are", () => {
    const { add, wait, done, days, undoLatest } = f;
    const first = add("Pick the dates", { dueOn: "2027-05-04" });
    const weekly = add("Check the map", { cadence: "weekly" });
    const behindWeekly = add("Draw a route", { dueOn: "2027-05-20" });
    const undated = add("Ask around", { startsOn: "2027-05-05" });
    const behindUndated = add("Pack", { dueOn: "2027-05-20" });
    wait(weekly, first);
    wait(behindWeekly, weekly);
    wait(undated, first);
    wait(behindUndated, undated);
    vi.setSystemTime(on("2027-05-06"));
    done(first);
    expect(days(undated)).toEqual(["2027-05-05", null]);
    expect(days(behindWeekly)).toEqual([null, "2027-05-20"]);
    // The delay passes through the one with no day of its own.
    expect(days(behindUndated)).toEqual([null, "2027-05-22"]);
    undoLatest();
    expect(days(behindUndated)).toEqual([null, "2027-05-20"]);
  });

  it("can't be undone once a moved task changed again", () => {
    const { add, wait, done, latest, t, alex } = f;
    const first = add("Pick the dates", { dueOn: "2027-05-04" });
    const then = add("Pack", { dueOn: "2027-05-20" });
    wait(then, first);
    vi.setSystemTime(on("2027-05-06"));
    done(first);
    const completion = latest().id;
    repo.updateChore(t.db, alex, tz, then, { energy: "low" });
    expect(() => undo(t.db, alex, tz, completion)).toThrow("It changed again since");
  });

  it("closes a session that ran out without losing its place in the history", () => {
    const { add, wait, done, latest, t, sam } = f;
    const first = add("Pick the dates", { dueOn: "2027-05-04" });
    const then = add("Pack", { dueOn: "2027-05-20" });
    wait(then, first);
    repo.startSession(t.db, sam, tz, then);
    vi.setSystemTime(on("2027-05-06"));
    done(first);
    expect(latest()).toMatchObject({ entity: "chore", action: "complete", undoable: true });
  });
});

describe("a task that finishes late, in a plan", () => {
  /** A week away from June 12, 2027. Each task waits for the one before it. */
  function trip(...tasks: Array<{ title: string; dueOffset?: number; dueOn?: string }>) {
    const made = createPlan(f.t.db, f.alex, tz, {
      title: "Beach trip",
      kind: "trip",
      eventOn: "2027-06-12",
      endsOn: "2027-06-19",
      tasks,
    });
    const ids = made.tasks.map((c) => c.id);
    ids.slice(1).forEach((id, i) => {
      f.wait(id, ids[i] as number);
    });
    return { plan: made.plan, ids: ids as [number, number, number, number] };
  }

  it("moves them the same way, counted or exact", () => {
    const { ids } = trip(
      { title: "Pick the dates", dueOffset: -30 },
      { title: "Book the train", dueOffset: -20 },
      { title: "Renew the pass", dueOn: "2027-06-01" },
    );
    const [dates, train, pass] = ids;
    vi.setSystemTime(on("2027-05-16")); // Due May 13.
    f.done(dates);
    expect(f.get(train)).toMatchObject({
      startsOn: "2027-05-19",
      dueOn: "2027-05-26",
      plan: { dueOffset: -17, showDays: 7 },
    });
    expect(f.get(pass)).toMatchObject({
      startsOn: "2027-05-28",
      dueOn: "2027-06-04",
      plan: { dueOffset: null },
    });
    expect([train, pass].map((id) => isTight(f.get(id)))).toEqual([false, false]);
    f.undoLatest();
    expect(f.get(train)).toMatchObject({ dueOn: "2027-05-23", plan: { dueOffset: -20 } });
    expect(f.get(pass)).toMatchObject({ dueOn: "2027-06-01", plan: { dueOffset: null } });
  });

  it("stops at the event's first day, and says Tight", () => {
    const { t, alex, get } = f;
    const { plan, ids } = trip(
      { title: "Book the train", dueOffset: -10 },
      { title: "Pack", dueOffset: -2 },
      { title: "Lock up", dueOffset: 0 },
      { title: "Return the keys", dueOffset: 5 },
    );
    const [train, pack, lock, keys] = ids;
    const outside = f.add("Tell the office", { dueOn: "2027-06-14" });
    f.wait(outside, pack);
    vi.setSystemTime(on("2027-06-07")); // Due June 2, so 5 days late.
    f.done(train);
    expect([pack, lock].map((id) => get(id).dueOn)).toEqual(["2027-06-12", "2027-06-12"]);
    expect([pack, lock].map((id) => isTight(get(id)))).toEqual([true, true]);
    // What waits for a task moves only as far as that task did.
    expect(get(outside).dueOn).toBe("2027-06-16");
    expect(get(keys).dueOn).toBe("2027-06-17");
    expect(isTight(get(keys))).toBe(false);

    // Moving the event takes it along. A new due day clears the mark.
    updatePlan(t.db, alex, tz, plan.id, { eventOn: "2027-06-14" });
    expect(get(pack).dueOn).toBe("2027-06-14");
    expect(isTight(get(pack))).toBe(true);
    repo.updateChore(t.db, alex, tz, pack, { dueOffset: -1 });
    expect(isTight(get(pack))).toBe(false);
    f.undoLatest();
    expect(isTight(get(pack))).toBe(true);
  });

  it("stops at the plan's last day after the event starts", () => {
    const { get } = f;
    const { plan, ids } = trip(
      { title: "Book the boat", dueOffset: 1 },
      { title: "Return the boat", dueOffset: 5 },
    );
    const [book, giveBack] = ids;
    const unpack = f.add("Unpack", { planId: plan.id, dueOffset: 8 });
    f.wait(unpack, book);
    vi.setSystemTime(on("2027-06-18")); // Due June 13.
    f.done(book);
    expect(get(giveBack).dueOn).toBe("2027-06-19");
    expect(isTight(get(giveBack))).toBe(true);
    // Already past the last day, so it stays, and never moves back.
    expect(get(unpack).dueOn).toBe("2027-06-20");
    f.undoLatest();
    expect(get(giveBack).dueOn).toBe("2027-06-17");
    expect(isTight(get(giveBack))).toBe(false);
  });
});

describe("a due day moved by hand", () => {
  const patch = (id: number, body: object) =>
    f.t.request(f.t.alex, `/api/chores/${id}`, "PATCH", body);

  it("takes the waiting tasks along only when asked, as one change", async () => {
    const { add, wait, days, get, latest, undoLatest } = f;
    const first = add("Pick the dates", { dueOn: "2027-05-05" });
    const second = add("Book the train", { startsOn: "2027-05-06", dueOn: "2027-05-10" });
    const third = add("Pack", { dueOn: "2027-05-20" });
    wait(second, first);
    wait(third, second);
    // What the page asks about.
    const asks = movesBehind(f.chores(), first, 4, true);
    expect(titles(asks.map((m) => m.chore))).toEqual(["Book the train", "Pack"]);

    await patch(first, { dueOn: "2027-05-09" });
    expect(days(second)).toEqual(["2027-05-06", "2027-05-10"]);
    undoLatest();

    expect((await patch(first, { dueOn: "2027-05-09", moveWaiting: true })).status).toBe(200);
    expect(days(second)).toEqual(["2027-05-10", "2027-05-14"]);
    expect(days(third)).toEqual([null, "2027-05-24"]);
    expect(latest().summary).toBe('"Pick the dates" is now due by May 9, 2027');
    undoLatest();
    expect([first, second, third].map((id) => get(id).dueOn)).toEqual([
      "2027-05-05",
      "2027-05-10",
      "2027-05-20",
    ]);

    // Earlier works too.
    await patch(first, { dueOn: "2027-05-04", moveWaiting: true });
    expect(days(second)).toEqual(["2027-05-05", "2027-05-09"]);
    expect(days(third)).toEqual([null, "2027-05-19"]);
  });

  it("stops at the plan's limit too", async () => {
    const { tasks } = createPlan(f.t.db, f.alex, tz, {
      title: "Picnic",
      kind: "other",
      eventOn: "2027-05-20",
      tasks: [
        { title: "Buy the food", dueOffset: -5 },
        { title: "Pack the basket", dueOffset: -1 },
      ],
    });
    const [food, basket] = tasks as [Chore, Chore];
    f.wait(basket.id, food.id);
    await patch(food.id, { dueOffset: -2, showDays: 7, moveWaiting: true });
    expect(f.get(basket.id).dueOn).toBe("2027-05-20");
    expect(isTight(f.get(basket.id))).toBe(true);
  });
});
