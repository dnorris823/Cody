// The next seven days for the new first page. Invented people and chores only.
// May 3, 2027 is a Monday.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agreeHandoff } from "../server/handoffs.ts";
import * as repo from "../server/repo.ts";
import { week } from "../server/week.ts";
import type { Week } from "../shared/types.ts";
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

const weekFor = (userId = alex) => week(f.t.db, tz, userId);
/** "Mop (Alex)" for each round, by how many days from today it falls. */
function rounds(w: Week): Record<number, string[]> {
  const name = (id: number | null) => (id === alex ? "Alex" : id === sam ? "Sam" : "nobody");
  const title = new Map(w.chores.map((c) => [c.id, c.title]));
  const out: Record<number, string[]> = {};
  w.days.forEach((d, n) => {
    if (d.rounds.length > 0)
      out[n] = d.rounds.map((r) => `${title.get(r.choreId)} (${name(r.whoId)})`).sort();
  });
  return out;
}
const minutes = (w: Week) => w.days.map((d) => d.minutes);

describe("the week ahead", () => {
  it("has seven days from today, and each chore once in its list", () => {
    f.add("Water the plants", { cadence: "every", everyDays: 3 });
    const w = weekFor();
    expect([w.today, w.days.length, w.days[6]?.date]).toEqual(["2027-05-03", 7, "2027-05-09"]);
    expect(rounds(w)).toEqual({
      0: ["Water the plants (Alex)"],
      3: ["Water the plants (Alex)"],
      6: ["Water the plants (Alex)"],
    });
    expect(w.chores.map((c) => c.title)).toEqual(["Water the plants"]);
  });

  it("goes as far ahead as the month asks for", async () => {
    f.add("Water the plants", { cadence: "every", everyDays: 30 });
    const res = await f.t.request(f.t.alex, "/api/week?days=61");
    const w = (await res.json()) as Week;
    expect(w.days).toHaveLength(61);
    expect(Object.keys(rounds(w))).toEqual(["0", "30", "60"]);
    expect((await f.t.request(f.t.alex, "/api/week?days=900")).status).toBe(400);
  });

  it("agrees with the Calendar page on every day", () => {
    const first = f.add("Pick a paint", { dueOn: "2027-05-05" });
    const second = f.add("Paint the shed", { startsOn: "2027-05-01", dueOn: "2027-05-08" });
    f.wait(second, first);
    f.add("Take out the bins", { cadence: "weekly", weekday: 4 });
    f.add("Mop the floor", { cadence: "weekly" });
    f.add("Shake the rug", { cadence: "every", everyDays: 2, assigneeId: sam });
    f.add("Mow the lawn", { cadence: "weekly", seasonFrom: "05-06", seasonTo: "09-30" });
    f.add("Return the ladder", { dueOn: "2027-05-30" });
    const page = repo.choresByDay(f.t.db, tz, "2027-05-03", 7, alex);
    expect(weekFor().days.map((d) => d.rounds.map((r) => [r.choreId, r.overdue]))).toEqual(
      page.days.map((d) => d.chores.map((c) => [c.chore.id, c.overdue])),
    );
  });

  it("names a daily chore today only, and counts its minutes on every day", () => {
    f.add("Run the dishwasher", { cadence: "daily", typedEstimateMinutes: 5 });
    f.add("Mop the floor", { cadence: "weekly", weekday: 5, typedEstimateMinutes: 20 });
    const w = weekFor();
    expect(rounds(w)).toEqual({
      0: ["Run the dishwasher (Alex)"],
      4: ["Mop the floor (Alex)"],
    });
    expect(minutes(w)).toEqual([5, 5, 5, 5, 25, 5, 5]);
  });

  it("drops a daily chore from today once it is done", () => {
    const id = f.add("Run the dishwasher", { cadence: "daily", typedEstimateMinutes: 5 });
    f.done(id);
    expect(rounds(weekFor())).toEqual({});
    expect(minutes(weekFor())).toEqual([0, 5, 5, 5, 5, 5, 5]);
  });

  it("gives each person only their own minutes, and counts 10 without an estimate", () => {
    f.add("Mop the floor", { typedEstimateMinutes: 20 });
    f.add("Dust the shelves", { assigneeId: sam });
    f.add("Book the pet sitter", { assigneeId: null });
    expect(minutes(weekFor(alex))[0]).toBe(20);
    expect(minutes(weekFor(sam))[0]).toBe(10);
    expect(rounds(weekFor(sam))[0]).toContain("Book the pet sitter (nobody)");
  });

  it("gives a handed-over round to the one who took it, and the next to its usual person", () => {
    const id = f.add("Shake the rug", {
      cadence: "every",
      everyDays: 3,
      typedEstimateMinutes: 10,
    });
    agreeHandoff(f.t.db, f.alex, tz, id, sam);
    expect(rounds(weekFor())).toEqual({
      0: ["Shake the rug (Sam)"],
      3: ["Shake the rug (Alex)"],
      6: ["Shake the rug (Alex)"],
    });
    expect(minutes(weekFor(sam))).toEqual([10, 0, 0, 0, 0, 0, 0]);
    expect(minutes(weekFor(alex))).toEqual([0, 0, 0, 10, 0, 0, 10]);
  });

  it("names a chore that waits, and leaves it out of tonight's minutes", () => {
    const wash = f.add("Wash the towels", { typedEstimateMinutes: 5 });
    const fold = f.add("Fold the towels", { typedEstimateMinutes: 15 });
    f.wait(fold, wash);
    const w = weekFor();
    expect(rounds(w)[0]).toEqual(["Fold the towels (Alex)", "Wash the towels (Alex)"]);
    expect(w.days[0]?.rounds.every((r) => !r.overdue)).toBe(true);
    expect(minutes(w)[0]).toBe(5);
  });

  it("marks what is late, but never a flexible chore", () => {
    f.add("Mop the floor", { cadence: "weekly" });
    f.add("Dust the shelves", { cadence: "weekly", flexible: true });
    vi.setSystemTime(on("2027-05-05"));
    const w = weekFor();
    const late = w.days[0]?.rounds.filter((r) => r.overdue).map((r) => r.choreId);
    expect(w.chores.filter((c) => late?.includes(c.id)).map((c) => c.title)).toEqual([
      "Mop the floor",
    ]);
  });

  it("answers over the API, for the person who asks", async () => {
    f.add("Mop the floor", { typedEstimateMinutes: 20 });
    const res = await f.t.request(f.t.sam, "/api/week");
    expect(res.status).toBe(200);
    const w = (await res.json()) as Week;
    expect(w.chores).toHaveLength(1);
    expect(minutes(w)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
});
