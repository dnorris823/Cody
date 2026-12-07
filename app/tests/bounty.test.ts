import { beforeEach, describe, expect, it } from "vitest";
import { type Bountiable, bounty, daysOverdue, fellDueOn } from "../server/bounty.ts";
import { addDays, isDue, localDate } from "../server/dates.ts";
import type { Chore, HistoryEntry, Points, Summary } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
// Noon on Thursday, March 5, 2026, in Los Angeles.
const now = new Date("2026-03-05T20:00:00Z");
const added = "2026-02-01T18:00:00Z";

/** A chore whose last completion, if any, paid points. */
const chore = (
  cadence: Bountiable["cadence"],
  lastDoneAt: string | null,
  paidAt = lastDoneAt,
): Bountiable => ({ cadence, lastDoneAt, createdAt: added, paidAt });

describe("bounty math", () => {
  it("is 1 point on the day a chore falls due", () => {
    // Done 6 p.m. Wednesday, so due again Thursday.
    const daily = chore("daily", "2026-03-05T02:00:00Z");
    expect(fellDueOn(daily, tz)).toBe("2026-03-05");
    expect(daysOverdue(daily, now, tz)).toBe(0);
    expect(bounty(daily, now, tz)).toBe(1);
  });

  it("gains 1 point per day overdue", () => {
    // Daily, last done Sunday: due Monday, 3 days overdue by Thursday.
    expect(bounty(chore("daily", "2026-03-01T20:00:00Z"), now, tz)).toBe(4);
    // Weekly, last done 9 days ago: due 2 days ago.
    expect(bounty(chore("weekly", "2026-02-24T20:00:00Z"), now, tz)).toBe(3);
  });

  it("stops at 10", () => {
    // Done February 24, due February 25: 8 days overdue, then 9, then more.
    expect(bounty(chore("daily", "2026-02-24T20:00:00Z"), now, tz)).toBe(9);
    expect(bounty(chore("daily", "2026-02-23T20:00:00Z"), now, tz)).toBe(10);
    expect(bounty(chore("daily", "2026-02-20T20:00:00Z"), now, tz)).toBe(10);
    // Never done since February 1.
    expect(bounty(chore("once", null), now, tz)).toBe(10);
  });

  it("pays 1 for a weekly chore done early in a new week", () => {
    // Done Sunday, March 1. Wednesday is day 3 of its cycle, not due until
    // Sunday, but a new week started Monday.
    const weekly = chore("weekly", "2026-03-01T20:00:00Z");
    expect(bounty(weekly, new Date("2026-03-04T20:00:00Z"), tz)).toBe(1);
  });

  it("pays nothing for a weekly chore done again in the same week", () => {
    // Paid Monday, March 2. Thursday is the same week.
    expect(bounty(chore("weekly", "2026-03-02T20:00:00Z"), now, tz)).toBe(0);
  });

  it("pays nothing for a daily chore done again the same day", () => {
    expect(bounty(chore("daily", "2026-03-05T17:00:00Z"), now, tz)).toBe(0);
    // Paid 10 p.m. Wednesday, asked at 11 p.m.: the same local day, though
    // both instants are Thursday in UTC.
    const lateWednesday = new Date("2026-03-05T07:00:00Z");
    expect(bounty(chore("daily", "2026-03-05T06:00:00Z"), lateWednesday, tz)).toBe(0);
  });

  it("pays a one-time chore once ever", () => {
    expect(bounty(chore("once", "2026-02-01T20:00:00Z"), now, tz)).toBe(0);
  });

  it("pays again when the paid completion was taken back", () => {
    // Done today, but undo removed its points: the window is free again.
    expect(bounty(chore("daily", "2026-03-05T17:00:00Z", null), now, tz)).toBe(1);
  });

  it("starts each week on Monday across a spring daylight saving change", () => {
    // Clocks went forward early Sunday, March 8, 2026.
    // Paid 12:30 a.m. Monday, March 2 (PST). 11 p.m. Sunday, March 8 (PDT) is
    // the same week. 1 a.m. Monday, March 9 is the next.
    const weekly = chore("weekly", "2026-03-02T08:30:00Z");
    expect(bounty(weekly, new Date("2026-03-09T06:00:00Z"), tz)).toBe(0);
    expect(bounty(weekly, new Date("2026-03-09T08:00:00Z"), tz)).toBe(1);
  });

  it("pays on Sunday and again on Monday across a fall daylight saving change", () => {
    // Clocks went back early Sunday, November 1, 2026.
    // Paid 12:30 a.m. Monday, October 26 (PDT): Sunday at 11:30 p.m. (PST)
    // is still that week, so it pays nothing.
    const paidMonday = chore("weekly", "2026-10-26T07:30:00Z");
    const sundayNight = new Date("2026-11-02T07:30:00Z");
    expect(bounty(paidMonday, sundayNight, tz)).toBe(0);

    // Paid last week instead: Sunday pays, and so does Monday after it.
    const paidLastWeek = chore("weekly", "2026-10-24T20:00:00Z");
    expect(bounty(paidLastWeek, sundayNight, tz)).toBe(2);
    const paidSunday = chore("weekly", sundayNight.toISOString());
    expect(bounty(paidSunday, new Date("2026-11-02T08:30:00Z"), tz)).toBe(1);
  });

  it("counts days in the family's timezone", () => {
    // Added 11 p.m. Wednesday in Los Angeles, already Thursday in UTC.
    const created: Bountiable = {
      cadence: "once",
      lastDoneAt: null,
      createdAt: "2026-03-05T07:00:00Z",
      paidAt: null,
    };
    expect(fellDueOn(created, tz)).toBe("2026-03-04");
    // 1 a.m. Thursday morning: one day overdue, though only 2 hours passed.
    expect(bounty(created, new Date("2026-03-05T09:00:00Z"), tz)).toBe(2);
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

  async function addChore(
    title: string,
    assigneeId: number,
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
    t.json<Chore>(t.request(user, `/api/chores/${id}/done`, "POST"));
  const points = (user: typeof t.alex) => t.json<Points>(t.request(user, "/api/points"));
  const balance = async (userId: number) =>
    (await points(t.alex)).balances.find((b) => b.userId === userId)?.points ?? 0;
  const history = () => t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));

  it("shows the bounty on the chore and pays it out", async () => {
    const c = await addChore("Gutters", t.alex.id, 4);
    const chores = await t.json<Chore[]>(t.request(t.alex, "/api/chores"));
    expect(chores.find((x) => x.id === c.id)?.bounty).toBe(5);

    const after = await done(t.alex, c.id);
    expect(after.bounty).toBe(0);
    expect(await balance(t.alex.id)).toBe(5);
    expect((await history())[0]?.summary).toBe('Alex did "Gutters" for 5 points');
    const mine = await points(t.alex);
    expect(mine.recent).toMatchObject([{ amount: 5, reason: "bounty", choreTitle: "Gutters" }]);
  });

  it("gives 1 point on time and nothing for doing it again", async () => {
    const c = await addChore("Dishes", t.alex.id);
    await done(t.alex, c.id);
    await done(t.alex, c.id);
    expect(await balance(t.alex.id)).toBe(1);
  });

  it("pays a weekly chore once per week", async () => {
    const c = await addChore("Mop", t.alex.id, 0, "weekly");
    await done(t.alex, c.id);
    const again = await done(t.sam, c.id);
    expect(again.bounty).toBe(0);
    expect(await balance(t.alex.id)).toBe(1);
    expect(await balance(t.sam.id)).toBe(0);
  });

  it("pays whoever marks it done, not whose chore it is", async () => {
    const c = await addChore("Litter box", t.alex.id, 2);
    await done(t.sam, c.id);
    expect(await balance(t.sam.id)).toBe(3);
    expect(await balance(t.alex.id)).toBe(0);
  });

  it("caps the bounty at 10", async () => {
    const c = await addChore("Garage", t.alex.id, 30);
    await done(t.alex, c.id);
    expect(await balance(t.alex.id)).toBe(10);
  });

  it("takes the points back when the completion is undone", async () => {
    const c = await addChore("Gutters", t.alex.id, 4);
    await done(t.sam, c.id);
    expect(await balance(t.sam.id)).toBe(5);

    const latest = (await history())[0] as HistoryEntry;
    expect((await t.request(t.alex, `/api/history/${latest.id}/undo`, "POST")).status).toBe(200);
    expect(await balance(t.sam.id)).toBe(0);
    expect((await points(t.sam)).recent).toEqual([]);
    // The chore is overdue again, with its bounty back.
    const chores = await t.json<Chore[]>(t.request(t.alex, "/api/chores"));
    expect(chores.find((x) => x.id === c.id)?.bounty).toBe(5);
  });

  it("pays again after an undo and a redo in the same window", async () => {
    const c = await addChore("Dishes", t.alex.id);
    await done(t.alex, c.id);
    const latest = (await history())[0] as HistoryEntry;
    await t.request(t.alex, `/api/history/${latest.id}/undo`, "POST");
    expect(await balance(t.alex.id)).toBe(0);
    await done(t.alex, c.id);
    expect(await balance(t.alex.id)).toBe(1);
  });

  it("shows every balance on the summary", async () => {
    await done(t.alex, (await addChore("Dishes", t.alex.id, 1)).id);
    await done(t.sam, (await addChore("Trash", t.sam.id)).id);
    const summary = await t.json<Summary>(t.request(t.alex, "/api/summary"));
    expect(summary.points).toEqual([
      { userId: t.alex.id, points: 2 },
      { userId: t.sam.id, points: 1 },
    ]);
  });
});
