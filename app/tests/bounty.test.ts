// Points that reward effort, not waiting (issue 135). Invented chores and
// people only.

import { beforeEach, describe, expect, it } from "vitest";
import {
  completionPoints,
  daysOverdue,
  fellDueOn,
  type Pointable,
  pointsInfo,
  pointsLines,
} from "../server/bounty.ts";
import { addDays, isDue, localDate } from "../server/dates.ts";
import * as repo from "../server/repo.ts";
import { POINTS_CAP } from "../shared/points.ts";
import type {
  Chore,
  ChoreDone,
  HistoryEntry,
  Points,
  PointsLine,
  Summary,
} from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
// Noon on Thursday, March 5, 2026, in Los Angeles.
const now = new Date("2026-03-05T20:00:00Z");
const added = "2026-02-01T18:00:00Z";
const OWNER = 1;
const HELPER = 2;

/**
 * A low-effort chore that belongs to OWNER, with no estimate. Its last
 * completion, if any, paid points, unless `paidAt` says otherwise.
 */
const chore = (
  cadence: Pointable["cadence"],
  lastDoneAt: string | null,
  paidAt: string | null = lastDoneAt,
  more: Partial<Pointable> = {},
): Pointable => ({
  cadence,
  lastDoneAt,
  createdAt: added,
  lastPaid: paidAt === null ? null : { userId: OWNER, amount: 1, at: paidAt },
  energy: "low",
  estimateMinutes: null,
  estimateSource: null,
  minimum: false,
  effectiveAssigneeId: OWNER,
  ...more,
});

/** What the chore pays `viewer` at `at`. Nobody in particular by default. */
const worth = (c: Pointable, viewer: number | null = null, at = now) =>
  pointsInfo(c, viewer, at, tz).now;
const kinds = (lines: PointsLine[]) => lines.map((l) => l.kind);
const line = (lines: PointsLine[], kind: PointsLine["kind"]) => lines.find((l) => l.kind === kind);

// Done 6 p.m. Wednesday, so due again Thursday: on time today.
const dueToday = "2026-03-05T02:00:00Z";
// Done Sunday, so due Monday: 3 days overdue by Thursday.
const threeLate = "2026-03-01T20:00:00Z";

describe("the receipt lines", () => {
  it("pays effort to everyone: low 1, medium 2, high 3", () => {
    for (const [energy, amount] of [
      ["low", 1],
      ["medium", 2],
      ["high", 3],
    ] as const) {
      const c = chore("daily", dueToday, null, { energy });
      expect(line(pointsLines(c, null, now, tz), "effort")).toMatchObject({ amount });
      expect(worth(c)).toBe(amount);
    }
    expect(line(pointsLines(chore("daily", null), null, now, tz), "effort")?.label).toBe(
      "Low effort",
    );
  });

  it("pays 1 per 15 minutes of a learned estimate, up to 4", () => {
    const sized = (minutes: number) =>
      line(
        pointsLines(
          chore("daily", dueToday, null, {
            estimateMinutes: minutes,
            estimateSource: "learned",
          }),
          null,
          now,
          tz,
        ),
        "size",
      );
    expect(sized(14)).toBeUndefined();
    expect(sized(15)).toMatchObject({ amount: 1 });
    expect(sized(45)).toEqual({ kind: "size", label: "About 45 minutes", amount: 3 });
    expect(sized(60)).toMatchObject({ amount: 4 });
    expect(sized(240)).toMatchObject({ amount: 4 });
  });

  it("matches the issue's example: high effort, 45 minutes, on time is 7", () => {
    const garage = chore("weekly", null, null, {
      createdAt: "2026-03-05T18:00:00Z",
      energy: "high",
      estimateMinutes: 45,
      estimateSource: "learned",
    });
    const info = pointsInfo(garage, OWNER, now, tz);
    expect(info.lines).toEqual([
      { kind: "effort", label: "High effort", amount: 3 },
      { kind: "size", label: "About 45 minutes", amount: 3 },
      { kind: "on_time", label: "On time", amount: 1 },
    ]);
    expect(info.now).toBe(7);
  });

  it("gives the on-time point to the owner on or before the day it falls due", () => {
    expect(kinds(pointsLines(chore("daily", dueToday), OWNER, now, tz))).toContain("on_time");
    // Weekly, done Monday: due next Monday, so Thursday is early and still on time.
    const early = chore("weekly", "2026-03-02T20:00:00Z", null);
    expect(isDue("weekly", early.lastDoneAt, now, tz)).toBe(false);
    expect(kinds(pointsLines(early, OWNER, now, tz))).toContain("on_time");
    // A day late, the owner loses it.
    expect(kinds(pointsLines(chore("daily", threeLate), OWNER, now, tz))).not.toContain("on_time");
  });

  it("never gives the on-time point to someone else, or to nobody in particular", () => {
    expect(kinds(pointsLines(chore("daily", dueToday), HELPER, now, tz))).not.toContain("on_time");
    expect(kinds(pointsLines(chore("daily", dueToday), null, now, tz))).not.toContain("on_time");
  });

  it("pays a helper 1 per day past due, up to 5", () => {
    const rescue = (lastDoneAt: string) =>
      line(pointsLines(chore("daily", lastDoneAt), HELPER, now, tz), "rescue");
    expect(rescue(dueToday)).toBeUndefined();
    expect(rescue(threeLate)).toEqual({ kind: "rescue", label: "Waited 3 days", amount: 3 });
    expect(rescue("2026-03-03T20:00:00Z")).toMatchObject({ label: "Waited 1 day", amount: 1 });
    // Done February 24, due February 25: 8 days overdue, capped at 5.
    expect(rescue("2026-02-24T20:00:00Z")).toMatchObject({ label: "Waited 8 days", amount: 5 });
  });

  it("pays 1 for a minimum-evening chore", () => {
    const c = chore("daily", dueToday, null, { minimum: true });
    expect(line(pointsLines(c, null, now, tz), "minimum")).toMatchObject({ amount: 1 });
    expect(worth(c)).toBe(2);
  });

  it("adds together and welcome back only at completion", () => {
    const c = chore("daily", dueToday, null);
    expect(kinds(pointsInfo(c, OWNER, now, tz).lines)).toEqual(["effort", "on_time"]);
    const paid = completionPoints(c, OWNER, now, tz, { together: true, welcomeBack: true });
    expect(paid.lines).toEqual([
      { kind: "effort", label: "Low effort", amount: 1 },
      { kind: "on_time", label: "On time", amount: 1 },
      { kind: "together", label: "Done together", amount: 1 },
      { kind: "welcome_back", label: "Welcome back", amount: 2 },
    ]);
    expect(paid.total).toBe(5);
  });

  it("caps the total at 15", () => {
    // High 3, size 4, rescue 5 and minimum 1 make 13. Together and welcome back make 16.
    const big = chore("daily", "2026-02-20T20:00:00Z", null, {
      energy: "high",
      estimateMinutes: 90,
      estimateSource: "learned",
      minimum: true,
    });
    expect(worth(big, HELPER)).toBe(13);
    const paid = completionPoints(big, HELPER, now, tz, { together: true, welcomeBack: true });
    expect(paid.lines.reduce((sum, l) => sum + l.amount, 0)).toBe(16);
    expect(paid.total).toBe(POINTS_CAP);
    expect(pointsInfo(big, HELPER, now, tz).cap).toBe(15);
  });

  it("gives anyone the rescue on a chore that belongs to nobody", () => {
    const nobodys = chore("daily", threeLate, null, { effectiveAssigneeId: null });
    expect(line(pointsLines(nobodys, OWNER, now, tz), "rescue")).toMatchObject({ amount: 3 });
    expect(line(pointsLines(nobodys, HELPER, now, tz), "rescue")).toMatchObject({ amount: 3 });
    // Nobody owns it, so nobody gets the on-time point either.
    const fresh = chore("daily", dueToday, null, { effectiveAssigneeId: null });
    expect(kinds(pointsLines(fresh, OWNER, now, tz))).toEqual(["effort"]);
  });

  it("says what it pays tomorrow", () => {
    // A helper's rescue grows by one a day.
    const late = pointsInfo(chore("daily", threeLate, null), HELPER, now, tz);
    expect([late.now, late.tomorrow]).toEqual([4, 5]);
    // The owner on the due day loses the on-time point tomorrow.
    const today = pointsInfo(chore("daily", dueToday, null), OWNER, now, tz);
    expect([today.now, today.tomorrow]).toEqual([2, 1]);
  });

  it("pays nothing to nobody in particular at completion", () => {
    expect(completionPoints(chore("daily", dueToday, null), null, now, tz, {})).toEqual({
      lines: [],
      total: 0,
    });
  });
});

describe("guards against gaming", () => {
  it("never pays the owner more for waiting", () => {
    // The same chore, asked about on the day it falls due and on each day after.
    const c = chore("daily", "2026-03-04T02:00:00Z", null, { energy: "high" });
    const onTheDay = worth(c, OWNER, new Date("2026-03-04T20:00:00Z"));
    for (let late = 1; late <= 10; late++) {
      const at = new Date(Date.parse("2026-03-04T20:00:00Z") + late * 86_400_000);
      expect(kinds(pointsLines(c, OWNER, at, tz))).not.toContain("rescue");
      expect(worth(c, OWNER, at)).toBeLessThan(onTheDay);
      // Lateness never takes it below the base value.
      expect(worth(c, OWNER, at)).toBe(3);
    }
  });

  it("gains nothing from swapping chores on the day they fall due", () => {
    // Two chores due today, one each. OWNER does OWNER's, or HELPER's.
    const mine = chore("daily", dueToday, null, { energy: "medium" });
    const theirs = chore("daily", dueToday, null, {
      energy: "medium",
      effectiveAssigneeId: HELPER,
    });
    const ownWay = worth(mine, OWNER) + worth(theirs, HELPER);
    const swapped = worth(theirs, OWNER) + worth(mine, HELPER);
    expect(swapped).toBeLessThan(ownWay);
  });

  it("counts a typed estimate for at most 1", () => {
    const typed = (minutes: number) =>
      pointsLines(
        chore("daily", dueToday, null, { estimateMinutes: minutes, estimateSource: "typed" }),
        null,
        now,
        tz,
      );
    expect(line(typed(10), "size")).toBeUndefined();
    expect(line(typed(45), "size")).toEqual({
      kind: "size",
      label: "About 45 minutes, a guess",
      amount: 1,
    });
    expect(line(typed(480), "size")).toMatchObject({ amount: 1 });
  });

  it("pays a chore done twice in a window only once", () => {
    // Paid at 10 a.m. today. Asked again at noon.
    const c = chore("daily", "2026-03-05T18:00:00Z");
    expect(worth(c, OWNER)).toBe(0);
    expect(completionPoints(c, OWNER, now, tz, { welcomeBack: true })).toEqual({
      lines: [],
      total: 0,
    });
  });
});

describe("once per window", () => {
  it("pays a weekly chore done early in a new week", () => {
    // Done Sunday, March 1. Wednesday is day 3 of its cycle, not due until
    // Sunday, but a new week started Monday.
    const weekly = chore("weekly", "2026-03-01T20:00:00Z");
    expect(worth(weekly, null, new Date("2026-03-04T20:00:00Z"))).toBe(1);
  });

  it("pays nothing for a weekly chore done again in the same week, and says when it pays again", () => {
    // Paid Monday, March 2. Thursday is the same week.
    const info = pointsInfo(chore("weekly", "2026-03-02T20:00:00Z"), OWNER, now, tz);
    expect(info.now).toBe(0);
    expect(info.paid).toEqual({ userId: OWNER, amount: 1, at: "2026-03-02T20:00:00Z" });
    expect(info.paysAgainOn).toBe("2026-03-09");
  });

  it("pays nothing for a daily chore done again the same day", () => {
    const info = pointsInfo(chore("daily", "2026-03-05T17:00:00Z"), OWNER, now, tz);
    expect(info.now).toBe(0);
    expect(info.paysAgainOn).toBe("2026-03-06");
    // Paid 10 p.m. Wednesday, asked at 11 p.m.: the same local day, though
    // both instants are Thursday in UTC.
    const lateWednesday = new Date("2026-03-05T07:00:00Z");
    expect(worth(chore("daily", "2026-03-05T06:00:00Z"), null, lateWednesday)).toBe(0);
  });

  it("pays a one-time chore once ever", () => {
    const info = pointsInfo(chore("once", "2026-02-01T20:00:00Z"), OWNER, now, tz);
    expect(info.now).toBe(0);
    expect(info.tomorrow).toBe(0);
    expect(info.paysAgainOn).toBeNull();
  });

  it("forgets a payment from an earlier window", () => {
    const info = pointsInfo(chore("daily", threeLate), HELPER, now, tz);
    expect(info.paid).toBeNull();
    expect(info.paysAgainOn).toBeNull();
  });

  it("pays again when the paid completion was taken back", () => {
    // Done today, but undo removed its points: the window is free again.
    expect(worth(chore("daily", "2026-03-05T17:00:00Z", null))).toBe(1);
  });

  it("starts each week on Monday across a spring daylight saving change", () => {
    // Clocks went forward early Sunday, March 8, 2026.
    // Paid 12:30 a.m. Monday, March 2 (PST). 11 p.m. Sunday, March 8 (PDT) is
    // the same week. 1 a.m. Monday, March 9 is the next.
    const weekly = chore("weekly", "2026-03-02T08:30:00Z");
    expect(worth(weekly, null, new Date("2026-03-09T06:00:00Z"))).toBe(0);
    expect(worth(weekly, null, new Date("2026-03-09T08:00:00Z"))).toBe(1);
  });

  it("pays on Sunday and again on Monday across a fall daylight saving change", () => {
    // Clocks went back early Sunday, November 1, 2026.
    // Paid 12:30 a.m. Monday, October 26 (PDT): Sunday at 11:30 p.m. (PST)
    // is still that week, so it pays nothing.
    const paidMonday = chore("weekly", "2026-10-26T07:30:00Z");
    const sundayNight = new Date("2026-11-02T07:30:00Z");
    expect(worth(paidMonday, null, sundayNight)).toBe(0);

    // Paid last week instead: Sunday pays, and so does Monday after it.
    const paidLastWeek = chore("weekly", "2026-10-24T20:00:00Z");
    expect(worth(paidLastWeek, null, sundayNight)).toBe(1);
    const paidSunday = chore("weekly", sundayNight.toISOString());
    expect(worth(paidSunday, null, new Date("2026-11-02T08:30:00Z"))).toBe(1);
  });

  it("counts days in the family's timezone", () => {
    // Added 11 p.m. Wednesday in Los Angeles, already Thursday in UTC.
    const created = chore("once", null, null, { createdAt: "2026-03-05T07:00:00Z" });
    expect(fellDueOn(created, tz)).toBe("2026-03-04");
    // 1 a.m. Thursday morning: one day overdue, though only 2 hours passed.
    expect(daysOverdue(created, new Date("2026-03-05T09:00:00Z"), tz)).toBe(1);
    expect(worth(created, HELPER, new Date("2026-03-05T09:00:00Z"))).toBe(2);
  });

  it("agrees with isDue on when a chore falls due", () => {
    const today = localDate(now, tz);
    for (const cadence of ["daily", "weekly", "once"] as const) {
      for (let day = -1; day < 12; day++) {
        const c =
          day < 0
            ? chore(cadence, null)
            : chore(cadence, new Date(now.getTime() - day * 86_400_000).toISOString());
        const dueOn = fellDueOn(c, tz);
        const due = isDue(c.cadence, c.lastDoneAt, now, tz);
        expect(dueOn !== null && dueOn <= today).toBe(due);
        expect(pointsInfo(c, null, now, tz).dueOn).toBe(dueOn);
        if (daysOverdue(c, now, tz) > 0) expect(due).toBe(true);
      }
    }
  });
});

describe("points for chores", () => {
  let t: ReturnType<typeof makeApp>;
  beforeEach(() => {
    t = makeApp();
  });

  /** A medium-effort chore with no estimate, overdue `daysAgo` days. */
  async function addChore(
    title: string,
    assigneeId: number | null,
    daysAgo = 0,
    cadence: Chore["cadence"] = "daily",
  ) {
    const c = await t.json<Chore>(
      t.request(t.alex, "/api/chores", "POST", { title, areaId: null, assigneeId, cadence }),
    );
    // A chore never done has been due since it was added. Move that back to
    // noon in Los Angeles, `daysAgo` local days before today.
    const createdAt = `${addDays(localDate(new Date(), tz), -daysAgo)}T20:00:00Z`;
    t.db.prepare("UPDATE chores SET created_at = ? WHERE id = ?").run(createdAt, c.id);
    return c;
  }

  const done = (user: typeof t.alex, id: number) =>
    t.json<ChoreDone>(t.request(user, `/api/chores/${id}/done`, "POST"));
  const listed = async (user: typeof t.alex, id: number) =>
    (await t.json<Chore[]>(t.request(user, "/api/chores"))).find((x) => x.id === id) as Chore;
  const points = (user: typeof t.alex) => t.json<Points>(t.request(user, "/api/points"));
  const balance = async (userId: number) =>
    (await points(t.alex)).balances.find((b) => b.userId === userId)?.points ?? 0;
  const history = () => t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));

  it("shows the points on the chore and pays them out", async () => {
    const c = await addChore("Dishes", t.alex.id);
    expect((await listed(t.alex, c.id)).points).toMatchObject({ now: 3, cap: 15, paid: null });

    const after = await done(t.alex, c.id);
    expect(after.pointsEarned).toBe(3);
    expect(after.pointsLines.map((l) => l.kind)).toEqual(["effort", "on_time"]);
    expect(after.points.now).toBe(0);
    expect(after.points.paid).toMatchObject({ userId: t.alex.id, amount: 3 });
    expect(await balance(t.alex.id)).toBe(3);

    const [entry] = await history();
    expect(entry?.summary).toBe('Alex did "Dishes" for 3 points');
    const saved = t.db.prepare("SELECT after FROM history WHERE id = ?").get(entry?.id ?? 0) as {
      after: string;
    };
    expect(JSON.parse(saved.after)).toMatchObject({ points: 3, lines: after.pointsLines });
    const mine = await points(t.alex);
    expect(mine.recent).toMatchObject([{ amount: 3, reason: "bounty", choreTitle: "Dishes" }]);
  });

  it("shows each person what it would pay them", async () => {
    const c = await addChore("Gutters", t.alex.id, 4);
    // Alex owns it and is late: effort only.
    expect((await listed(t.alex, c.id)).points).toMatchObject({ now: 2, tomorrow: 2 });
    // Sam would rescue it: effort and 4 days waited, growing tomorrow.
    const forSam = (await listed(t.sam, c.id)).points;
    expect(forSam).toMatchObject({ now: 6, tomorrow: 7 });
    expect(forSam.lines.find((l) => l.kind === "rescue")?.label).toBe("Waited 4 days");
  });

  it("pays the owner of an overdue chore no rescue, and a helper the rescue", async () => {
    const own = await addChore("Litter box", t.alex.id, 2);
    expect((await done(t.alex, own.id)).pointsLines.map((l) => l.kind)).toEqual(["effort"]);
    const theirs = await addChore("Bins", t.alex.id, 2);
    const rescued = await done(t.sam, theirs.id);
    expect(rescued.pointsLines.map((l) => l.kind)).toEqual(["effort", "rescue"]);
    expect(await balance(t.sam.id)).toBe(4);
    expect(await balance(t.alex.id)).toBe(2);
  });

  it("pays nothing for doing it again, and says nothing about points", async () => {
    const c = await addChore("Dishes", t.alex.id);
    await done(t.alex, c.id);
    const again = await done(t.alex, c.id);
    expect(again.pointsEarned).toBe(0);
    expect(again.pointsLines).toEqual([]);
    expect(await balance(t.alex.id)).toBe(3);
    expect((await history())[0]?.summary).toBe('Alex did "Dishes"');
  });

  it("pays a weekly chore once per week", async () => {
    const c = await addChore("Mop", t.alex.id, 0, "weekly");
    await done(t.alex, c.id);
    const again = await done(t.sam, c.id);
    expect(again.pointsEarned).toBe(0);
    expect(again.points.paid).toMatchObject({ userId: t.alex.id, amount: 3 });
    expect(await balance(t.alex.id)).toBe(3);
    expect(await balance(t.sam.id)).toBe(0);
  });

  it("pays anyone the rescue on a chore that belongs to nobody", async () => {
    const c = await addChore("Hall closet", null, 3);
    expect((await listed(t.alex, c.id)).points.now).toBe(5);
    expect((await done(t.alex, c.id)).pointsEarned).toBe(5);
  });

  it("adds a welcome back on the first chore after quiet days", async () => {
    const old = await addChore("Plants", t.alex.id, 10, "once");
    t.db
      .prepare("INSERT INTO completions (chore_id, user_id, done_at) VALUES (?, ?, ?)")
      .run(old.id, t.alex.id, new Date(Date.now() - 5 * 86_400_000).toISOString());
    const c = await addChore("Dishes", t.alex.id);
    const after = await done(t.alex, c.id);
    expect(after.welcomeBack).toBe(true);
    expect(after.pointsLines.at(-1)).toEqual({
      kind: "welcome_back",
      label: "Welcome back",
      amount: 2,
    });
    expect(after.pointsEarned).toBe(5);
  });

  it("adds together for each person who finishes in a joined session", async () => {
    const dishes = await addChore("Dishes", t.alex.id);
    const counters = await addChore("Counters", t.sam.id);
    const alexs = repo.startSession(t.db, { userId: t.alex.id, via: "app" }, tz, dishes.id);
    repo.startSession(t.db, { userId: t.sam.id, via: "app" }, tz, counters.id, {
      joinSessionId: alexs.id,
    });
    expect((await done(t.sam, counters.id)).pointsLines.map((l) => l.kind)).toContain("together");
    expect((await done(t.alex, dishes.id)).pointsLines.map((l) => l.kind)).toContain("together");
  });

  it("adds nothing for together when the session had nobody else", async () => {
    const dishes = await addChore("Dishes", t.alex.id);
    repo.startSession(t.db, { userId: t.alex.id, via: "app" }, tz, dishes.id);
    expect((await done(t.alex, dishes.id)).pointsLines.map((l) => l.kind)).not.toContain(
      "together",
    );
  });

  it("records an energy change, so the family can see and undo it", async () => {
    const c = await addChore("Dishes", t.alex.id);
    await t.request(t.alex, `/api/chores/${c.id}`, "PATCH", { energy: "high" });
    expect((await listed(t.alex, c.id)).points.now).toBe(4);
    const [entry] = await history();
    expect(entry?.summary).toBe('"Dishes" is now high energy');
    await t.request(t.sam, `/api/history/${entry?.id}/undo`, "POST");
    expect((await listed(t.alex, c.id)).points.now).toBe(3);
  });

  it("takes the points back when the completion is undone", async () => {
    const c = await addChore("Gutters", t.alex.id, 4);
    await done(t.sam, c.id);
    expect(await balance(t.sam.id)).toBe(6);

    const latest = (await history())[0] as HistoryEntry;
    expect((await t.request(t.alex, `/api/history/${latest.id}/undo`, "POST")).status).toBe(200);
    expect(await balance(t.sam.id)).toBe(0);
    expect((await points(t.sam)).recent).toEqual([]);
    // The chore is overdue again, with its points back.
    expect((await listed(t.sam, c.id)).points.now).toBe(6);
  });

  it("pays again after an undo and a redo in the same window", async () => {
    const c = await addChore("Dishes", t.alex.id);
    await done(t.alex, c.id);
    const latest = (await history())[0] as HistoryEntry;
    await t.request(t.alex, `/api/history/${latest.id}/undo`, "POST");
    expect(await balance(t.alex.id)).toBe(0);
    await done(t.alex, c.id);
    expect(await balance(t.alex.id)).toBe(3);
  });

  it("shows every balance on the summary", async () => {
    await done(t.alex, (await addChore("Dishes", t.alex.id, 1)).id);
    await done(t.sam, (await addChore("Trash", t.sam.id)).id);
    const summary = await t.json<Summary>(t.request(t.alex, "/api/summary"));
    expect(summary.points).toEqual([
      { userId: t.alex.id, points: 2 },
      { userId: t.sam.id, points: 3 },
    ]);
  });
});
