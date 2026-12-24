// Pausing the house: what stands still, when it comes back, and what it never counts as.
// Invented people and chores only.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPause, currentPause, endPause, pauseLine, updatePause } from "../server/pause.ts";
import * as repo from "../server/repo.ts";
import { slipAsks } from "../server/slips.ts";
import { tonight } from "../server/tonight.ts";
import { undo } from "../server/undo.ts";
import { week } from "../server/week.ts";
import { closedLabel } from "../shared/choreDates.ts";
import type { PauseInput } from "../shared/pause.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
let t: ReturnType<typeof makeApp>;
let alex: repo.Actor;
/** Noon on a day of May 2027. May 3 is a Monday. */
const go = (day: number) =>
  vi.setSystemTime(new Date(`2027-05-${String(day).padStart(2, "0")}T19:00:00Z`));
const on = (day: number) => `2027-05-${String(day).padStart(2, "0")}`;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  go(3);
  t = makeApp();
  alex = { userId: t.alex.id, via: "app" };
});
afterEach(() => {
  vi.useRealTimers();
});

const add = (title: string, more: Partial<repo.ChoreInput> = {}) =>
  repo.createChore(t.db, alex, tz, {
    title,
    areaId: null,
    assigneeId: t.alex.id,
    cadence: "daily",
    ...more,
  }).id;
const get = (id: number) => repo.getChore(t.db, id, tz, t.alex.id);
const done = (id: number) => repo.completeChore(t.db, alex, tz, id);
const latest = () => repo.listHistory(t.db, 1, t.alex.id)[0];
const pause = (from: number, to: number, more: Partial<PauseInput> = {}) =>
  createPause(t.db, alex, tz, {
    startsOn: on(from),
    endsOn: on(to),
    onlyMe: false,
    carryOn: [],
    planId: null,
    ...more,
  });
const names = (list: ReadonlyArray<{ choreId: number }>) => list.map((x) => get(x.choreId).title);

describe("a paused house", () => {
  it("stops the chores, and lets the ones that carry on go on", () => {
    const [dishes, cat] = [add("Dishes"), add("Feed the cat")];
    pause(4, 7, { carryOn: [cat] });
    expect(get(dishes).due).toBe(true);
    go(5);
    expect([get(dishes).due, get(cat).due]).toEqual([false, true]);
    expect(get(dishes).closed).toEqual({ opensOn: on(8) });
    expect(closedLabel(get(dishes), on(5))).toBe("Paused until May 8");
    expect(names(tonight(t.db, tz, t.alex.id).list)).toEqual(["Feed the cat"]);
    go(8);
    expect(get(dishes)).toMatchObject({ due: true, closed: null, points: { dueOn: on(8) } });
  });

  it("brings chores back over a week, and none of them late", () => {
    // Away from the 4th to the 13th, back on the 14th.
    const every = (title: string, everyDays: number) => add(title, { cadence: "every", everyDays });
    const three = every("Every 3 days", 3);
    const five = every("Every 5 days", 5);
    const twelve = every("Every 12 days", 12);
    const old = every("Late already", 20);
    for (const id of [three, five, twelve]) done(id);
    pause(4, 13);
    go(14);
    // Due on the 6th, the 8th and the 15th: 2 and 4 days in, and after the trip.
    expect([three, five, twelve, old].map((id) => get(id).points.dueOn)).toEqual([
      on(16),
      on(18),
      on(15),
      on(14),
    ]);
  });

  it("keeps a set weekday on its day", () => {
    const trash = add("Trash", { cadence: "weekly", weekday: 2 });
    go(4);
    done(trash);
    pause(10, 12);
    go(13);
    expect(get(trash).points.dueOn).toBe(on(18));
  });

  it("leaves a task with a day alone", () => {
    const letter = add("Send the letter", { cadence: "once", dueOn: on(6) });
    const shelf = add("Fix the shelf", { cadence: "once" });
    pause(4, 8);
    go(6);
    expect([get(letter).due, get(shelf).due]).toEqual([true, false]);
  });

  it("stops only one person's chores when only they are away", () => {
    const mine = add("Dishes");
    const theirs = add("Bottles", { assigneeId: t.sam.id });
    pause(3, 5, { onlyMe: true });
    expect([get(mine).due, get(theirs).due]).toEqual([false, true]);
  });

  it("shows on the week ahead", () => {
    const mop = add("Mop", { cadence: "every", everyDays: 2 });
    done(mop);
    pause(5, 6);
    const days = week(t.db, tz, t.alex.id).days;
    expect(days.filter((d) => d.rounds.length > 0).map((d) => d.date)).toEqual([on(7), on(9)]);
  });

  it("is never a slip, and never pays a rescue", () => {
    const mop = add("Mop", { cadence: "every", everyDays: 20 });
    for (const day of [3, 4, 5]) {
      go(day);
      tonight(t.db, tz, t.alex.id);
    }
    // Two evenings slipped. The third is the first evening away.
    pause(5, 20);
    go(21);
    const chores = () => repo.listChores(t.db, tz, t.alex.id);
    expect(slipAsks(t.db, tz, chores())).toEqual([]);
    expect(get(mop).points.lines.some((l) => /wait/i.test(l.label))).toBe(false);
  });
});

describe("one pause at a time", () => {
  it("refuses a second one, and days that make no sense", () => {
    pause(4, 7);
    expect(() => pause(9, 10)).toThrow("The house is paused from tomorrow to Friday already");
    expect(() => pause(9, 8)).toThrow("before the first");
    go(20);
    expect(() => pause(4, 7)).toThrow("Those days are over");
  });

  it("can change, end early and be undone", () => {
    const dishes = add("Dishes");
    const { id } = pause(4, 9);
    updatePause(t.db, alex, tz, id, {
      startsOn: on(4),
      endsOn: on(12),
      onlyMe: false,
      carryOn: [],
      planId: null,
    });
    go(6);
    expect(currentPause(t.db, tz)).toMatchObject({ endsOn: on(12), stopped: [dishes] });
    endPause(t.db, alex, tz, id);
    expect(currentPause(t.db, tz)).toBeNull();
    expect(get(dishes)).toMatchObject({ due: true, points: { dueOn: on(6) } });

    const back = () => undo(t.db, alex, tz, latest()?.id ?? 0);
    back();
    expect(get(dishes).due).toBe(false);
    expect(latest()?.summary).toBe("Undid: The house carries on as usual");
  });

  it("has one sentence for Cody", () => {
    expect(pauseLine(t.db, tz)).toBeNull();
    pause(4, 7, { onlyMe: true });
    expect(pauseLine(t.db, tz)).toBe("Alex's chores stand still from tomorrow to Friday.");
    go(5);
    expect(pauseLine(t.db, tz)).toBe("Alex's chores stand still until Friday.");
  });

  it("goes away when undone, or when taken back before it began", () => {
    const { id } = pause(4, 7);
    undo(t.db, alex, tz, latest()?.id ?? 0);
    expect(currentPause(t.db, tz)).toBeNull();
    const next = pause(5, 7);
    expect(next.id).not.toBe(id);
    endPause(t.db, alex, tz, next.id);
    expect(currentPause(t.db, tz)).toBeNull();
  });

  it("works over the API", async () => {
    const dishes = add("Dishes");
    const call = (method: string, path: string, body?: unknown) =>
      t.request(t.sam, `/api${path}`, method, body);
    const body = { startsOn: on(3), endsOn: on(5), onlyMe: false, carryOn: [], planId: null };
    expect((await call("POST", "/pause", body)).status).toBe(201);
    expect((await call("POST", "/pause", body)).status).toBe(409);
    const now = await (await call("GET", "/pause")).json();
    expect(now).toMatchObject({ stopped: [dishes], whoId: null });
    expect((await call("DELETE", `/pause/${now.id}`)).status).toBe(204);
    expect(await (await call("GET", "/pause")).json()).toBeNull();
  });
});
