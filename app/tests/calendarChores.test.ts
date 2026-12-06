// Chores on the Calendar page. Invented people and chores only.

import { beforeEach, describe, expect, it } from "vitest";
import { addDays } from "../server/dates.ts";
import type { CalendarChores, Chore, HistoryEntry } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

let t: ReturnType<typeof makeApp>;

beforeEach(() => {
  t = makeApp();
});

async function addChore(title: string, cadence: Chore["cadence"]) {
  return t.json<Chore>(
    t.request(t.alex, "/api/chores", "POST", {
      title,
      areaId: null,
      assigneeId: t.sam.id,
      cadence,
    }),
  );
}

const range = (days: number) =>
  t.json<CalendarChores>(t.request(t.alex, `/api/calendar/chores?days=${days}`));

/** The chore titles on each day, keyed by days from today. */
function byOffset(data: CalendarChores): Record<number, string[]> {
  const out: Record<number, string[]> = {};
  data.days.forEach((day, i) => {
    if (day.chores.length > 0) out[i] = day.chores.map((c) => c.chore.title);
  });
  return out;
}

describe("GET /api/calendar/chores", () => {
  it("starts today and returns the days asked for", async () => {
    const data = await range(10);
    expect(data.days).toHaveLength(10);
    expect(data.days[0]?.date).toBe(data.today);
    expect(data.days[9]?.date).toBe(addDays(data.today, 9));
  });

  it("puts weekly and one-time chores on their days, and counts daily ones", async () => {
    await addChore("Water the ferns", "weekly");
    await addChore("Fix the shed door", "once");
    await addChore("Feed the fish", "daily");
    await addChore("Wipe the table", "daily");

    const data = await range(14);
    expect(byOffset(data)).toEqual({
      0: ["Fix the shed door", "Water the ferns"],
      7: ["Water the ferns"],
    });
    expect(data.dailyDue).toBe(2);
    // Added today, so not overdue yet.
    expect(data.days[0]?.chores.every((c) => !c.overdue)).toBe(true);
    expect(data.days[0]?.chores[0]?.chore.effectiveAssigneeId).toBe(t.sam.id);
  });

  it("moves a chore marked done from the calendar a week on, and logs it", async () => {
    const ferns = await addChore("Water the ferns", "weekly");
    await t.request(t.sam, `/api/chores/${ferns.id}/done`, "POST");

    expect(byOffset(await range(14))).toEqual({ 7: ["Water the ferns"] });
    const history = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    expect(history[0]).toMatchObject({ entity: "chore", entityId: ferns.id, action: "complete" });
  });

  it("starts from another day when asked", async () => {
    await addChore("Water the ferns", "weekly");
    const today = (await range(1)).today;
    const from = addDays(today, 3);
    const data = await t.json<CalendarChores>(
      t.request(t.alex, `/api/calendar/chores?from=${from}&days=7`),
    );
    expect(data.days[0]?.date).toBe(from);
    expect(byOffset(data)).toEqual({ 4: ["Water the ferns"] });
  });

  it("refuses a bad range", async () => {
    for (const query of ["days=0", "days=43", "from=next-week", "from=2026-13-01"]) {
      const res = await t.request(t.alex, `/api/calendar/chores?${query}`);
      expect(res.status, query).toBe(400);
    }
  });

  it("needs a known person", async () => {
    const res = await t.request(null, "/api/calendar/chores");
    expect(res.status).toBe(401);
  });
});
