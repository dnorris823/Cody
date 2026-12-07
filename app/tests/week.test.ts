import { beforeEach, describe, expect, it } from "vitest";
import { localMidnight, weekStart } from "../server/dates.ts";
import * as repo from "../server/repo.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";

describe("weekStart", () => {
  it("puts a Sunday and the following Monday in different weeks", () => {
    expect(weekStart("2026-03-08")).toBe("2026-03-02"); // Sunday
    expect(weekStart("2026-03-09")).toBe("2026-03-09"); // Monday
  });

  it("finds the Monday from any day of the week", () => {
    expect(weekStart("2026-03-04")).toBe("2026-03-02");
    expect(weekStart("2026-01-01")).toBe("2025-12-29"); // across a year
  });
});

describe("localMidnight", () => {
  it("is 8 a.m. UTC in Pacific standard time", () => {
    expect(localMidnight("2026-03-02", tz).toISOString()).toBe("2026-03-02T08:00:00.000Z");
  });

  it("is 7 a.m. UTC in Pacific daylight time", () => {
    expect(localMidnight("2026-03-09", tz).toISOString()).toBe("2026-03-09T07:00:00.000Z");
  });

  it("uses the offset at midnight on the days the clocks change", () => {
    // Clocks go forward at 2 a.m. on March 8 and back at 2 a.m. on November 1.
    expect(localMidnight("2026-03-08", tz).toISOString()).toBe("2026-03-08T08:00:00.000Z");
    expect(localMidnight("2026-11-01", tz).toISOString()).toBe("2026-11-01T07:00:00.000Z");
    expect(localMidnight("2026-11-02", tz).toISOString()).toBe("2026-11-02T08:00:00.000Z");
  });
});

describe("done this week", () => {
  let t: ReturnType<typeof makeApp>;
  let choreId: number;
  beforeEach(() => {
    t = makeApp();
    choreId = repo.createChore(t.db, { userId: t.alex.id, via: "app" }, tz, {
      title: "Dishes",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "daily",
    }).id;
  });

  const doneAt = (iso: string) =>
    t.db
      .prepare("INSERT INTO completions (chore_id, user_id, done_at) VALUES (?, ?, ?)")
      .run(choreId, t.alex.id, iso);
  const countAt = (iso: string) =>
    repo.summary(t.db, t.alex, tz, new Date(iso)).doneThisWeek.find((w) => w.userId === t.alex.id)
      ?.count ?? 0;

  it("counts late Sunday night in that week, and starts again on Monday", () => {
    doneAt("2026-03-09T06:30:00Z"); // 11:30 p.m. Sunday, March 8
    expect(countAt("2026-03-09T06:45:00Z")).toBe(1); // 11:45 p.m. Sunday
    expect(countAt("2026-03-09T19:00:00Z")).toBe(0); // noon Monday
  });

  it("does not drop a completion until the week ends", () => {
    doneAt("2026-03-02T18:00:00Z"); // 10 a.m. Monday, March 2
    // A rolling 7 days would have lost it by Sunday afternoon.
    expect(countAt("2026-03-08T22:00:00Z")).toBe(1); // 3 p.m. Sunday
  });

  it("covers the whole week across a daylight saving change", () => {
    doneAt("2026-03-02T07:30:00Z"); // 11:30 p.m. Sunday, March 1: the week before
    doneAt("2026-03-02T08:30:00Z"); // 12:30 a.m. Monday, March 2, standard time
    doneAt("2026-03-09T06:30:00Z"); // 11:30 p.m. Sunday, March 8, daylight time
    expect(countAt("2026-03-09T06:45:00Z")).toBe(2);
  });
});
