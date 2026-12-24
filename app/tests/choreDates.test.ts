// A chore that runs between exact dates, or for part of every year (issue
// 196). Invented chores only.

import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { codyTools } from "../server/agent/tools.ts";
import { daysOverdue, type Pointable, pointsInfo } from "../server/bounty.ts";
import type { Calendar } from "../server/calendar.ts";
import {
  closedNow,
  dueNow,
  freshness,
  isOpen,
  nextDueOn,
  projectDue,
  type Repeatable,
} from "../server/dates.ts";
import { MIGRATIONS, migrate } from "../server/db.ts";
import { nudgeJobs } from "../server/evening.ts";
import * as repo from "../server/repo.ts";
import { tick } from "../server/scheduler.ts";
import { ALWAYS, closedLabel, isMonthDay, whenLabel } from "../shared/choreDates.ts";
import { daysOverdue as diceDaysOverdue } from "../shared/choreDice.ts";
import { split } from "../shared/load.ts";
import type { AreaWithHealth, CalendarChores, Chore, HistoryEntry } from "../shared/types.ts";
import { viewChores } from "../src/lib/choreList.ts";
import { isLate } from "../src/lib/late.ts";
import { makeApp } from "./helpers.ts";
import { minimumId } from "./tagFixture.ts";

const tz = "America/Los_Angeles";
/** Midday in Los Angeles on a date. */
const on = (ymd: string) => new Date(`${ymd}T20:00:00Z`);

const SUMMER = { seasonFrom: "04-01", seasonTo: "10-31" };
const WINTER = { seasonFrom: "11-15", seasonTo: "03-01" };

/** A weekly chore added in January 2026, last done on `doneOn`. */
function weekly(doneOn: string | null, fields: Partial<Repeatable> = {}): Repeatable {
  return {
    cadence: "weekly",
    createdAt: on("2026-01-05").toISOString(),
    lastDoneAt: doneOn === null ? null : on(doneOn).toISOString(),
    ...fields,
  };
}

const pointable = (chore: Repeatable): Pointable => ({
  ...chore,
  lastPaid: null,
  energy: "low",
  estimateMinutes: null,
  estimateSource: null,
  tags: [],
  effectiveAssigneeId: 1,
});

/** The days a chore shows on the calendar, seen from `today`. */
function shown(chore: Repeatable, today: string, from: string, days: number): string[] {
  return projectDue([chore], from, days, on(today), tz)
    .filter((d) => d.due.length > 0)
    .map((d) => d.date);
}

describe("the days a chore runs", () => {
  it("counts both end days as inside", () => {
    const exact = { startsOn: "2027-03-10", endsOn: "2027-03-20" };
    expect(["2027-03-09", "2027-03-10", "2027-03-20", "2027-03-21"].map((d) => isOpen(exact, d))) //
      .toEqual([false, true, true, false]);
    expect(["2027-03-31", "2027-04-01", "2027-10-31", "2027-11-01"].map((d) => isOpen(SUMMER, d))) //
      .toEqual([false, true, true, false]);
  });

  it("crosses the new year", () => {
    const days = ["2026-11-14", "2026-11-15", "2026-12-31", "2027-01-01", "2027-03-01"];
    expect(days.map((d) => isOpen(WINTER, d))).toEqual([false, true, true, true, true]);
    expect(isOpen(WINTER, "2027-03-02")).toBe(false);
  });

  it("always runs with no dates", () => {
    expect(isOpen({}, "2027-01-01")).toBe(true);
    expect(isOpen(ALWAYS, "2027-01-01")).toBe(true);
    expect(nextDueOn(weekly("2026-12-01"), tz, on("2026-12-20"))).toBe("2026-12-08");
  });

  it("says when it opens next, or that it has ended", () => {
    expect(closedNow(SUMMER, on("2026-12-20"), tz)).toEqual({ opensOn: "2027-04-01" });
    expect(closedNow(SUMMER, on("2027-02-01"), tz)).toEqual({ opensOn: "2027-04-01" });
    expect(closedNow(SUMMER, on("2027-06-01"), tz)).toBeNull();
    expect(closedNow({ startsOn: "2027-06-01" }, on("2027-02-01"), tz)).toEqual({
      opensOn: "2027-06-01",
    });
    expect(closedNow({ endsOn: "2027-01-31" }, on("2027-02-01"), tz)).toEqual({ opensOn: null });
  });

  it("uses the family's day, not UTC's", () => {
    // 11 p.m. on March 31 in Los Angeles is already April 1 in UTC.
    expect(closedNow(SUMMER, new Date("2027-04-01T06:00:00Z"), tz)).not.toBeNull();
    expect(closedNow(SUMMER, new Date("2027-04-01T07:30:00Z"), tz)).toBeNull();
  });

  it("handles February 29", () => {
    const leapStart = { seasonFrom: "02-29", seasonTo: "05-01" };
    expect(closedNow(leapStart, on("2027-02-28"), tz)).toEqual({ opensOn: "2027-03-01" });
    expect(closedNow(leapStart, on("2028-02-28"), tz)).toEqual({ opensOn: "2028-02-29" });
    const leapDay = { seasonFrom: "02-29", seasonTo: "02-29" };
    expect(closedNow(leapDay, on("2027-06-01"), tz)).toEqual({ opensOn: "2028-02-29" });
    expect(isMonthDay("02-29")).toBe(true);
    expect(isMonthDay("02-30")).toBe(false);
  });
});

describe("when a chore with a season falls due", () => {
  it("last done in October, is due on April 1 and not late", () => {
    const mow = weekly("2026-10-27", SUMMER);
    expect(nextDueOn(mow, tz, on("2026-10-30"))).toBe("2027-04-01");
    expect(dueNow(mow, on("2026-11-03"), tz)).toBe(false);
    expect(dueNow(mow, on("2027-03-31"), tz)).toBe(false);
    expect(dueNow(mow, on("2027-04-01"), tz)).toBe(true);
    expect(daysOverdue(pointable(mow), on("2027-04-01"), tz)).toBe(0);
    expect(daysOverdue(pointable(mow), on("2027-04-03"), tz)).toBe(2);
  });

  it("drops a round nobody did before it closed", () => {
    // Fell due October 20, and October ended with it still waiting.
    const mow = weekly("2026-10-13", SUMMER);
    expect(daysOverdue(pointable(mow), on("2026-10-31"), tz)).toBe(11);
    expect(dueNow(mow, on("2026-11-01"), tz)).toBe(false);
    expect(daysOverdue(pointable(mow), on("2026-11-01"), tz)).toBe(0);
    expect(nextDueOn(mow, tz, on("2027-04-01"))).toBe("2027-04-01");
    expect(daysOverdue(pointable(mow), on("2027-04-01"), tz)).toBe(0);
  });

  it("earns no rescue points for the days it was closed", () => {
    const mow = pointable(weekly("2026-10-13", SUMMER));
    const rescue = (day: string) =>
      pointsInfo(mow, 2, on(day), tz).lines.find((l) => l.kind === "rescue")?.amount;
    expect(rescue("2027-01-15")).toBeUndefined();
    expect(rescue("2027-04-01")).toBeUndefined();
    expect(rescue("2027-04-02")).toBe(1);
  });

  it("stays late across the new year when the season does", () => {
    const salt = weekly("2026-12-20", WINTER);
    expect(nextDueOn(salt, tz, on("2027-01-05"))).toBe("2026-12-27");
    expect(daysOverdue(pointable(salt), on("2027-01-05"), tz)).toBe(9);
    expect(nextDueOn(weekly("2026-02-27", WINTER), tz, on("2026-07-01"))).toBe("2026-11-15");
  });

  it("stays late in a season that covers the whole year", () => {
    const all = weekly("2026-12-20", { seasonFrom: "01-01", seasonTo: "12-31" });
    expect(nextDueOn(all, tz, on("2027-01-05"))).toBe("2026-12-27");
  });

  it("waits for the first set weekday after it opens", () => {
    // April 1, 2027 is a Thursday. The first Tuesday is April 6.
    const mow = weekly("2026-10-27", { ...SUMMER, weekday: 2 });
    expect(nextDueOn(mow, tz, on("2027-02-01"))).toBe("2027-04-06");
    expect(dueNow(mow, on("2027-04-05"), tz)).toBe(false);
    expect(dueNow(mow, on("2027-04-06"), tz)).toBe(true);
    expect(daysOverdue(pointable(mow), on("2027-04-06"), tz)).toBe(0);
  });

  it("skips a year when a short season misses the set weekday", () => {
    // April 1 to 3 holds no Monday in 2026 or 2027. April 3, 2028 is a Monday.
    const short = weekly(null, { seasonFrom: "04-01", seasonTo: "04-03", weekday: 1 });
    expect(nextDueOn(short, tz, on("2026-12-01"))).toBe("2028-04-03");
  });

  it("waits for its season when it was added outside it", () => {
    const mow = weekly(null, SUMMER);
    expect(nextDueOn(mow, tz, on("2026-02-01"))).toBe("2026-04-01");
    expect(dueNow(mow, on("2026-02-01"), tz)).toBe(false);
  });
});

describe("when a chore with exact dates falls due", () => {
  it("is due from its first day", () => {
    const chore = weekly(null, { startsOn: "2026-06-10" });
    expect(dueNow(chore, on("2026-06-09"), tz)).toBe(false);
    expect(nextDueOn(chore, tz, on("2026-06-01"))).toBe("2026-06-10");
    expect(dueNow(chore, on("2026-06-10"), tz)).toBe(true);
    expect(daysOverdue(pointable(chore), on("2026-06-10"), tz)).toBe(0);
  });

  it("is due on its last day, and never after it", () => {
    const chore = weekly("2026-06-13", { endsOn: "2026-06-20" });
    expect(dueNow(chore, on("2026-06-20"), tz)).toBe(true);
    expect(dueNow(chore, on("2026-06-21"), tz)).toBe(false);
    expect(nextDueOn(chore, tz, on("2026-06-21"))).toBeNull();
    expect(daysOverdue(pointable(chore), on("2026-07-21"), tz)).toBe(0);
  });

  it("falls due no more when its next round is past the end", () => {
    const chore = weekly("2026-06-18", { endsOn: "2026-06-20" });
    expect(nextDueOn(chore, tz, on("2026-06-19"))).toBeNull();
    expect(freshness(chore, on("2026-06-19"), tz)).toBe(1);
    expect(freshness(chore, on("2026-06-21"), tz)).toBeNull();
  });

  it("works for a one-time chore too, for tasks with a first day", () => {
    const task = weekly(null, { cadence: "once", startsOn: "2026-06-10" });
    expect(dueNow(task, on("2026-06-09"), tz)).toBe(false);
    expect(nextDueOn(task, tz, on("2026-06-12"))).toBe("2026-06-10");
  });
});

describe("the calendar", () => {
  it("skips the days outside a season", () => {
    const mow = weekly("2026-10-13", SUMMER);
    expect(shown(mow, "2026-10-14", "2026-10-01", 220)).toEqual([
      "2026-10-20",
      "2026-10-27",
      "2027-04-01",
      "2027-04-08",
      "2027-04-15",
      "2027-04-22",
      "2027-04-29",
      "2027-05-06",
    ]);
  });

  it("picks the set weekday back up when the season opens", () => {
    const mow = weekly("2026-10-20", { ...SUMMER, weekday: 2 });
    expect(shown(mow, "2026-10-21", "2026-10-21", 180)).toEqual([
      "2026-10-27",
      "2027-04-06",
      "2027-04-13",
    ]);
  });

  it("stops at the last day", () => {
    const chore = weekly(null, { startsOn: "2026-06-10", endsOn: "2026-06-24" });
    expect(shown(chore, "2026-06-01", "2026-06-01", 60)).toEqual([
      "2026-06-10",
      "2026-06-17",
      "2026-06-24",
    ]);
  });

  it("keeps a late weekday chore on its own day after today", () => {
    // A Tuesday chore nobody did, seen on Thursday the 10th.
    const chore = weekly("2026-12-01", { weekday: 2 });
    expect(shown(chore, "2026-12-10", "2026-12-07", 21)).toEqual([
      "2026-12-10",
      "2026-12-15",
      "2026-12-22",
    ]);
  });
});

describe("the words for a window", () => {
  it("names each choice", () => {
    expect(whenLabel(ALWAYS)).toBe("Always");
    expect(whenLabel({ ...ALWAYS, ...SUMMER })).toBe("April 1 to October 31");
    expect(whenLabel({ ...ALWAYS, startsOn: "2027-06-01" })).toBe("From June 1, 2027");
    expect(whenLabel({ ...ALWAYS, endsOn: "2027-06-01" })).toBe("Until June 1, 2027");
  });

  it("says when a closed chore starts, or that it ended", () => {
    const season = { ...ALWAYS, ...SUMMER, closed: { opensOn: "2027-04-01" } };
    expect(closedLabel(season, "2026-12-12")).toBe("Starts April 1");
    const exact = { ...ALWAYS, startsOn: "2027-04-01", closed: { opensOn: "2027-04-01" } };
    expect(closedLabel(exact, "2026-12-12")).toBe("Starts April 1, 2027");
    expect(closedLabel(exact, "2027-03-12")).toBe("Starts April 1");
    expect(closedLabel({ ...exact, closed: { opensOn: null } }, "2027-03-12")).toBe("Ended");
    expect(closedLabel({ ...exact, closed: null }, "2027-04-12")).toBeNull();
  });
});

describe("chores with dates through the app", () => {
  let t: ReturnType<typeof makeApp>;
  const system: repo.Actor = { userId: null, via: "system" };

  beforeEach(() => {
    t = makeApp();
  });

  const add = (fields: Partial<repo.ChoreInput> = {}) =>
    repo.createChore(t.db, { userId: t.alex.id, via: "app" }, tz, {
      title: "Mow the lawn",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "weekly",
      ...fields,
    });
  const post = (body: Record<string, unknown>) =>
    t.request(t.alex, "/api/chores", "POST", {
      title: "Mow the lawn",
      areaId: null,
      assigneeId: null,
      cadence: "weekly",
      ...body,
    });
  const patch = (id: number, body: Record<string, unknown>) =>
    t.request(t.alex, `/api/chores/${id}`, "PATCH", body);
  /** Put the chore's whole past in October 2026. */
  const doneInOctober = (id: number) => {
    t.db.prepare("UPDATE chores SET created_at = ?").run(on("2026-05-01").toISOString());
    t.db
      .prepare("INSERT INTO completions (chore_id, user_id, done_at) VALUES (?, ?, ?)")
      .run(id, t.alex.id, on("2026-10-27").toISOString());
  };

  it("saves each choice", async () => {
    expect(await t.json<Chore>(post({}))).toMatchObject(ALWAYS);
    expect(await t.json<Chore>(post(SUMMER))).toMatchObject({ ...ALWAYS, ...SUMMER });
    const dates = { startsOn: "2027-06-01", endsOn: "2027-06-30" };
    expect(await t.json<Chore>(post(dates))).toMatchObject({ ...ALWAYS, ...dates });
  });

  it("refuses dates that don't fit together", async () => {
    for (const bad of [
      { ...SUMMER, startsOn: "2027-06-01" },
      { ...SUMMER, endsOn: "2027-06-01" },
      { seasonFrom: "04-01" },
      { startsOn: "2027-02-30" },
      { seasonFrom: "02-30", seasonTo: "04-01" },
      { startsOn: "2027-06-02", endsOn: "2027-06-01" },
    ]) {
      expect((await post(bad)).status, JSON.stringify(bad)).toBe(400);
    }
    // A change to one kind can't slip in beside the other.
    const chore = await t.json<Chore>(post(SUMMER));
    expect((await patch(chore.id, { startsOn: "2027-06-01" })).status).toBe(400);
    expect(() => add({ ...SUMMER, startsOn: "2027-06-01" })).toThrow(repo.ChoreInputError);
  });

  it("drops the dates when a chore stops repeating", async () => {
    const chore = await t.json<Chore>(post(SUMMER));
    expect(await t.json<Chore>(patch(chore.id, { cadence: "once" }))).toMatchObject(ALWAYS);
  });

  it("records the change, and undo puts back the old dates", async () => {
    const chore = await t.json<Chore>(post(SUMMER));
    const dates = { ...ALWAYS, startsOn: "2027-06-01", endsOn: "2027-06-30" };
    await patch(chore.id, dates);
    const [entry] = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    expect(entry?.summary).toBe('"Mow the lawn" now runs June 1, 2027 to June 30, 2027');

    await t.request(t.alex, `/api/history/${entry?.id}/undo`, "POST");
    expect(repo.getChore(t.db, chore.id, tz, null)).toMatchObject({ ...ALWAYS, ...SUMMER });

    await patch(chore.id, { ...ALWAYS });
    const [cleared] = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    expect(cleared?.summary).toBe('"Mow the lawn" now has no start or end date');
    await t.request(t.alex, `/api/history/${cleared?.id}/undo`, "POST");
    expect(repo.getChore(t.db, chore.id, tz, null)).toMatchObject({ ...ALWAYS, ...SUMMER });
  });

  it("is never due, late or in its area's health in January, and is due on April 1", () => {
    const yard = repo.createArea(t.db, system, { name: "Yard", ownerId: t.alex.id });
    const { id } = add({ ...SUMMER, areaId: yard.id, tagIds: [minimumId(t.db)] });
    doneInOctober(id);
    const at = (ymd: string) => repo.getChore(t.db, id, tz, t.sam.id, on(ymd));
    const health = (ymd: string): AreaWithHealth | undefined =>
      repo.listAreasWithHealth(t.db, tz, on(ymd))[0];

    const january = at("2027-01-15");
    expect(january).toMatchObject({
      due: false,
      freshness: null,
      closed: { opensOn: "2027-04-01" },
    });
    expect(isLate(january, "2027-01-15")).toBe(false);
    expect(health("2027-01-15")?.health).toBeNull();
    const { minimum, dueForMe } = repo.summary(t.db, t.alex, tz, on("2027-01-15"));
    expect(minimum).toEqual({ total: 0, done: 0 });
    expect(dueForMe).toEqual([]);

    const april = at("2027-04-01");
    expect(april).toMatchObject({ due: true, freshness: "due", closed: null });
    expect(april.points.dueOn).toBe("2027-04-01");
    expect(isLate(april, "2027-04-01")).toBe(false);
    // The dice don't count the winter either.
    expect(diceDaysOverdue(april, on("2027-04-01").getTime())).toBe(0);
    expect(health("2027-04-01")?.health).toBe(0.5);
  });

  it("stays out of the week's split, and out of Done for now, while it is closed", () => {
    const { id } = add(SUMMER);
    doneInOctober(id);
    const on15 = repo.listChores(t.db, tz, null, on("2027-01-15"));
    expect(split(on15, [], [t.alex.id]).totalMinutes).toBe(0);
    const view = {
      kind: "all",
      who: "everyone",
      area: "all",
      tag: "all",
      plan: "usual",
      made: "all",
      sort: "due",
    } as const;
    const list = (show: "all" | "due" | "done") =>
      viewChores(on15, { ...view, show }, t.alex.id, () => undefined).length;
    expect([list("all"), list("due"), list("done")]).toEqual([1, 0, 0]);
    const inMay = repo.listChores(t.db, tz, null, on("2027-05-15"));
    expect(split(inMay, [], [t.alex.id]).totalMinutes).toBe(10);
  });

  it("leaves a closed chore off the Calendar page", async () => {
    const { id } = add(SUMMER);
    doneInOctober(id);
    const days: CalendarChores = repo.choresByDay(
      t.db,
      tz,
      "2027-03-28",
      7,
      null,
      on("2027-03-28"),
    );
    expect(days.days.filter((d) => d.chores.length > 0).map((d) => d.date)).toEqual(["2027-04-01"]);
  });

  it("leaves a closed chore out of the evening nudge", async () => {
    await t.request(t.alex, "/api/push/subscriptions", "POST", {
      endpoint: "https://push.example.com/alex",
      keys: { p256dh: "k", auth: "a" },
    });
    const { id } = add(SUMMER);
    doneInOctober(id);
    const nudge = async (ymd: string, next: string) => {
      const jobs = nudgeJobs(t.db, t.notifier, tz);
      await tick(jobs, { db: t.db, now: on(ymd), timezone: tz });
      // The midday run can be a missed nudge. Count only this evening's.
      const before = t.notifier.sent.length;
      // 8:15 p.m. in Los Angeles in summer, 9:15 p.m. in winter.
      const evening = ymd < "2027-03-14" ? "05:15" : "03:15";
      await tick(jobs, { db: t.db, now: new Date(`${next}T${evening}:00Z`), timezone: tz });
      return t.notifier.sent.length - before;
    };
    expect(await nudge("2027-01-15", "2027-01-16")).toBe(0);
    expect(await nudge("2027-04-01", "2027-04-02")).toBe(1);
  });

  it("lets Cody add a season, and tells Cody when a chore isn't running", async () => {
    const tools = codyTools({
      db: t.db,
      timezone: tz,
      notifier: t.notifier,
      calendar: {} as Calendar,
      user: t.alex,
    });
    const call = async (name: string, args: Record<string, unknown>) => {
      const found = tools.find((x) => x.name === name);
      // biome-ignore lint/suspicious/noExplicitAny: each tool has its own argument type
      return (await (found as any).handler(args, undefined)) as {
        content: Array<{ text: string }>;
        isError?: boolean;
      };
    };
    await call("add_chore", {
      title: "Mow the lawn",
      cadence: "weekly",
      season_from: "04-01",
      season_to: "10-31",
    });
    expect(repo.listChores(t.db, tz, null)[0]).toMatchObject({ ...ALWAYS, ...SUMMER });

    await call("add_chore", { title: "Rake", cadence: "weekly", ends_on: "2020-01-01" });
    const listed = JSON.parse((await call("list_chores", {})).content[0]?.text ?? "[]");
    expect(listed[1]).toMatchObject({ runs: "Until January 1, 2020", notRunning: "Ended" });

    const refused = await call("add_chore", {
      title: "Sweep",
      cadence: "weekly",
      starts_on: "2027-06-01",
      season_from: "04-01",
      season_to: "10-31",
    });
    expect(refused.isError).toBe(true);
    expect(refused.content[0]?.text).toMatch(/not both/);
  });
});

describe("the migration", () => {
  it("keeps old chores running always", () => {
    const index = MIGRATIONS.findIndex((m) => typeof m === "string" && m.includes("season_from"));
    const db = new DatabaseSync(":memory:");
    migrate(db, index);
    db.exec(
      "INSERT INTO chores (title, cadence, created_at) VALUES ('Sweep', 'weekly', '2026-01-01T00:00:00Z')",
    );
    migrate(db);
    expect(repo.listChores(db, tz, null)[0]).toMatchObject({ ...ALWAYS, closed: null });
  });
});
