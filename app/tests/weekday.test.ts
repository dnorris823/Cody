// Weekly chores on a set day, such as the trash on Tuesday.
// Invented chores and people only.

import { beforeEach, describe, expect, it } from "vitest";
import { fellDueOn, pointsInfo } from "../server/bounty.ts";
import { dueNow, freshnessOf, nextDueOn, projectDue, type Repeatable } from "../server/dates.ts";
import type { Chore, HistoryEntry } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
const THURSDAY = 4;

// Noon in Los Angeles on each day of the week of December 7, 2026.
const noon = (day: number) => new Date(`2026-12-${String(day).padStart(2, "0")}T20:00:00Z`);
const MON = 7;
const WED = 9;
const THU = 10;
const FRI = 11;

/** A Thursday chore added at noon on `addedDay`, last done at noon on `doneDay`. */
function thursdayChore(addedDay: number, doneDay: number | null = null): Repeatable {
  return {
    cadence: "weekly",
    weekday: THURSDAY,
    createdAt: noon(addedDay).toISOString(),
    lastDoneAt: doneDay === null ? null : noon(doneDay).toISOString(),
  };
}

describe("a weekly chore on a set day", () => {
  it("waits for its day when it is added earlier in the week", () => {
    const chore = thursdayChore(WED);
    expect(nextDueOn(chore, tz, noon(MON))).toBe("2026-12-10");
    expect(dueNow(chore, noon(WED), tz)).toBe(false);
    expect(dueNow(chore, noon(THU), tz)).toBe(true);
  });

  it("is due on the day it is added, when that is its day", () => {
    expect(dueNow(thursdayChore(THU), noon(THU), tz)).toBe(true);
  });

  it("stays due after its day until someone does it", () => {
    expect(dueNow(thursdayChore(MON), noon(FRI), tz)).toBe(true);
  });

  it("falls due again on the next Thursday once done", () => {
    const chore = thursdayChore(MON, THU);
    expect(nextDueOn(chore, tz, noon(MON))).toBe("2026-12-17");
    expect(dueNow(chore, noon(FRI), tz)).toBe(false);
    expect(dueNow(chore, new Date("2026-12-17T20:00:00Z"), tz)).toBe(true);
  });

  it("still falls due on its day when done early", () => {
    // Done Wednesday for a Thursday chore. Thursday still needs it.
    expect(nextDueOn(thursdayChore(MON, WED), tz, noon(WED))).toBe("2026-12-10");
  });

  it("goes soon the day before and due on the day", () => {
    const chore = thursdayChore(MON, 3);
    expect(freshnessOf(chore, noon(WED), tz)).toBe("soon");
    expect(freshnessOf(chore, noon(THU), tz)).toBe("due");
    expect(freshnessOf(chore, noon(MON), tz)).toBe("fresh");
  });

  it("shows on every Thursday in the calendar", () => {
    const days = projectDue([thursdayChore(MON)], "2026-12-07", 21, noon(MON), tz);
    const dates = days.filter((d) => d.due.length > 0).map((d) => d.date);
    expect(dates).toEqual(["2026-12-10", "2026-12-17", "2026-12-24"]);
  });

  it("counts on time against its day for points", () => {
    const chore = {
      ...thursdayChore(MON),
      lastPaid: null,
      energy: "low" as const,
      estimateMinutes: null,
      estimateSource: null,
      minimum: false,
      effectiveAssigneeId: 1,
    };
    expect(fellDueOn(chore, tz, noon(MON))).toBe("2026-12-10");
    const onTime = pointsInfo(chore, 1, noon(THU), tz).lines.map((l) => l.kind);
    expect(onTime).toContain("on_time");
  });
});

describe("weekday chores through the API", () => {
  let t: ReturnType<typeof makeApp>;
  beforeEach(() => {
    t = makeApp();
  });

  const create = (body: Record<string, unknown>) =>
    t.request(t.alex, "/api/chores", "POST", {
      title: "Take out the recycling",
      areaId: null,
      assigneeId: t.alex.id,
      ...body,
    });
  const patch = (id: number, body: Record<string, unknown>) =>
    t.request(t.alex, `/api/chores/${id}`, "PATCH", body);

  it("adds a weekly chore on a set day", async () => {
    const chore = await t.json<Chore>(create({ cadence: "weekly", weekday: THURSDAY }));
    expect(chore).toMatchObject({ cadence: "weekly", weekday: THURSDAY });
  });

  it("refuses a day out of range", async () => {
    expect((await create({ cadence: "weekly", weekday: 7 })).status).toBe(400);
  });

  it("drops the day from other cadences", async () => {
    const chore = await t.json<Chore>(create({ cadence: "daily", weekday: THURSDAY }));
    expect(chore.weekday).toBeNull();
  });

  it("clears the day when the chore stops being weekly", async () => {
    const chore = await t.json<Chore>(create({ cadence: "weekly", weekday: THURSDAY }));
    const after = await t.json<Chore>(patch(chore.id, { cadence: "every", everyDays: 3 }));
    expect(after.weekday).toBeNull();
  });

  it("logs the new day and undoes it", async () => {
    const chore = await t.json<Chore>(create({ cadence: "weekly" }));
    await patch(chore.id, { weekday: 2 });
    const history = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    const entry = history[0] as HistoryEntry;
    expect(entry.summary).toBe('"Take out the recycling" now repeats every Tuesday');
    await t.request(t.alex, `/api/history/${entry.id}/undo`, "POST");
    const chores = await t.json<Chore[]>(t.request(t.alex, "/api/chores"));
    expect(chores.find((c) => c.id === chore.id)?.weekday).toBeNull();
  });
});
