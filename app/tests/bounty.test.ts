import { beforeEach, describe, expect, it } from "vitest";
import { type Bountiable, bounty, daysOverdue, fellDueOn } from "../server/bounty.ts";
import { addDays, isDue, localDate } from "../server/dates.ts";
import type { Chore, HistoryEntry, Points, Summary } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
// Noon on Thursday, March 5, 2026, in Los Angeles.
const now = new Date("2026-03-05T20:00:00Z");
const added = "2026-02-01T18:00:00Z";

const chore = (cadence: Bountiable["cadence"], lastDoneAt: string | null): Bountiable => ({
  cadence,
  lastDoneAt,
  createdAt: added,
});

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

  it("is 0 for a chore that isn't due", () => {
    expect(bounty(chore("daily", "2026-03-05T18:00:00Z"), now, tz)).toBe(0);
    expect(bounty(chore("weekly", "2026-03-01T20:00:00Z"), now, tz)).toBe(0);
    expect(bounty(chore("once", "2026-02-01T20:00:00Z"), now, tz)).toBe(0);
  });

  it("counts days in the family's timezone", () => {
    // Added 11 p.m. Wednesday in Los Angeles, already Thursday in UTC.
    const created: Bountiable = {
      cadence: "once",
      lastDoneAt: null,
      createdAt: "2026-03-05T07:00:00Z",
    };
    expect(fellDueOn(created, tz)).toBe("2026-03-04");
    // 1 a.m. Thursday morning: one day overdue, though only 2 hours passed.
    expect(bounty(created, new Date("2026-03-05T09:00:00Z"), tz)).toBe(2);
  });

  it("agrees with isDue on whether a chore is due", () => {
    const cases: Bountiable[] = [];
    for (const cadence of ["daily", "weekly", "once"] as const) {
      cases.push(chore(cadence, null));
      for (let day = 0; day < 12; day++) {
        cases.push(chore(cadence, new Date(now.getTime() - day * 86_400_000).toISOString()));
      }
    }
    for (const c of cases) {
      expect(bounty(c, now, tz) > 0).toBe(isDue(c.cadence, c.lastDoneAt, now, tz));
    }
  });
});

describe("points for chores", () => {
  let t: ReturnType<typeof makeApp>;
  beforeEach(() => {
    t = makeApp();
  });

  async function addChore(title: string, assigneeId: number, daysAgo = 0) {
    const c = await t.json<Chore>(
      t.request(t.alex, "/api/chores", "POST", {
        title,
        areaId: null,
        assigneeId,
        cadence: "daily",
      }),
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
