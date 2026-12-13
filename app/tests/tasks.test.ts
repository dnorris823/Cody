// A chore repeats, and a task is done once (issue 197). Invented people, chores
// and tasks only.

import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { proposePrompt } from "../server/agent/tellCody.ts";
import { codyTools } from "../server/agent/tools.ts";
import { type Pointable, pointsInfo } from "../server/bounty.ts";
import { briefPrompt } from "../server/briefs.ts";
import type { Calendar } from "../server/calendar.ts";
import { dueNow, nextDueOn, projectDue, type Repeatable } from "../server/dates.ts";
import { MIGRATIONS, migrate } from "../server/db.ts";
import { nudgeJobs } from "../server/evening.ts";
import * as repo from "../server/repo.ts";
import { tick } from "../server/scheduler.ts";
import { ALWAYS, closedLabel, datesFor, taskWhenLabel } from "../shared/choreDates.ts";
import { daysOverdue as diceDaysOverdue } from "../shared/choreDice.ts";
import { pickNext } from "../shared/pickChore.ts";
import { countChoresAndTasks, dueByLabel, inNudge, isFinished, isTask } from "../shared/tasks.ts";
import type { CalendarChores, Chore, HistoryEntry } from "../shared/types.ts";
import { countText } from "../src/components/TellCody.tsx";
import { DEFAULT_VIEW, readView, VIEW_KEY, viewChores } from "../src/lib/choreList.ts";
import { isLate, stateClass } from "../src/lib/late.ts";
import { pointsChip } from "../src/lib/points.ts";
import { makeApp } from "./helpers.ts";
import { minimumId } from "./tagFixture.ts";

const tz = "America/Los_Angeles";
/** Midday in Los Angeles on a date. */
const on = (ymd: string) => new Date(`${ymd}T20:00:00Z`);
const system: repo.Actor = { userId: null, via: "system" };

/** Added on March 2, 2026, to show from March 10 and be due by March 20. */
const DATES = { startsOn: "2026-03-10", dueOn: "2026-03-20" };
const task = (fields: Partial<Repeatable> = {}): Repeatable => ({
  cadence: "once",
  createdAt: on("2026-03-02").toISOString(),
  lastDoneAt: null,
  ...fields,
});

const OWNER = 1;
const HELPER = 2;
const pointable = (fields: Partial<Repeatable> = {}): Pointable => ({
  ...task(fields),
  lastPaid: null,
  energy: "medium",
  estimateMinutes: null,
  estimateSource: null,
  tags: [],
  effectiveAssigneeId: OWNER,
});

describe("when a task is ready, and when it is due", () => {
  it("waits for its Show from day, then is ready until someone does it", () => {
    const sunscreen = task(DATES);
    expect(dueNow(sunscreen, on("2026-03-09"), tz)).toBe(false);
    expect(dueNow(sunscreen, on("2026-03-10"), tz)).toBe(true);
    expect(dueNow(sunscreen, on("2026-03-20"), tz)).toBe(true);
    expect(dueNow(sunscreen, on("2026-04-20"), tz)).toBe(true);
    const done = task({ ...DATES, lastDoneAt: on("2026-03-12").toISOString() });
    expect(dueNow(done, on("2026-03-12"), tz)).toBe(false);
    expect(dueNow(done, on("2026-04-20"), tz)).toBe(false);
  });

  it("falls due on its Due by day, before it shows and after", () => {
    for (const day of ["2026-03-03", "2026-03-12", "2026-04-20"]) {
      expect(nextDueOn(task(DATES), tz, on(day)), day).toBe("2026-03-20");
    }
    const done = task({ ...DATES, lastDoneAt: on("2026-03-12").toISOString() });
    expect(nextDueOn(done, tz, on("2026-03-15"))).toBeNull();
  });

  it("with no dates is due from the day it was added, as before", () => {
    expect(dueNow(task(), on("2026-03-02"), tz)).toBe(true);
    expect(nextDueOn(task(), tz, on("2026-03-09"))).toBe("2026-03-02");
  });

  it("with only Show from works like one added on that day", () => {
    const later = task({ startsOn: "2026-03-10" });
    expect(nextDueOn(later, tz, on("2026-03-05"))).toBe("2026-03-10");
    expect(nextDueOn(later, tz, on("2026-03-12"))).toBe("2026-03-10");
  });

  it("uses the family's day, not UTC's", () => {
    // 11 p.m. on March 9 in Los Angeles is already March 10 in UTC.
    expect(dueNow(task(DATES), new Date("2026-03-10T06:00:00Z"), tz)).toBe(false);
    expect(dueNow(task(DATES), new Date("2026-03-10T07:30:00Z"), tz)).toBe(true);
  });
});

describe("what a task pays", () => {
  const kinds = (viewer: number, day: string, fields: Partial<Repeatable> = DATES) =>
    pointsInfo(pointable(fields), viewer, on(day), tz)
      .lines.filter((l) => l.kind === "on_time" || l.kind === "rescue")
      .map((l) => [l.kind, l.amount]);

  it("is on time through the due day, and not after it", () => {
    expect(kinds(OWNER, "2026-03-12")).toEqual([["on_time", 1]]);
    expect(kinds(OWNER, "2026-03-20")).toEqual([["on_time", 1]]);
    expect(kinds(OWNER, "2026-03-21")).toEqual([]);
  });

  it("pays a rescue only after the due day, and more each day", () => {
    // It has shown for 10 days by March 20. None of them count as waiting.
    expect(kinds(HELPER, "2026-03-19")).toEqual([]);
    expect(kinds(HELPER, "2026-03-20")).toEqual([]);
    expect(kinds(HELPER, "2026-03-21")).toEqual([["rescue", 1]]);
    expect(kinds(HELPER, "2026-03-23")).toEqual([["rescue", 3]]);
  });

  it("pays a task with no dates by the day it was added, as before", () => {
    expect(kinds(OWNER, "2026-03-02", {})).toEqual([["on_time", 1]]);
    expect(kinds(HELPER, "2026-03-04", {})).toEqual([["rescue", 2]]);
  });

  it("shows plain points before the due day, not points from a day", () => {
    const info = pointsInfo(pointable(DATES), OWNER, on("2026-03-03"), tz);
    expect(pointsChip(info, false, "2026-03-03", true)).toMatchObject({
      text: "3 pts",
      muted: true,
    });
    expect(pointsChip(info, true, "2026-03-12", true)).toMatchObject({
      text: "3 pts",
      muted: false,
    });
  });
});

describe("the words for a task", () => {
  const labelled = (dueOn: string | null, lastDoneAt: string | null = null) =>
    dueByLabel({ cadence: "once", lastDoneAt, dueOn }, "2026-12-12");

  it("names the due day", () => {
    expect(labelled("2026-12-12")).toBe("Due today");
    expect(labelled("2026-12-13")).toBe("Due tomorrow");
    expect(labelled("2026-12-18")).toBe("Due Friday");
    expect(labelled("2026-12-19")).toBe("Due Dec 19");
    expect(labelled("2026-12-11")).toBe("Due yesterday");
    expect(labelled("2026-12-09")).toBe("Due Dec 9");
    expect(labelled("2027-01-05")).toBe("Due Jan 5, 2027");
    expect(labelled(null)).toBeNull();
    expect(labelled("2026-12-18", "2026-12-12T18:00:00Z")).toBeNull();
  });

  it("says when a task shows", () => {
    expect(taskWhenLabel(ALWAYS)).toBe("No dates");
    expect(taskWhenLabel(DATES)).toBe("Show from March 10, 2026, due by March 20, 2026");
    expect(taskWhenLabel({ startsOn: null, dueOn: "2026-03-20" })).toBe("Due by March 20, 2026");
    const hidden = { ...ALWAYS, ...DATES, cadence: "once", closed: { opensOn: "2026-03-10" } };
    expect(closedLabel(hidden as Chore, "2026-03-03")).toBe("Shows from March 10");
  });

  it("counts chores and tasks apart", () => {
    const chore = { cadence: "weekly" } as const;
    const one = { cadence: "once" } as const;
    expect(countChoresAndTasks([])).toBe("0 chores");
    expect(countChoresAndTasks([chore, one, one])).toBe("1 chore and 2 tasks");
    expect(countChoresAndTasks([one])).toBe("1 task");
    expect(countText(1, [chore, chore, one])).toBe("1 area, 2 chores and 1 task");
    expect(countText(2, [one])).toBe("2 areas and 1 task");
    expect(countText(1, [])).toBe("1 area");
    expect(countText(0, [])).toBe("0 chores");
  });

  it("keeps only the dates each kind can have", () => {
    const all = { ...ALWAYS, ...DATES, endsOn: "2026-04-01" };
    expect(datesFor("once", all)).toEqual({ ...ALWAYS, ...DATES });
    expect(datesFor("weekly", all)).toEqual({
      ...ALWAYS,
      startsOn: "2026-03-10",
      endsOn: "2026-04-01",
    });
  });
});

describe("tasks through the app", () => {
  let t: ReturnType<typeof makeApp>;

  beforeEach(() => {
    t = makeApp();
  });

  const alexActor = (): repo.Actor => ({ userId: t.alex.id, via: "app" });
  function add(fields: Partial<repo.ChoreInput> = {}): Chore {
    const made = repo.createChore(t.db, alexActor(), tz, {
      title: "Buy sunscreen",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "once",
      ...fields,
    });
    t.db
      .prepare("UPDATE chores SET created_at = ? WHERE id = ?")
      .run(on("2026-03-02").toISOString(), made.id);
    return made;
  }
  function doneOn(id: number, ymd: string) {
    t.db
      .prepare("INSERT INTO completions (chore_id, user_id, done_at) VALUES (?, ?, ?)")
      .run(id, t.alex.id, on(ymd).toISOString());
  }
  const at = (id: number, ymd: string) => repo.getChore(t.db, id, tz, t.alex.id, on(ymd));
  const tonight = (ymd: string) =>
    repo.summary(t.db, t.alex, tz, on(ymd)).dueForMe.map((c) => c.title);
  const post = (body: Record<string, unknown>) =>
    t.request(t.alex, "/api/chores", "POST", {
      title: "Buy sunscreen",
      areaId: null,
      assigneeId: null,
      cadence: "once",
      ...body,
    });
  const patch = (id: number, body: Record<string, unknown>) =>
    t.request(t.alex, `/api/chores/${id}`, "PATCH", body);
  const newest = async () =>
    (await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history")))[0] as HistoryEntry;

  it("saves both dates, one, or none", async () => {
    expect(await t.json<Chore>(post(DATES))).toMatchObject({ ...ALWAYS, ...DATES });
    expect(await t.json<Chore>(post({ dueOn: "2027-06-05" }))).toMatchObject({
      ...ALWAYS,
      dueOn: "2027-06-05",
    });
    expect(await t.json<Chore>(post({}))).toMatchObject(ALWAYS);
  });

  it("refuses dates that don't fit", async () => {
    for (const bad of [
      { startsOn: "2026-03-21", dueOn: "2026-03-20" },
      { dueOn: "2026-02-30" },
      { startsOn: "soon" },
    ]) {
      expect((await post(bad)).status, JSON.stringify(bad)).toBe(400);
    }
    const saved = await t.json<Chore>(post(DATES));
    expect((await patch(saved.id, { dueOn: "2026-03-01" })).status).toBe(400);
    // The database refuses them too.
    const raw = (cadence: string, startsOn: string | null, dueOn: string) =>
      t.db
        .prepare(
          "INSERT INTO chores (title, cadence, starts_on, due_on, created_at) VALUES ('x', ?, ?, ?, 'x')",
        )
        .run(cadence, startsOn, dueOn);
    expect(() => raw("weekly", null, "2026-03-20")).toThrow(/CHECK/);
    expect(() => raw("once", "2026-03-21", "2026-03-20")).toThrow(/CHECK/);
  });

  it("keeps the first day when a task turns into a chore, and drops the due day", async () => {
    const saved = await t.json<Chore>(post(DATES));
    expect(await t.json<Chore>(patch(saved.id, { cadence: "weekly" }))).toMatchObject({
      ...ALWAYS,
      startsOn: DATES.startsOn,
    });
    expect((await newest()).summary).toBe('"Buy sunscreen" now repeats every week');
    await t.request(t.alex, `/api/history/${(await newest()).id}/undo`, "POST");
    expect(repo.getChore(t.db, saved.id, tz, null)).toMatchObject({
      cadence: "once",
      ...ALWAYS,
      ...DATES,
    });
    await patch(saved.id, { cadence: "daily" });
    await patch(saved.id, { cadence: "once" });
    expect((await newest()).summary).toBe('"Buy sunscreen" is now a task, done once');
  });

  it("records a new date, and undo puts back the old one", async () => {
    const saved = await t.json<Chore>(post(DATES));
    await patch(saved.id, { dueOn: "2026-03-25" });
    const entry = await newest();
    expect(entry.summary).toBe(
      '"Buy sunscreen" now shows from March 10, 2026, due by March 25, 2026',
    );
    await t.request(t.alex, `/api/history/${entry.id}/undo`, "POST");
    expect(repo.getChore(t.db, saved.id, tz, null)).toMatchObject(DATES);
    await patch(saved.id, { startsOn: null });
    expect((await newest()).summary).toBe('"Buy sunscreen" is now due by March 20, 2026');
    await patch(saved.id, { dueOn: null });
    expect((await newest()).summary).toBe('"Buy sunscreen" now has no dates');
  });

  it("undoes a change logged before tasks had a due day, and keeps the day", async () => {
    const { id } = add(DATES);
    repo.updateChore(t.db, alexActor(), tz, id, { title: "Buy sun cream" });
    const entry = repo.listHistory(t.db, 1)[0] as HistoryEntry;
    t.db
      .prepare("UPDATE history SET before = json_remove(before, '$.dueOn') WHERE id = ?")
      .run(entry.id);
    const res = await t.request(t.alex, `/api/history/${entry.id}/undo`, "POST");
    expect(res.status).toBe(200);
    expect(repo.getChore(t.db, id, tz, null)).toMatchObject({ title: "Buy sunscreen", ...DATES });
  });

  it("stays off Summary and Just one until it shows, and leaves when it is done", () => {
    const { id } = add(DATES);
    expect(tonight("2026-03-09")).toEqual([]);
    expect(at(id, "2026-03-09")).toMatchObject({
      due: false,
      closed: { opensOn: "2026-03-10" },
    });
    expect(tonight("2026-03-10")).toEqual(["Buy sunscreen"]);
    expect(tonight("2026-03-25")).toEqual(["Buy sunscreen"]);
    doneOn(id, "2026-03-25");
    expect(tonight("2026-03-25")).toEqual([]);
    expect(isFinished(at(id, "2026-03-25"))).toBe(true);
  });

  it("is late only after its due day", () => {
    const { id } = add(DATES);
    const late = (ymd: string) => isLate(at(id, ymd), ymd);
    expect(["2026-03-09", "2026-03-19", "2026-03-20", "2026-03-21"].map(late)).toEqual([
      false,
      false,
      false,
      true,
    ]);
    const state = (ymd: string) => stateClass(at(id, ymd), ymd);
    expect(["2026-03-09", "2026-03-20", "2026-03-21"].map(state)).toEqual([
      "later",
      "due",
      "due late",
    ]);
    expect(diceDaysOverdue(at(id, "2026-03-20"), on("2026-03-20").getTime())).toBe(0);
    expect(diceDaysOverdue(at(id, "2026-03-22"), on("2026-03-22").getTime())).toBe(2);
  });

  it("lets Just one pick what is due soonest first", () => {
    add({ title: "Due in April", dueOn: "2026-04-20" });
    add({ title: "Due in March", dueOn: "2026-03-20" });
    add({ title: "No dates" });
    const due = repo.listChores(t.db, tz, t.alex.id, on("2026-03-12"));
    const order: string[] = [];
    const skip = new Set<number>();
    for (let next = pickNext(due, skip); next; next = pickNext(due, skip)) {
      order.push(next.title);
      skip.add(next.id);
    }
    expect(order).toEqual(["No dates", "Due in March", "Due in April"]);
  });

  it("finished early, it doesn't still say when it shows", () => {
    const { id } = add(DATES);
    doneOn(id, "2026-03-04");
    const early = at(id, "2026-03-05");
    expect(early).toMatchObject({ due: false, closed: null });
    expect(stateClass(early, "2026-03-05")).toBe("done");
    const done = viewChores([early], { ...DEFAULT_VIEW, show: "done" }, t.alex.id, () => "");
    expect(done).toHaveLength(1);
  });

  it("leaves the main list once done, and Done for now still finds it", () => {
    const { id } = add();
    add({ title: "Mop the hall", cadence: "weekly" });
    doneOn(id, "2026-03-04");
    const chores = repo.listChores(t.db, tz, t.alex.id, on("2026-03-05"));
    const titles = (view: Partial<typeof DEFAULT_VIEW>) =>
      viewChores(chores, { ...DEFAULT_VIEW, ...view }, t.alex.id, () => undefined).map(
        (c) => c.title,
      );
    expect(titles({})).toEqual(["Mop the hall"]);
    expect(titles({ show: "done" })).toEqual(["Buy sunscreen"]);
    expect(titles({ kind: "tasks", show: "done" })).toEqual(["Buy sunscreen"]);
    expect(titles({ kind: "tasks" })).toEqual([]);
    expect(titles({ kind: "chores" })).toEqual(["Mop the hall"]);
  });

  it("comes back when its completion is undone", async () => {
    const { id } = add(DATES);
    await t.request(t.alex, `/api/chores/${id}/done`, "POST");
    expect(isFinished(repo.getChore(t.db, id, tz, null))).toBe(true);
    await t.request(t.alex, `/api/history/${(await newest()).id}/undo`, "POST");
    expect(repo.getChore(t.db, id, tz, null)).toMatchObject({ due: true, ...DATES });
  });

  it("counts in the minimum evening on the day it is done, and not after", () => {
    const { id } = add({ tagIds: [minimumId(t.db)] });
    const minimum = (ymd: string) => repo.summary(t.db, t.alex, tz, on(ymd)).minimum;
    expect(minimum("2026-03-03")).toEqual({ total: 1, done: 0 });
    doneOn(id, "2026-03-03");
    expect(minimum("2026-03-03")).toEqual({ total: 1, done: 1 });
    expect(minimum("2026-03-04")).toEqual({ total: 0, done: 0 });
  });

  it("shows on the Calendar page on its due day, even before it shows elsewhere", () => {
    add(DATES);
    const days = (from: string): string[] =>
      (repo.choresByDay(t.db, tz, from, 42, null, on(from)) as CalendarChores).days
        .filter((d) => d.chores.length > 0)
        .map((d) => `${d.date}${d.chores[0]?.overdue ? "!" : ""}`);
    expect(days("2026-03-03")).toEqual(["2026-03-20"]);
    expect(days("2026-03-12")).toEqual(["2026-03-20"]);
    expect(days("2026-03-20")).toEqual(["2026-03-20"]);
    expect(days("2026-03-22")).toEqual(["2026-03-22!"]);
    expect(
      projectDue([task()], "2026-03-01", 42, on("2026-03-02"), tz).flatMap((d) =>
        d.due.map(() => d.date),
      ),
    ).toEqual(["2026-03-02"]);
  });

  describe("the evening nudge", () => {
    /** What Alex's phone gets on the evening of `ymd`. */
    async function nudged(ymd: string): Promise<string | null> {
      const jobs = nudgeJobs(t.db, t.notifier, tz);
      await tick(jobs, { db: t.db, now: on(ymd), timezone: tz });
      const before = t.notifier.sent.length;
      // 20:15 in Los Angeles, after the clocks change on March 8.
      const evening = new Date(on(ymd).getTime() + 7.25 * 3_600_000);
      await tick(jobs, { db: t.db, now: evening, timezone: tz });
      const sent = t.notifier.sent.slice(before);
      return sent[0]?.message.body ?? null;
    }

    beforeEach(() =>
      t.request(t.alex, "/api/push/subscriptions", "POST", {
        endpoint: "https://push.example.com/alex",
        keys: { p256dh: "k", auth: "a" },
      }),
    );

    it("names a task from 3 days before it is due until it is done", async () => {
      const { id } = add(DATES);
      expect(await nudged("2026-03-16")).toBeNull();
      expect(await nudged("2026-03-17")).toMatch(/Buy sunscreen/);
      expect(await nudged("2026-03-20")).toMatch(/Buy sunscreen/);
      expect(await nudged("2026-03-23")).toMatch(/Buy sunscreen/);
      doneOn(id, "2026-03-24");
      expect(await nudged("2026-03-24")).toBeNull();
    });

    it("never names one that doesn't show yet", async () => {
      add({ startsOn: "2026-03-19", dueOn: "2026-03-20" });
      expect(await nudged("2026-03-18")).toBeNull();
      expect(await nudged("2026-03-19")).toMatch(/Buy sunscreen/);
    });

    it("follows the person's own number of days", async () => {
      add(DATES);
      const set = (value: number) =>
        repo.setSetting(t.db, alexActor(), { userId: t.alex.id }, "taskNudgeDays", value);
      set(7);
      expect(await nudged("2026-03-13")).toMatch(/Buy sunscreen/);
      set(0);
      expect(await nudged("2026-03-19")).toBeNull();
      expect(await nudged("2026-03-20")).toMatch(/Buy sunscreen/);
      expect(() => set(61)).toThrow(/0 to 60/);
    });

    it("names a task with no due day as soon as it is ready", () => {
      const ready = { cadence: "once", due: true, dueOn: null } as const;
      expect(inNudge(ready, "2026-03-12", 3)).toBe(true);
      expect(inNudge({ ...ready, due: false }, "2026-03-12", 3)).toBe(false);
      expect(inNudge({ ...ready, cadence: "weekly" }, "2026-03-12", 3)).toBe(true);
    });
  });

  it("stays out of the morning brief until the nudge would name it", () => {
    add(DATES);
    const facts = (kind: "morning" | "weekly", today: string) =>
      briefPrompt(
        t.db,
        tz,
        kind,
        { user: t.alex, people: [t.alex, t.sam], today, days: [] },
        on(today),
      );
    expect(facts("morning", "2026-03-12")).not.toContain("Buy sunscreen");
    expect(facts("morning", "2026-03-18")).toContain("- Buy sunscreen (due by Friday, March 20)");
    expect(facts("weekly", "2026-03-12")).toContain("- Buy sunscreen, for Alex (due by Friday");
  });

  it("says task, not chore, when someone gives you one", async () => {
    await t.request(t.sam, "/api/push/subscriptions", "POST", {
      endpoint: "https://push.example.com/sam",
      keys: { p256dh: "k", auth: "a" },
    });
    await post({ assigneeId: t.sam.id });
    await t.settle();
    expect(t.notifier.sent[0]?.message.title).toBe("Alex gave you a task");
  });

  describe("Cody's tools", () => {
    async function call(name: string, args: Record<string, unknown>) {
      const tools = codyTools({
        db: t.db,
        timezone: tz,
        notifier: t.notifier,
        calendar: {} as Calendar,
        user: t.alex,
      });
      const found = tools.find((x) => x.name === name);
      // biome-ignore lint/suspicious/noExplicitAny: each tool has its own argument type
      const result = (await (found as any).handler(args, undefined)) as {
        content: Array<{ text: string }>;
        isError?: boolean;
      };
      return { text: result.content[0]?.text ?? "", isError: result.isError === true };
    }
    const listed = async (args: Record<string, unknown> = {}) =>
      JSON.parse((await call("list_chores", args)).text) as Array<Record<string, unknown>>;

    it("add a task with both dates, and list it with them", async () => {
      await call("add_chore", {
        title: "Book the pet sitter",
        cadence: "once",
        starts_on: "2090-03-10",
        due_on: "2090-03-20",
      });
      expect((await listed())[0]).toMatchObject({
        kind: "task",
        showsFrom: "2090-03-10",
        dueBy: "2090-03-20",
        notRunning: "Shows from March 10, 2090",
        due: false,
      });
    });

    it("refuse a date the other kind has, so it isn't lost", async () => {
      const wrong = await call("add_chore", {
        title: "x",
        cadence: "once",
        ends_on: "2090-03-20",
      });
      expect(wrong.isError).toBe(true);
      expect(wrong.text).toMatch(/due_on/);
      expect(
        (await call("add_chore", { title: "x", cadence: "weekly", due_on: "2090-03-20" })).isError,
      ).toBe(true);
      expect(await listed()).toEqual([]);
    });

    it("leave a finished task out unless asked", async () => {
      const { id } = add();
      doneOn(id, "2026-03-04");
      expect(await listed()).toEqual([]);
      expect(await listed({ include_finished: true })).toHaveLength(1);
    });
  });

  it("tells Tell Cody which weekday today is, so 'by Friday' has a date", () => {
    expect(proposePrompt([t.alex], t.alex, "2026-12-12")).toContain(
      "Today is Saturday, 2026-12-12",
    );
  });
});

describe("a view saved before the Type filter", () => {
  it("keeps its other choices", () => {
    const store = new Map([
      [
        VIEW_KEY,
        JSON.stringify({ who: "mine", area: "all", tag: "all", show: "due", sort: "name" }),
      ],
    ]);
    const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: (key: string) => store.get(key) ?? null },
    });
    try {
      expect(readView()).toEqual({
        kind: "all",
        who: "mine",
        area: "all",
        tag: "all",
        plan: "usual",
        show: "due",
        sort: "name",
      });
    } finally {
      if (before) Object.defineProperty(globalThis, "localStorage", before);
      else Reflect.deleteProperty(globalThis, "localStorage");
    }
  });
});

describe("the migration", () => {
  const index = MIGRATIONS.findIndex((m) => typeof m === "string" && m.includes("due_on"));
  type Row = Record<string, unknown>;

  it("turns every one-time chore into a task with nothing lost", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, index);
    db.exec(`
      INSERT INTO users (id, name, created_at) VALUES (1, 'Alex', 'x'), (2, 'Sam', 'x');
      INSERT INTO chores (id, title, assignee_id, cadence, created_at, energy, first_step, estimate_minutes, archived, season_from, season_to, starts_on, ends_on)
        VALUES (1, 'Fix the shelf', 1, 'once', '2026-03-02T20:00:00.000Z', 'high', 'Find the drill', 45, 0, NULL, NULL, NULL, NULL),
               (2, 'Sell the old bike', 1, 'once', '2026-02-01T20:00:00.000Z', 'medium', NULL, NULL, 0, NULL, NULL, NULL, NULL),
               (3, 'Removed one', 1, 'once', '2026-02-01T20:00:00.000Z', 'medium', NULL, NULL, 1, NULL, NULL, NULL, NULL),
               (4, 'Mow', 1, 'weekly', '2026-02-01T20:00:00.000Z', 'high', NULL, NULL, 0, '04-01', '10-31', NULL, NULL),
               (5, 'Feed the fish', 1, 'daily', '2026-02-01T20:00:00.000Z', 'low', NULL, NULL, 0, NULL, NULL, '2026-03-01', '2026-03-31');
      INSERT INTO chore_tags (chore_id, tag_id) VALUES (1, 1);
      INSERT INTO chore_steps (id, chore_id, position, text) VALUES (1, 1, 0, 'Find the drill');
      INSERT INTO completions (id, chore_id, user_id, done_at) VALUES (1, 2, 1, '2026-02-10T20:00:00.000Z');
      INSERT INTO points (id, user_id, amount, reason, completion_id, created_at)
        VALUES (1, 1, 3, 'bounty', 1, '2026-02-10T20:00:00.000Z');
      INSERT INTO handoffs (id, chore_id, from_id, to_id, state, asked_at) VALUES (1, 1, 1, 2, 'asked', 'x');
    `);
    const tables = ["chore_tags", "chore_steps", "completions", "points", "handoffs"];
    const all = (table: string) => db.prepare(`SELECT * FROM ${table}`).all() as Row[];
    const before = all("chores");
    const others = tables.map(all);

    migrate(db, index + 1);

    expect(all("chores")).toEqual(before.map((row) => ({ ...row, due_on: null })));
    expect(tables.map(all)).toEqual(others);
    migrate(db);
    const tasks = repo.listChores(db, tz, 1, on("2026-03-05")).filter(isTask);
    expect(tasks.map((c) => [c.title, c.due, isFinished(c)])).toEqual([
      ["Fix the shelf", true, false],
      ["Sell the old bike", false, true],
    ]);
    // Late since the day after it was added, as it was before.
    expect(tasks[0]).toMatchObject({ ...ALWAYS, points: { dueOn: "2026-03-02" } });
    // It can still be changed, and given a due day.
    expect(repo.updateChore(db, system, tz, 1, { dueOn: "2026-03-20" })).toMatchObject({
      title: "Fix the shelf",
      dueOn: "2026-03-20",
    });
    db.close();
  });
});
