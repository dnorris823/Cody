// Plans: an event with a date, and the tasks to do for it (issue 201). Invented
// people, plans and tasks only.

import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { codyTools } from "../server/agent/tools.ts";
import type { Calendar } from "../server/calendar.ts";
import { MIGRATIONS, migrate } from "../server/db.ts";
import { nudgeJobs } from "../server/evening.ts";
import { createPlan, listPlans, planCards, updatePlan } from "../server/plans.ts";
import * as repo from "../server/repo.ts";
import { tick } from "../server/scheduler.ts";
import { undo } from "../server/undo.ts";
import { tonight } from "../shared/load.ts";
import { NeverStoreError } from "../shared/neverStore.ts";
import { daysLeftLabel, offsetLabel, planDates, removePlanQuestion } from "../shared/plans.ts";
import { upForGrabs } from "../shared/tasks.ts";
import type { Chore, HistoryEntry, Plan, Summary } from "../shared/types.ts";
import { DEFAULT_VIEW, viewChores } from "../src/lib/choreList.ts";
import { makeApp, showPoints } from "./helpers.ts";
import { minimumId } from "./tagFixture.ts";

const tz = "America/Los_Angeles";
/** Midday in Los Angeles on a date. */
const on = (ymd: string) => new Date(`${ymd}T20:00:00Z`);

let t: ReturnType<typeof makeApp>;
let alex: repo.Actor;
let sam: repo.Actor;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: on("2027-05-03") });
  t = makeApp();
  showPoints(t.db, t.alex, t.sam);
  alex = { userId: t.alex.id, via: "app" };
  sam = { userId: t.sam.id, via: "app" };
});
afterEach(() => {
  vi.useRealTimers();
});

/** A week at an invented beach from June 12, 2027, with four tasks. */
function beachTrip() {
  const { plan, tasks } = createPlan(t.db, alex, tz, {
    title: "Beach trip",
    kind: "trip",
    eventOn: "2027-06-12",
    endsOn: "2027-06-19",
    tasks: [
      { title: "Book the train", dueOffset: -35 },
      { title: "Renew the parking pass", dueOn: "2027-05-20" },
      { title: "Pack snacks", dueOffset: -2, showDays: 3 },
      { title: "Unpack", dueOffset: 8, showDays: 0 },
    ],
  });
  const [train, pass, snacks, unpack] = tasks as [Chore, Chore, Chore, Chore];
  return { plan, train, pass, snacks, unpack };
}

const chores = () => repo.listChores(t.db, tz, t.alex.id);
const days = (id: number) => {
  const c = repo.getChore(t.db, id, tz, t.alex.id);
  return [c.startsOn, c.dueOn];
};
const history = () => repo.listHistory(t.db, 100, t.alex.id);
const latest = () => history()[0] as HistoryEntry;
const undoLatest = () => undo(t.db, alex, tz, latest().id);
const titles = (list: readonly Pick<Chore, "title">[]) => list.map((c) => c.title);

describe("a task in a plan", () => {
  it("counts its days from the event, or keeps an exact date", () => {
    const { train, pass, snacks, unpack } = beachTrip();
    // Seven days before it is due, unless the task says otherwise.
    expect(days(train.id)).toEqual(["2027-05-01", "2027-05-08"]);
    expect(days(pass.id)).toEqual(["2027-05-13", "2027-05-20"]);
    expect(days(snacks.id)).toEqual(["2027-06-07", "2027-06-10"]);
    expect(days(unpack.id)).toEqual(["2027-06-20", "2027-06-20"]);
    expect(train).toMatchObject({
      effectiveAssigneeId: null,
      plan: { title: "Beach trip", eventOn: "2027-06-12", dueOffset: -35, showDays: 7 },
    });
    expect(pass.plan).toMatchObject({ dueOffset: null });
  });

  it("switches between a count and an exact date", () => {
    const { train } = beachTrip();
    repo.updateChore(t.db, alex, tz, train.id, { dueOn: "2027-05-25" });
    expect(repo.getChore(t.db, train.id, tz, null).plan?.dueOffset).toBeNull();
    expect(days(train.id)).toEqual(["2027-05-18", "2027-05-25"]);
    repo.updateChore(t.db, alex, tz, train.id, { dueOffset: -14, showDays: 2 });
    expect(days(train.id)).toEqual(["2027-05-27", "2027-05-29"]);
    undoLatest();
    expect(days(train.id)).toEqual(["2027-05-18", "2027-05-25"]);
    expect(repo.getChore(t.db, train.id, tz, null).plan?.dueOffset).toBeNull();
  });

  it("can join a plan and leave it, with its dates", () => {
    const { plan } = beachTrip();
    const add = (dueOn: string | null, startsOn: string | null = null) =>
      repo.createChore(t.db, alex, tz, {
        title: "Buy sunscreen",
        areaId: null,
        assigneeId: null,
        cadence: "once",
        startsOn,
        dueOn,
      }).id;
    const dated = add("2027-06-01", "2027-05-22");
    repo.updateChore(t.db, alex, tz, dated, { planId: plan.id });
    expect(days(dated)).toEqual(["2027-05-22", "2027-06-01"]);
    expect(latest().summary).toBe('"Buy sunscreen" is now part of Beach trip');
    undoLatest();
    expect(repo.getChore(t.db, dated, tz, null)).toMatchObject({
      plan: null,
      startsOn: "2027-05-22",
      dueOn: "2027-06-01",
    });

    // With no date of its own, it is due on the day.
    const undated = add(null);
    repo.updateChore(t.db, alex, tz, undated, { planId: plan.id });
    expect(days(undated)).toEqual(["2027-06-05", "2027-06-12"]);
    repo.updateChore(t.db, alex, tz, undated, { planId: null, startsOn: null, dueOn: null });
    expect(repo.getChore(t.db, undated, tz, null)).toMatchObject({ plan: null, dueOn: null });
    undoLatest();
    expect(repo.getChore(t.db, undated, tz, null).plan?.dueOffset).toBe(0);
  });

  it("leaves the plan when it starts to repeat", () => {
    const { snacks } = beachTrip();
    repo.updateChore(t.db, alex, tz, snacks.id, { cadence: "weekly" });
    expect(repo.getChore(t.db, snacks.id, tz, null)).toMatchObject({ plan: null, dueOn: null });
    undoLatest();
    expect(repo.getChore(t.db, snacks.id, tz, null).plan?.dueOffset).toBe(-2);
  });

  it("refuses days that make no sense", async () => {
    const { plan } = beachTrip();
    const add = (body: object) =>
      t.request(t.alex, "/api/chores", "POST", {
        title: "Pack",
        areaId: null,
        assigneeId: null,
        cadence: "once",
        planId: plan.id,
        ...body,
      });
    expect((await add({ dueOffset: -2 })).status).toBe(201);
    expect((await add({ dueOffset: -2000 })).status).toBe(400);
    expect((await add({ dueOn: "2027-02-30" })).status).toBe(400);
    expect((await add({ dueOffset: 0, showDays: -1 })).status).toBe(400);
    expect((await add({ planId: 999 })).status).toBe(404);
  });
});

describe("moving the event", () => {
  it("moves the tasks that count from it, and leaves exact dates and finished ones", () => {
    const { plan, train, pass, snacks, unpack } = beachTrip();
    repo.completeChore(t.db, sam, tz, train.id);
    const after = updatePlan(t.db, alex, tz, plan.id, { eventOn: "2027-06-22" });
    // The trip keeps its length.
    expect(after).toMatchObject({ eventOn: "2027-06-22", endsOn: "2027-06-29" });
    expect(days(train.id)).toEqual(["2027-05-01", "2027-05-08"]);
    expect(days(pass.id)).toEqual(["2027-05-13", "2027-05-20"]);
    expect(days(snacks.id)).toEqual(["2027-06-17", "2027-06-20"]);
    expect(days(unpack.id)).toEqual(["2027-06-30", "2027-06-30"]);
    expect(latest().summary).toBe("Moved Beach trip to June 22 to June 29, 2027 with 2 tasks");
    // Each task still has its own line on its own page.
    const thing = { entity: "chore", id: snacks.id };
    expect(repo.listHistory(t.db, 10, null, { thing })[0]).toMatchObject({
      summary: '"Pack snacks" now shows from June 17, 2027, due by June 20, 2027',
      undoable: false,
    });
  });

  it("comes back with one undo, even after one of its tasks is done", () => {
    const { plan, train, snacks } = beachTrip();
    updatePlan(t.db, alex, tz, plan.id, { eventOn: "2027-06-22" });
    const move = latest();
    repo.completeChore(t.db, sam, tz, train.id);
    expect(history().find((h) => h.id === move.id)?.undoable).toBe(true);
    undo(t.db, alex, tz, move.id);
    expect(listPlans(t.db)[0]).toMatchObject({ eventOn: "2027-06-12", endsOn: "2027-06-19" });
    expect(days(snacks.id)).toEqual(["2027-06-07", "2027-06-10"]);
    // Done after the move, so it stays where it was then.
    expect(days(train.id)).toEqual(["2027-05-11", "2027-05-18"]);
    expect(latest().summary).toMatch(/^Undid: Moved Beach trip/);
  });

  it("catches up a task that turns out not to be done", () => {
    const { plan, train } = beachTrip();
    repo.completeChore(t.db, sam, tz, train.id);
    const done = latest();
    updatePlan(t.db, alex, tz, plan.id, { eventOn: "2027-06-22" });
    undo(t.db, alex, tz, done.id);
    expect(days(train.id)).toEqual(["2027-05-11", "2027-05-18"]);
    // One line, though it changed the task twice.
    expect(latest().summary).toBe('Undid: Sam did "Book the train" for 2 points');
    expect(history()[1]?.summary).toMatch(/^Moved Beach trip/);
  });

  it("never moves a finished task when something else about it changes", () => {
    const { plan, train } = beachTrip();
    repo.completeChore(t.db, sam, tz, train.id);
    updatePlan(t.db, alex, tz, plan.id, { eventOn: "2027-06-22" });
    repo.updateChore(t.db, alex, tz, train.id, { title: "Book the early train" });
    expect(days(train.id)).toEqual(["2027-05-01", "2027-05-08"]);
    undoLatest();
    expect(days(train.id)).toEqual(["2027-05-01", "2027-05-08"]);
  });

  it("leaves the tasks alone when only the last day or the name changes", () => {
    const { plan, unpack } = beachTrip();
    updatePlan(t.db, alex, tz, plan.id, { endsOn: "2027-06-21" });
    expect(latest().summary).toBe("Beach trip is now June 12 to June 21, 2027");
    expect(updatePlan(t.db, alex, tz, plan.id, { endsOn: null }).endsOn).toBe("2027-06-12");
    updatePlan(t.db, alex, tz, plan.id, { title: "Lake trip" });
    expect(latest().summary).toBe("Renamed the plan Beach trip to Lake trip");
    expect(days(unpack.id)).toEqual(["2027-06-20", "2027-06-20"]);
    undoLatest();
    expect(listPlans(t.db)[0]?.title).toBe("Beach trip");
  });
});

describe("undoing and removing a whole plan", () => {
  it("shows a plan and its tasks as one line, with one undo", () => {
    const before = history().length;
    beachTrip();
    expect(history()).toHaveLength(before + 1);
    expect(latest()).toMatchObject({
      summary: "Made the plan Beach trip with 4 tasks",
      undoable: true,
      removesPlan: { tasks: 4, done: 0 },
    });
    undoLatest();
    expect(listPlans(t.db)).toEqual([]);
    expect(chores()).toEqual([]);
    expect(history()).toHaveLength(before + 2);
    expect(history()[1]?.undone).toBe(true);
  });

  it("brings the plan and its tasks back by undoing the undo", () => {
    const { plan, snacks } = beachTrip();
    undoLatest();
    undoLatest();
    expect(listPlans(t.db)).toMatchObject([{ id: plan.id, tasks: 4 }]);
    expect(chores().every((c) => c.plan?.id === plan.id)).toBe(true);
    expect(days(snacks.id)).toEqual(["2027-06-07", "2027-06-10"]);
  });

  it("still undoes after a task changed, and the points stay", () => {
    const { plan, train, snacks } = beachTrip();
    const made = latest();
    repo.completeChore(t.db, sam, tz, train.id);
    repo.updateChore(t.db, alex, tz, snacks.id, { title: "Pack snacks and water" });
    const points = repo.pointBalances(t.db);
    expect(points).not.toEqual([]);
    const entry = history().find((h) => h.id === made.id);
    expect(entry).toMatchObject({ undoable: true, removesPlan: { tasks: 4, done: 1 } });
    expect(removePlanQuestion(entry?.removesPlan ?? { tasks: 0, done: 0 }, true)).toBe(
      "Remove the plan and its 4 tasks? 1 is done. The points stay.",
    );
    undo(t.db, alex, tz, made.id);
    expect(chores()).toEqual([]);
    expect(repo.pointBalances(t.db)).toEqual(points);

    undoLatest();
    expect(listPlans(t.db)).toMatchObject([{ id: plan.id, tasks: 4, done: 1 }]);
    expect(titles(chores())).toContain("Pack snacks and water");
  });

  it("removes a plan with its tasks, and undo brings back only those", async () => {
    const { plan, unpack } = beachTrip();
    repo.archiveChore(t.db, alex, tz, unpack.id);
    const res = await t.request(t.alex, `/api/plans/${plan.id}`, "DELETE");
    expect(res.status).toBe(204);
    expect(latest().summary).toBe("Removed the plan Beach trip with 3 tasks");
    expect(chores()).toEqual([]);
    undoLatest();
    expect(titles(chores()).sort()).toEqual([
      "Book the train",
      "Pack snacks",
      "Renew the parking pass",
    ]);
  });

  it("lets a task come back on its own while its plan is gone", () => {
    const { plan, unpack } = beachTrip();
    repo.archiveChore(t.db, alex, tz, unpack.id);
    const removal = latest();
    undo(t.db, alex, tz, history().find((h) => h.summary.startsWith("Made"))?.id ?? 0);
    const gone = latest();
    undo(t.db, alex, tz, removal.id);
    expect(chores()).toMatchObject([{ title: "Unpack", plan: null, dueOn: "2027-06-20" }]);
    undo(t.db, alex, tz, gone.id);
    expect(listPlans(t.db)).toMatchObject([{ id: plan.id, tasks: 4 }]);
  });

  it("saves nothing at all if one task can't be saved", () => {
    const before = history().length;
    const make = () =>
      createPlan(t.db, alex, tz, {
        title: "Lake trip",
        kind: "trip",
        eventOn: "2027-07-01",
        tasks: [{ title: "Book it" }, { title: "The password: hunter2" }],
      });
    expect(make).toThrow(NeverStoreError);
    expect(() =>
      updatePlan(t.db, alex, tz, beachTrip().plan.id, { title: "Password: hunter2" }),
    ).toThrow(NeverStoreError);
    expect(listPlans(t.db)).toHaveLength(1);
    expect(history()).toHaveLength(before + 1);
  });

  it("checks a plan's days", async () => {
    const make = (body: object) =>
      t.request(t.alex, "/api/plans", "POST", { title: "Visit", kind: "visitors", ...body });
    expect((await make({ eventOn: "2027-06-31" })).status).toBe(400);
    expect((await make({ eventOn: "2027-06-10", endsOn: "2027-06-09" })).status).toBe(400);
    const plan = await t.json<Plan>(make({ eventOn: "2027-06-10" }));
    expect(plan).toMatchObject({ endsOn: "2027-06-10", closedAt: null, tasks: 0, done: 0 });
    expect(latest().summary).toBe("Made the plan Visit");
  });
});

describe("a batch of other changes", () => {
  /** Finish one task and push two others back, as one action (issue 200 does this). */
  function finishLate() {
    const { train, pass, snacks } = beachTrip();
    repo.inBatch(t.db, () => {
      repo.completeChore(t.db, sam, tz, train.id);
      repo.updateChore(t.db, sam, tz, pass.id, { dueOn: "2027-05-23" });
      repo.updateChore(t.db, sam, tz, snacks.id, { dueOffset: -1 });
    });
    return { train, pass, snacks };
  }

  it("shows as its first change, and one undo takes it all back", () => {
    const { train, pass, snacks } = finishLate();
    expect(latest()).toMatchObject({
      summary: 'Sam did "Book the train" for 2 points',
      undoable: true,
      removesPlan: null,
    });
    undoLatest();
    expect(repo.getChore(t.db, train.id, tz, null).lastDoneAt).toBeNull();
    expect(days(pass.id)).toEqual(["2027-05-13", "2027-05-20"]);
    expect(repo.getChore(t.db, snacks.id, tz, null).plan?.dueOffset).toBe(-2);
    expect(repo.pointBalances(t.db)).toEqual([]);
    expect(latest()).toMatchObject({ undoable: false });
    expect(history()[1]?.undone).toBe(true);
  });

  it("can't be undone once anything in it changed again", () => {
    const { snacks } = finishLate();
    const batch = latest();
    repo.updateChore(t.db, alex, tz, snacks.id, { energy: "low" });
    expect(history().find((h) => h.id === batch.id)?.undoable).toBe(false);
    expect(() => undo(t.db, alex, tz, batch.id)).toThrow("changed again");
  });

  it("is undone as a whole, never by one entry inside it", () => {
    const { snacks } = finishLate();
    const thing = { entity: "chore", id: snacks.id };
    const inside = repo.listHistory(t.db, 10, null, { thing })[0] as HistoryEntry;
    expect(() => undo(t.db, alex, tz, inside.id)).toThrow("part of a bigger change");
  });

  it("is found by a filter that matches anything in it", () => {
    beachTrip();
    const search = (words: string) => repo.listHistory(t.db, 10, null, { search: words });
    expect(search("parking pass").map((h) => h.summary)).toEqual([
      "Made the plan Beach trip with 4 tasks",
    ]);
    expect(repo.listHistory(t.db, 10, null, { entities: ["plan"] })).toHaveLength(1);
    expect(search("submarine")).toEqual([]);
  });
});

describe("where a plan's tasks show", () => {
  const card = (ymd: string, user = t.alex) => planCards(t.db, user, tz, on(ymd))[0];

  it("puts up to 3 ready tasks on the card, for this person or for anyone", () => {
    const { plan, train, pass } = beachTrip();
    expect(titles(card("2027-05-14")?.ready ?? [])).toEqual([
      "Book the train",
      "Renew the parking pass",
    ]);
    repo.updateChore(t.db, alex, tz, pass.id, { assigneeId: t.sam.id });
    expect(titles(card("2027-05-14")?.ready ?? [])).toEqual(["Book the train"]);
    expect(titles(card("2027-05-14", t.sam)?.ready ?? [])).toHaveLength(2);
    for (const title of ["Call the hotel", "Find the map", "Air the tent"]) {
      repo.createChore(t.db, alex, tz, {
        title,
        areaId: null,
        assigneeId: null,
        cadence: "once",
        planId: plan.id,
        dueOffset: -28,
      });
    }
    // Soonest due first, then by name.
    expect(card("2027-05-14")).toMatchObject({ more: 1 });
    expect(titles(card("2027-05-14")?.ready ?? [])).toEqual([
      "Book the train",
      "Air the tent",
      "Call the hotel",
    ]);
    repo.completeChore(t.db, sam, tz, train.id);
    expect(card("2027-05-14")).toMatchObject({ more: 0, plan: { tasks: 7, done: 1 } });
  });

  it("hides the card while nothing is ready and the event is over a week away", () => {
    const { plan, train, pass, snacks, unpack } = beachTrip();
    for (const c of [train, pass]) repo.completeChore(t.db, sam, tz, c.id);
    expect(card("2027-06-04")).toBeUndefined();
    expect(card("2027-06-05")).toMatchObject({ plan: { id: plan.id }, ready: [] });
    for (const c of [snacks, unpack]) repo.completeChore(t.db, sam, tz, c.id);
    expect(card("2027-06-19")).toMatchObject({ ready: [] });
    expect(card("2027-06-20")).toBeUndefined();
  });

  it("stays out of Yours tonight, the minimum and the Chores list", async () => {
    vi.setSystemTime(on("2027-05-14"));
    const { plan, train } = beachTrip();
    repo.updateChore(t.db, alex, tz, train.id, {
      assigneeId: t.alex.id,
      tagIds: [minimumId(t.db)],
    });
    const summary = await t.json<Summary>(t.request(t.alex, "/api/summary"));
    expect(summary.dueForMe).toEqual([]);
    expect(summary.minimum).toEqual({ total: 0, done: 0 });
    expect(summary.plans).toMatchObject([{ plan: { title: "Beach trip" } }]);

    const list = (patch: Partial<typeof DEFAULT_VIEW>) =>
      viewChores(chores(), { ...DEFAULT_VIEW, ...patch }, t.alex.id, () => undefined);
    expect(list({})).toEqual([]);
    expect(list({ plan: "all" })).toHaveLength(4);
    expect(list({ plan: plan.id })).toHaveLength(4);
    expect(list({ plan: plan.id + 1 })).toEqual([]);
  });

  it("is taken from the card, and never shows under Up for grabs on Summary", async () => {
    vi.setSystemTime(on("2027-05-14"));
    const { train } = beachTrip();
    const summary = (user = t.alex) => t.json<Summary>(t.request(user, "/api/summary"));
    expect((await summary()).upForGrabs).toEqual([]);
    // The Family page lists them with the other tasks nobody has.
    expect(titles(upForGrabs(chores()))).toEqual(["Book the train", "Renew the parking pass"]);

    const res = await t.request(t.sam, `/api/chores/${train.id}/take`, "POST");
    expect(res.status).toBe(200);
    expect(repo.getChore(t.db, train.id, tz, null)).toMatchObject({
      assigneeId: t.sam.id,
      dueOn: "2027-05-08",
      plan: { dueOffset: -35 },
    });
    expect(titles((await summary()).plans[0]?.ready ?? [])).toEqual(["Renew the parking pass"]);
    expect((await summary(t.sam)).plans[0]?.ready).toHaveLength(2);
  });

  it("still counts in the nudge and on the Family page", async () => {
    const { train } = beachTrip();
    repo.updateChore(t.db, alex, tz, train.id, { assigneeId: t.alex.id });
    t.db.exec(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at)
       VALUES (${t.alex.id}, 'https://push.example/alex', 'k', 'a', 'x')`,
    );
    // 8 p.m. in Los Angeles on May 6, two days before the train is due.
    const night = new Date("2027-05-07T03:05:00Z");
    const jobs = nudgeJobs(t.db, t.notifier, tz);
    await tick(jobs, { db: t.db, timezone: tz, now: new Date("2027-05-07T02:00:00Z") });
    await tick(jobs, { db: t.db, timezone: tz, now: night });
    expect(t.notifier.sent.map((s) => s.message.body)).toEqual(["Book the train."]);

    const plates = tonight(
      repo.listChores(t.db, tz, t.alex.id, night),
      [t.alex.id, t.sam.id],
      () => false,
    );
    expect(titles(plates[0]?.due ?? [])).toEqual(["Book the train"]);
  });

  it("tells the chat which plan a task is in", async () => {
    beachTrip();
    const tool = codyTools({
      db: t.db,
      timezone: tz,
      notifier: t.notifier,
      calendar: {} as Calendar,
      user: t.alex,
    }).find((x) => x.name === "list_chores");
    const result = (await tool?.handler({ include_finished: false } as never, {})) as {
      content: Array<{ text: string }>;
    };
    const listed = JSON.parse(result.content[0]?.text ?? "[]") as Array<{ plan: string | null }>;
    expect(listed.map((c) => c.plan)).toEqual(Array(4).fill("Beach trip"));
  });
});

describe("the words", () => {
  it("says how far a task is from the event", () => {
    expect([-42, -14, -10, -7, -1, 0, 1, 8, 21].map(offsetLabel)).toEqual([
      "6 weeks before",
      "2 weeks before",
      "10 days before",
      "7 days before",
      "1 day before",
      "On the day",
      "1 day after",
      "8 days after",
      "3 weeks after",
    ]);
  });

  it("counts down to the event", () => {
    const trip = { eventOn: "2027-06-12", endsOn: "2027-06-19" };
    const at = (day: string) => daysLeftLabel(trip, day);
    expect(at("2027-05-22")).toBe("21 days left");
    expect(at("2027-06-11")).toBe("Tomorrow");
    expect(at("2027-06-12")).toBe("Today");
    expect(at("2027-06-19")).toBe("On now");
    expect(at("2027-06-20")).toBe("Over");
    expect(planDates(trip)).toBe("June 12 to June 19, 2027");
    expect(planDates({ eventOn: "2027-12-30", endsOn: "2028-01-02" })).toBe(
      "December 30, 2027 to January 2, 2028",
    );
  });

  it("asks before a plan goes", () => {
    const ask = (tasks: number, done: number) => removePlanQuestion({ tasks, done }, true);
    expect(ask(12, 0)).toBe("Remove the plan and its 12 tasks?");
    expect(ask(12, 3)).toBe("Remove the plan and its 12 tasks? 3 are done. The points stay.");
    expect(ask(2, 2)).toBe(
      "Remove the plan and its 2 tasks? All of them are done. The points stay.",
    );
    expect(ask(1, 0)).toBe("Remove the plan and its task?");
    expect(ask(0, 0)).toBe("Remove the plan? It has no tasks.");
  });
});

describe("the migration", () => {
  const index = MIGRATIONS.findIndex(
    (m) => typeof m === "string" && m.includes("CREATE TABLE plans"),
  );
  type Row = Record<string, unknown>;

  it("leaves every chore and history entry as it was", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, index);
    db.exec(`
      INSERT INTO users (id, name, created_at) VALUES (1, 'Alex', 'x'), (2, 'Sam', 'x');
      INSERT INTO chores (id, title, assignee_id, cadence, created_at, starts_on, due_on, archived)
        VALUES (1, 'Fix the shelf', 1, 'once', '2027-03-02T20:00:00.000Z', NULL, NULL, 0),
               (2, 'Buy sunscreen', NULL, 'once', '2027-03-02T20:00:00.000Z', '2027-03-10', '2027-03-20', 0),
               (3, 'Feed the fish', 2, 'daily', '2027-03-02T20:00:00.000Z', NULL, NULL, 0),
               (4, 'Removed one', 1, 'once', '2027-03-02T20:00:00.000Z', NULL, NULL, 1);
      INSERT INTO completions (id, chore_id, user_id, done_at) VALUES (1, 3, 2, '2027-03-05T20:00:00.000Z');
      INSERT INTO points (id, user_id, amount, reason, completion_id, created_at)
        VALUES (1, 2, 2, 'bounty', 1, '2027-03-05T20:00:00.000Z');
      INSERT INTO history (id, at, actor_id, via, entity, entity_id, action, summary, before, after, undone_by)
        VALUES (1, 'x', 1, 'app', 'chore', 2, 'update', 'Changed "Buy sunscreen"',
                '{"title":"Buy lotion","areaId":null,"assigneeId":null,"cadence":"once","startsOn":null,"endsOn":null,"seasonFrom":null,"seasonTo":null,"dueOn":"2027-03-18","tags":[],"firstStep":null,"typedEstimateMinutes":null}',
                '{"title":"Buy sunscreen","tags":[]}', NULL),
               (2, 'x', 2, 'app', 'chore', 3, 'complete', 'Sam did "Feed the fish"', NULL, '{"completionId":1}', NULL);
    `);
    const all = (table: string) => db.prepare(`SELECT * FROM ${table} ORDER BY id`).all() as Row[];
    const [oldChores, oldHistory] = [all("chores"), all("history")];
    const others = ["users", "completions", "points"].map(all);

    migrate(db);

    // Later migrations add columns of their own, and none of these came from Cody.
    const made = { made_from: null, made_by: null, made_guess: null };
    const rounds = { who_does: "owner", turns_at: null, moved_to: null, moved_at: null };
    const added = { plan_id: null, due_offset: null, show_days: null, ...made, ...rounds };
    expect(all("chores")).toEqual(
      oldChores.map((row) => ({ ...row, ...added, checked_at: null, checked_by: null })),
    );
    expect(all("history")).toEqual(oldHistory.map((row) => ({ ...row, batch_id: null })));
    expect(["users", "completions", "points"].map(all)).toEqual(others);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);

    // An entry from before plans still undoes, and the old tasks can join one.
    const actor: repo.Actor = { userId: 1, via: "app" };
    undo(db, actor, tz, 1);
    expect(repo.getChore(db, 2, tz, 1)).toMatchObject({ title: "Buy lotion", dueOn: "2027-03-18" });
    const { plan } = createPlan(db, actor, tz, {
      title: "Picnic",
      kind: "other",
      eventOn: "2027-04-01",
    });
    expect(repo.updateChore(db, actor, tz, 1, { planId: plan.id }).dueOn).toBe("2027-04-01");
    db.close();
  });

  it("keeps a repeating chore, or a task with no due day, out of a plan", () => {
    const { plan } = beachTrip();
    const put = (values: string) =>
      t.db.exec(`INSERT INTO chores (title, cadence, created_at, plan_id, show_days, due_on)
                 VALUES ('Bad', ${values})`);
    expect(() => put(`'daily', 'x', ${plan.id}, 7, NULL`)).toThrow("CHECK");
    expect(() => put(`'once', 'x', ${plan.id}, 7, NULL`)).toThrow("CHECK");
    expect(() => put("'once', 'x', NULL, 7, '2027-06-01'")).toThrow("CHECK");
  });
});
