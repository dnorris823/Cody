import { beforeEach, describe, expect, it } from "vitest";
import * as repo from "../server/repo.ts";
import { isWelcomeBack } from "../server/welcomeBack.ts";
import type { Chore, ChoreDone, DoneTotals, User } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";

describe("isWelcomeBack", () => {
  // 10 a.m. Monday, March 2, 2026, in Los Angeles.
  const monday = "2026-03-02T18:00:00Z";

  it("welcomes a person back after three days with none", () => {
    // Friday. Tuesday, Wednesday and Thursday had none.
    expect(isWelcomeBack(monday, new Date("2026-03-06T18:00:00Z"), tz)).toBe(true);
  });

  it("does not after only two days with none", () => {
    // Thursday. Only Tuesday and Wednesday had none.
    expect(isWelcomeBack(monday, new Date("2026-03-05T18:00:00Z"), tz)).toBe(false);
  });

  it("does not on the same day or the next", () => {
    expect(isWelcomeBack(monday, new Date("2026-03-02T23:00:00Z"), tz)).toBe(false);
    expect(isWelcomeBack(monday, new Date("2026-03-03T18:00:00Z"), tz)).toBe(false);
  });

  it("does not on a person's first chore ever", () => {
    expect(isWelcomeBack(null, new Date("2026-03-06T18:00:00Z"), tz)).toBe(false);
  });

  it("counts days in the family's timezone", () => {
    // 11 p.m. Monday in Los Angeles is already Tuesday in UTC. Counted in UTC,
    // Friday would be only two days with none.
    const lateMonday = "2026-03-03T07:00:00Z";
    expect(isWelcomeBack(lateMonday, new Date("2026-03-06T18:00:00Z"), tz)).toBe(true);
    // 9 p.m. Thursday in Los Angeles is Friday in UTC, and still too soon.
    expect(isWelcomeBack(lateMonday, new Date("2026-03-06T05:00:00Z"), tz)).toBe(false);
  });

  it("counts calendar days across the change to daylight saving time", () => {
    // Clocks go forward on Sunday, March 8, 2026. Saturday, then Wednesday.
    const saturday = "2026-03-07T20:00:00Z";
    expect(isWelcomeBack(saturday, new Date("2026-03-10T19:00:00Z"), tz)).toBe(false);
    expect(isWelcomeBack(saturday, new Date("2026-03-11T19:00:00Z"), tz)).toBe(true);
  });
});

describe("the done endpoint", () => {
  let t: ReturnType<typeof makeApp>;
  let dishes: Chore;
  beforeEach(async () => {
    t = makeApp();
    dishes = await t.json<Chore>(
      t.request(t.alex, "/api/chores", "POST", {
        title: "Dishes",
        areaId: null,
        assigneeId: t.alex.id,
        cadence: "daily",
      }),
    );
  });

  const done = (user: User) =>
    t.json<ChoreDone>(t.request(user, `/api/chores/${dishes.id}/done`, "POST"));
  const doneDaysAgo = (user: User, days: number) =>
    t.db
      .prepare("INSERT INTO completions (chore_id, user_id, done_at) VALUES (?, ?, ?)")
      .run(dishes.id, user.id, new Date(Date.now() - days * 86_400_000).toISOString());

  it("returns the chore", async () => {
    const chore = await done(t.alex);
    expect(chore.title).toBe("Dishes");
    expect(chore.due).toBe(false);
  });

  it("does not welcome back a person's first chore", async () => {
    expect((await done(t.alex)).welcomeBack).toBe(false);
  });

  it("welcomes a person back once after a gap", async () => {
    doneDaysAgo(t.alex, 5);
    expect((await done(t.alex)).welcomeBack).toBe(true);
    expect((await done(t.alex)).welcomeBack).toBe(false);
  });

  it("does not welcome back someone who was here yesterday", async () => {
    doneDaysAgo(t.alex, 1);
    expect((await done(t.alex)).welcomeBack).toBe(false);
  });

  it("looks only at what this person did", async () => {
    doneDaysAgo(t.alex, 5);
    doneDaysAgo(t.sam, 1);
    expect((await done(t.alex)).welcomeBack).toBe(true);
    expect((await done(t.sam)).welcomeBack).toBe(false);
  });
});

describe("done totals", () => {
  let t: ReturnType<typeof makeApp>;
  let choreId: number;
  beforeEach(() => {
    t = makeApp();
    choreId = repo.createChore(
      t.db,
      { userId: t.alex.id, via: "app" },
      tz,
      { title: "Dishes", areaId: null, assigneeId: t.alex.id, cadence: "daily" },
    ).id;
  });

  const doneAt = (user: User, iso: string) =>
    t.db
      .prepare("INSERT INTO completions (chore_id, user_id, done_at) VALUES (?, ?, ?)")
      .run(choreId, user.id, iso);

  it("starts at zero", async () => {
    const totals = await t.json<DoneTotals>(t.request(t.alex, "/api/me/done"));
    expect(totals).toEqual({ thisMonth: 0, allTime: 0 });
  });

  it("counts this person's chores this month and in all", async () => {
    doneAt(t.alex, "2025-11-20T18:00:00Z");
    doneAt(t.alex, new Date().toISOString());
    doneAt(t.sam, new Date().toISOString());
    const totals = await t.json<DoneTotals>(t.request(t.alex, "/api/me/done"));
    expect(totals).toEqual({ thisMonth: 1, allTime: 2 });
  });

  it("uses months in the family's timezone", () => {
    // 9 p.m. February 28 in Los Angeles, though March 1 in UTC.
    doneAt(t.alex, "2026-03-01T05:00:00Z");
    // 11 p.m. March 31 in Los Angeles, though April 1 in UTC.
    doneAt(t.alex, "2026-04-01T06:00:00Z");
    const totals = repo.doneTotals(t.db, t.alex.id, tz, new Date("2026-03-15T18:00:00Z"));
    expect(totals).toEqual({ thisMonth: 1, allTime: 2 });
  });

  it("drops a completion that was undone", async () => {
    await t.request(t.alex, `/api/chores/${choreId}/done`, "POST");
    const [latest] = repo.listHistory(t.db, 1);
    await t.request(t.alex, `/api/history/${latest?.id}/undo`, "POST");
    const totals = await t.json<DoneTotals>(t.request(t.alex, "/api/me/done"));
    expect(totals).toEqual({ thisMonth: 0, allTime: 0 });
  });
});
