import { beforeEach, describe, expect, it } from "vitest";
import { type Db, openDb } from "../server/db.ts";
import { dailyDue, lastSlot, zonedInstant } from "../server/schedule.ts";
import { daily, type Job, jobStatuses, tick } from "../server/scheduler.ts";

const tz = "America/Los_Angeles";

describe("schedule math", () => {
  it("converts a wall-clock time in the family's zone to an instant", () => {
    // 8 p.m. in Los Angeles in winter is 04:00 UTC the next day.
    expect(zonedInstant("2026-01-15", "20:00", tz).toISOString()).toBe("2026-01-16T04:00:00.000Z");
    // In summer the offset is one hour less.
    expect(zonedInstant("2026-07-15", "20:00", tz).toISOString()).toBe("2026-07-16T03:00:00.000Z");
  });

  it("finds today's slot once it has passed, yesterday's before", () => {
    const evening = new Date("2026-01-16T05:00:00Z"); // 9 p.m. Jan 15 local
    expect(lastSlot("20:00", evening, tz).toISOString()).toBe("2026-01-16T04:00:00.000Z");
    const morning = new Date("2026-01-15T17:00:00Z"); // 9 a.m. Jan 15 local
    expect(lastSlot("20:00", morning, tz).toISOString()).toBe("2026-01-15T04:00:00.000Z");
  });

  it("is due once after a missed slot, not once per missed slot", () => {
    const lastRun = "2026-01-12T04:00:00.000Z";
    const threeDaysLater = new Date("2026-01-15T18:00:00Z");
    expect(dailyDue("20:00", lastRun, threeDaysLater, tz)).toBe(true);
    expect(dailyDue("20:00", threeDaysLater.toISOString(), threeDaysLater, tz)).toBe(false);
  });
});

describe("tick", () => {
  let db: Db;
  let runs: string[];
  beforeEach(() => {
    db = openDb(":memory:");
    runs = [];
  });

  const job = (name: string, hhmm: string, fail = false): Job =>
    daily(name, hhmm, () => {
      runs.push(name);
      if (fail) throw new Error(`${name} broke`);
    });

  it("registers a new job without running it", async () => {
    const now = new Date("2026-01-16T05:00:00Z");
    expect(await tick([job("nudge", "20:00")], { db, now, timezone: tz })).toEqual([]);
    expect(jobStatuses(db)[0]).toMatchObject({ name: "nudge", lastStatus: "registered" });
  });

  it("runs a job when its slot passes, then not again until the next slot", async () => {
    const jobs = [job("nudge", "20:00")];
    await tick(jobs, { db, now: new Date("2026-01-15T20:00:00Z"), timezone: tz }); // noon
    await tick(jobs, { db, now: new Date("2026-01-16T04:15:00Z"), timezone: tz }); // 8:15 p.m.
    await tick(jobs, { db, now: new Date("2026-01-16T04:30:00Z"), timezone: tz }); // 8:30 p.m.
    expect(runs).toEqual(["nudge"]);
  });

  it("catches up a run missed while the server was down", async () => {
    const jobs = [job("nudge", "20:00")];
    await tick(jobs, { db, now: new Date("2026-01-15T20:00:00Z"), timezone: tz });
    // Asleep for two days, wakes up mid-morning.
    await tick(jobs, { db, now: new Date("2026-01-17T17:00:00Z"), timezone: tz });
    expect(runs).toEqual(["nudge"]);
  });

  it("keeps running other jobs when one fails, and records the failure", async () => {
    const jobs = [job("broken", "20:00", true), job("fine", "20:00")];
    await tick(jobs, { db, now: new Date("2026-01-15T20:00:00Z"), timezone: tz });
    const ran = await tick(jobs, { db, now: new Date("2026-01-16T04:15:00Z"), timezone: tz });
    expect(runs).toEqual(["broken", "fine"]);
    expect(ran).toEqual(["fine"]);
    const broken = jobStatuses(db).find((s) => s.name === "broken");
    expect(broken).toMatchObject({ lastStatus: "error", lastError: "broken broke" });
  });

  it("doesn't retry a failed job every tick", async () => {
    const jobs = [job("broken", "20:00", true)];
    await tick(jobs, { db, now: new Date("2026-01-15T20:00:00Z"), timezone: tz });
    await tick(jobs, { db, now: new Date("2026-01-16T04:15:00Z"), timezone: tz });
    await tick(jobs, { db, now: new Date("2026-01-16T04:30:00Z"), timezone: tz });
    expect(runs).toEqual(["broken"]);
  });
});
