// Chores that repeat every N days, and flexible chores (issue 95).
// Invented chores and people only.

import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { fellDueOn, type Pointable, pointsInfo } from "../server/bounty.ts";
import { freshnessOf, isDue, type Projectable, projectDue } from "../server/dates.ts";
import { MIGRATIONS, migrate } from "../server/db.ts";
import { dueSince } from "../shared/pickChore.ts";
import type { CalendarChores, Chore, HistoryEntry } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
const added = "2026-02-01T18:00:00Z";

describe("the chores rebuild migration", () => {
  const index = MIGRATIONS.findIndex(
    (m) => typeof m !== "string" && m.rebuild.includes("every_days"),
  );

  type Row = Record<string, unknown>;
  const all = (db: DatabaseSync, table: string) =>
    db.prepare(`SELECT * FROM ${table} ORDER BY id`).all() as Row[];
  const columns = (db: DatabaseSync, table: string) =>
    (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((c) => c.name);

  /** A database one step before the rebuild, holding invented rows. */
  function beforeRebuild(): DatabaseSync {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, index);
    db.exec(`
      INSERT INTO users (id, name, created_at) VALUES (1, 'Alex', 'x'), (2, 'Sam', 'x');
      INSERT INTO areas (id, name, owner_id, created_at) VALUES (1, 'Kitchen', 1, 'x');
      INSERT INTO chores (id, title, area_id, assignee_id, cadence, archived, created_at, minimum, energy, first_step)
        VALUES (1, 'Dishes', 1, NULL, 'daily', 0, '2026-01-01', 1, 'low', 'Open the dishwasher'),
               (2, 'Mop', 1, 2, 'weekly', 0, '2026-01-02', 0, 'high', NULL),
               (3, 'Old chore', NULL, NULL, 'once', 1, '2026-01-03', 0, 'medium', NULL);
      INSERT INTO completions (id, chore_id, user_id, done_at)
        VALUES (1, 1, 1, '2026-02-01'), (2, 1, 2, '2026-02-02'), (3, 2, 2, '2026-02-03');
      INSERT INTO chore_sessions (id, chore_id, user_id, joined_session_id, started_at, ended_at, outcome)
        VALUES (1, 1, 1, NULL, '2026-02-01', '2026-02-01', 'done'),
               (2, 1, 2, 1, '2026-02-01', NULL, NULL);
      INSERT INTO points (id, user_id, amount, reason, completion_id, created_at)
        VALUES (1, 1, 3, 'bounty', 1, '2026-02-01');
      INSERT INTO push_later (id, user_id, chore_id, message, send_at, created_at)
        VALUES (1, 1, 2, '{}', '2026-02-04', '2026-02-03');
    `);
    return db;
  }

  it("is the newest migration in this branch, so it finds one", () => {
    expect(index).toBeGreaterThan(0);
  });

  it("keeps every row and column, and adds every_days and flexible", () => {
    const db = beforeRebuild();
    const tables = ["chores", "completions", "chore_sessions", "points", "push_later"];
    const snapshot = Object.fromEntries(tables.map((t) => [t, all(db, t)]));
    const oldColumns = columns(db, "chores");

    migrate(db, index + 1);

    expect(columns(db, "chores")).toEqual([...oldColumns, "every_days", "flexible"]);
    expect(all(db, "chores")).toEqual(
      (snapshot.chores as Row[]).map((row) => ({ ...row, every_days: null, flexible: 0 })),
    );
    for (const table of tables.filter((t) => t !== "chores")) {
      expect(all(db, table)).toEqual(snapshot[table]);
    }
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: index + 1 });
  });

  it("turns foreign keys back on, still pointing at chores", () => {
    const db = beforeRebuild();
    migrate(db, index + 1);
    expect(db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });

    // Deleting a chore still cascades to the tables that point at it.
    db.exec("DELETE FROM chores WHERE id = 1");
    expect(all(db, "completions").map((r) => r.id)).toEqual([3]);
    expect(all(db, "chore_sessions")).toEqual([]);
    expect(all(db, "points")).toEqual([]);
    db.exec("DELETE FROM chores WHERE id = 2");
    expect(all(db, "push_later")).toEqual([]);
    // And a row can't point at a chore that isn't there.
    expect(() =>
      db.exec("INSERT INTO completions (chore_id, user_id, done_at) VALUES (99, 1, 'x')"),
    ).toThrow(/FOREIGN KEY/);
  });

  it("allows the new cadence and checks its fields", () => {
    const db = beforeRebuild();
    migrate(db);
    const insert = (cadence: string, everyDays: number | null, flexible = 0) =>
      db
        .prepare(
          "INSERT INTO chores (title, cadence, every_days, flexible, created_at) VALUES ('Plants', ?, ?, ?, 'x')",
        )
        .run(cadence, everyDays, flexible);
    expect(() => insert("every", 3, 1)).not.toThrow();
    expect(() => insert("every", null)).toThrow(/CHECK/);
    expect(() => insert("every", 1)).toThrow(/CHECK/);
    expect(() => insert("every", 31)).toThrow(/CHECK/);
    expect(() => insert("weekly", 3)).toThrow(/CHECK/);
    expect(() => insert("once", null, 1)).toThrow(/CHECK/);
    expect(() => insert("monthly", null)).toThrow(/CHECK/);
  });

  it("is not stopped by a stray row that was broken before it ran", () => {
    const db = beforeRebuild();
    db.exec("PRAGMA foreign_keys = OFF");
    db.exec("INSERT INTO completions (chore_id, user_id, done_at) VALUES (99, 1, 'x')");
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, index + 1);
    expect(columns(db, "chores")).toContain("every_days");
    expect(db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
  });
});

describe("every N days across daylight saving", () => {
  // Los Angeles springs forward on Sunday, March 8, 2026, and falls back on
  // Sunday, November 1, 2026.

  it("falls due on the Nth calendar day when the clocks spring forward", () => {
    // Done 11:30 p.m. Saturday, March 7. Due Tuesday, March 10.
    const done = "2026-03-08T07:30:00Z";
    // 11:30 p.m. Monday, March 9, PDT.
    expect(isDue("every", done, new Date("2026-03-10T06:30:00Z"), tz, 3)).toBe(false);
    // 12:30 a.m. Tuesday, March 10, PDT.
    expect(isDue("every", done, new Date("2026-03-10T07:30:00Z"), tz, 3)).toBe(true);
  });

  it("falls due on the Nth calendar day when the clocks fall back", () => {
    // Done 12:30 a.m. Saturday, October 31, PDT. Due Monday, November 2.
    const done = "2026-10-31T07:30:00Z";
    // 11:30 p.m. Sunday, November 1, PST.
    expect(isDue("every", done, new Date("2026-11-02T07:30:00Z"), tz, 2)).toBe(false);
    // 12:30 a.m. Monday, November 2, PST.
    expect(isDue("every", done, new Date("2026-11-02T08:30:00Z"), tz, 2)).toBe(true);
  });

  it("goes fresh, soon, due across the change", () => {
    // Every 4 days, done noon Saturday, March 7, PST. Soon starts at 3 days.
    const chore = {
      cadence: "every" as const,
      everyDays: 4,
      lastDoneAt: "2026-03-07T20:00:00Z",
      createdAt: added,
    };
    // Noon PDT on March 8 to 11.
    const at = (day: number) => new Date(`2026-03-${String(day).padStart(2, "0")}T19:00:00Z`);
    expect([8, 9, 10, 11].map((d) => freshnessOf(chore, at(d), tz))).toEqual([
      "fresh",
      "fresh",
      "soon",
      "due",
    ]);
  });

  it("projects every third day across the change", () => {
    const item: Projectable = {
      cadence: "every",
      everyDays: 3,
      lastDoneAt: "2026-03-07T20:00:00Z",
      createdAt: added,
    };
    const days = projectDue([item], "2026-03-07", 10, new Date("2026-03-07T21:00:00Z"), tz);
    expect(days.filter((d) => d.due.length > 0).map((d) => d.date)).toEqual([
      "2026-03-10",
      "2026-03-13",
      "2026-03-16",
    ]);
  });
});

describe("freshnessOf", () => {
  const now = new Date("2026-03-05T20:00:00Z");
  const doneDaysAgo = (cadence: "daily" | "weekly", days: number) => ({
    cadence,
    lastDoneAt: new Date(now.getTime() - days * 86_400_000).toISOString(),
    createdAt: added,
  });

  it("makes a weekly chore soon on its sixth day", () => {
    expect(freshnessOf(doneDaysAgo("weekly", 5), now, tz)).toBe("fresh");
    expect(freshnessOf(doneDaysAgo("weekly", 6), now, tz)).toBe("soon");
    expect(freshnessOf(doneDaysAgo("weekly", 7), now, tz)).toBe("due");
    expect(freshnessOf(doneDaysAgo("weekly", 30), now, tz)).toBe("due");
  });

  it("takes a daily chore from fresh to due with no soon", () => {
    expect(freshnessOf(doneDaysAgo("daily", 0), now, tz)).toBe("fresh");
    expect(freshnessOf(doneDaysAgo("daily", 1), now, tz)).toBe("due");
  });

  it("says due for a chore never done, and nothing for a one-time chore", () => {
    const never = { cadence: "every" as const, everyDays: 5, lastDoneAt: null, createdAt: added };
    expect(freshnessOf(never, now, tz)).toBe("due");
    expect(freshnessOf({ ...never, cadence: "once" }, now, tz)).toBeNull();
  });
});

describe("projectDue for flexible chores", () => {
  const now = new Date("2026-03-05T20:00:00Z");
  const late = (flexible: boolean): Projectable => ({
    cadence: "every",
    everyDays: 3,
    flexible,
    lastDoneAt: "2026-02-25T20:00:00Z",
    createdAt: added,
  });

  it("never marks a flexible chore overdue", () => {
    const [today] = projectDue([late(true), late(false)], "2026-03-05", 1, now, tz);
    expect(today?.due.map((d) => d.overdue)).toEqual([false, true]);
  });
});

describe("points for an every-N-days chore", () => {
  // Every 3 days, low effort, belongs to person 1. Done and paid noon Monday, March 2.
  const chore: Pointable = {
    cadence: "every",
    everyDays: 3,
    lastDoneAt: "2026-03-02T20:00:00Z",
    createdAt: added,
    lastPaid: { userId: 1, amount: 2, at: "2026-03-02T20:00:00Z" },
    energy: "low",
    estimateMinutes: null,
    estimateSource: null,
    minimum: false,
    effectiveAssigneeId: 1,
  };
  const on = (day: number) => new Date(`2026-03-${String(day).padStart(2, "0")}T20:00:00Z`);
  // Person 2 helps, so the rescue line shows the days overdue.
  const bounty = (c: Pointable, at: Date) => pointsInfo(c, 2, at, tz).now;

  it("falls due N days after it was done", () => {
    expect(fellDueOn(chore, tz, on(2))).toBe("2026-03-05");
  });

  it("pays once in the N days from its last payment", () => {
    expect(bounty(chore, on(2))).toBe(0);
    expect(bounty(chore, on(4))).toBe(0);
    expect(pointsInfo(chore, 2, on(4), tz).paysAgainOn).toBe("2026-03-05");
    // Day 3: the window is over, and the chore is due today.
    expect(bounty(chore, on(5))).toBe(1);
    expect(bounty(chore, on(7))).toBe(3);
  });

  it("measures the window from the payment, not the last completion", () => {
    // Done again on March 3 without pay. The window still ends March 5.
    const again = { ...chore, lastDoneAt: "2026-03-03T20:00:00Z" };
    expect(bounty(again, on(4))).toBe(0);
    expect(bounty(again, on(5))).toBe(1);
  });
});

describe("dueSince for an every-N-days chore", () => {
  it("adds N days to when it was done", () => {
    const at = "2026-03-02T20:00:00.000Z";
    expect(
      dueSince({ cadence: "every", everyDays: 4, lastDoneAt: at, createdAt: added }) -
        Date.parse(at),
    ).toBe(4 * 86_400_000);
  });
});

describe("every-N-days chores through the API", () => {
  let t: ReturnType<typeof makeApp>;
  beforeEach(() => {
    t = makeApp();
  });

  const create = (body: Record<string, unknown>) =>
    t.request(t.alex, "/api/chores", "POST", {
      title: "Water the plants",
      areaId: null,
      assigneeId: t.alex.id,
      ...body,
    });
  const patch = (id: number, body: Record<string, unknown>) =>
    t.request(t.alex, `/api/chores/${id}`, "PATCH", body);
  const history = () => t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));

  it("adds a chore that repeats every N days", async () => {
    const res = await create({ cadence: "every", everyDays: 3, flexible: true });
    expect(res.status).toBe(201);
    const chore = await t.json<Chore>(res);
    expect(chore).toMatchObject({
      cadence: "every",
      everyDays: 3,
      flexible: true,
      due: true,
      freshness: "due",
    });
  });

  it("refuses an every chore with no N, or N out of range", async () => {
    expect((await create({ cadence: "every" })).status).toBe(400);
    expect((await create({ cadence: "every", everyDays: null })).status).toBe(400);
    expect((await create({ cadence: "every", everyDays: 1 })).status).toBe(400);
    expect((await create({ cadence: "every", everyDays: 31 })).status).toBe(400);
    expect((await create({ cadence: "every", everyDays: 2.5 })).status).toBe(400);
  });

  it("drops N from other cadences, and flexible from a one-time chore", async () => {
    const weekly = await t.json<Chore>(create({ cadence: "weekly", everyDays: 3 }));
    expect(weekly.everyDays).toBeNull();
    const once = await t.json<Chore>(create({ cadence: "once", flexible: true }));
    expect(once.flexible).toBe(false);
  });

  it("changes how often, logs it, and undoes it", async () => {
    const chore = await t.json<Chore>(create({ cadence: "daily" }));
    expect((await patch(chore.id, { cadence: "every" })).status).toBe(400);

    const changed = await t.json<Chore>(
      patch(chore.id, { cadence: "every", everyDays: 4, flexible: true }),
    );
    expect(changed).toMatchObject({ cadence: "every", everyDays: 4, flexible: true });
    const [entry] = await history();
    expect(entry?.summary).toBe('"Water the plants" now repeats every 4 days or so');

    const once = await t.json<Chore>(patch(chore.id, { cadence: "once" }));
    expect(once).toMatchObject({ cadence: "once", everyDays: null, flexible: false });

    // Undo brings back the interval and the flag.
    const [newest] = await history();
    expect((await t.request(t.alex, `/api/history/${newest?.id}/undo`, "POST")).status).toBe(200);
    const [back] = await t.json<Chore[]>(t.request(t.alex, "/api/chores"));
    expect(back).toMatchObject({ cadence: "every", everyDays: 4, flexible: true });
  });

  it("shows a late flexible chore on the calendar without calling it overdue", async () => {
    const flexible = await t.json<Chore>(
      create({ title: "Plants", cadence: "every", everyDays: 3, flexible: true }),
    );
    const strict = await t.json<Chore>(create({ title: "Bins", cadence: "every", everyDays: 3 }));
    // Both done ten days ago, so both fell due a week ago.
    const longAgo = new Date(Date.now() - 10 * 86_400_000).toISOString();
    for (const id of [flexible.id, strict.id]) {
      t.db
        .prepare("INSERT INTO completions (chore_id, user_id, done_at) VALUES (?, ?, ?)")
        .run(id, t.alex.id, longAgo);
    }
    const cal = await t.json<CalendarChores>(t.request(t.alex, "/api/calendar/chores?days=7"));
    const today = cal.days[0]?.chores.map((c) => [c.chore.title, c.overdue]);
    expect(today).toEqual([
      ["Bins", true],
      ["Plants", false],
    ]);
    // Each shows again three days later.
    expect(cal.days[3]?.chores.map((c) => c.chore.title).sort()).toEqual(["Bins", "Plants"]);
  });
});
