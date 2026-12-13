// Closing a plan once its event is over (issue 204): the question, keeping and
// dropping what is left, plans that close themselves, and undo. Invented people, plans
// and tasks only.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { briefPrompt } from "../server/briefs.ts";
import { ANSWER_DAYS, closePlan, closePlansJob } from "../server/closePlans.ts";
import { nudgeJobs } from "../server/evening.ts";
import { allJobs } from "../server/jobs.ts";
import { archivePlan, createPlan, getPlan, planCards, updatePlan } from "../server/plans.ts";
import { changesForTemplate, saveAsTemplate } from "../server/planTemplates.ts";
import * as repo from "../server/repo.ts";
import { tick } from "../server/scheduler.ts";
import { undo } from "../server/undo.ts";
import { tonight } from "../shared/load.ts";
import { leftoversLabel, overLabel } from "../shared/plans.ts";
import { upForGrabs } from "../shared/tasks.ts";
import type { Chore, Plan } from "../shared/types.ts";
import { isLate, stateClass } from "../src/lib/late.ts";
import { on, titles, tz, waitsFixture } from "./waitsFixture.ts";

let f: ReturnType<typeof waitsFixture>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: on("2027-06-01") });
  f = waitsFixture();
});
afterEach(() => {
  vi.useRealTimers();
});

/** A long weekend from June 11 to 13, 2027. Nobody has the first two tasks. */
function cabinTrip() {
  const { plan, tasks } = createPlan(f.t.db, f.alex, tz, {
    title: "Cabin trip",
    kind: "trip",
    eventOn: "2027-06-11",
    endsOn: "2027-06-13",
    tasks: [
      { title: "Rent the kayak", dueOffset: -7 },
      { title: "Print the map", dueOn: "2027-06-09" },
      { title: "Pack the games", dueOffset: -1, assigneeId: f.t.sam.id },
    ],
  });
  const [kayak, map, games] = tasks as [Chore, Chore, Chore];
  return { plan, kayak: kayak.id, map: map.id, games: games.id };
}

/** Run the job as the server does, 15 minutes after it first saw it. */
async function runJob(day: string) {
  vi.setSystemTime(on(day));
  closePlansJob.run({ db: f.t.db, timezone: tz, now: on(day) });
}
const card = (user = f.t.alex) => planCards(f.t.db, user, tz)[0];
const plan = (id: number) => getPlan(f.t.db, id);
const all = () => f.chores();
const close = (id: number, keep: number[] = [], who = f.t.alex) =>
  f.t.request(who, `/api/plans/${id}/close`, "POST", { keep });

describe("the day after the event", () => {
  it("asks everyone about what is left", () => {
    const { plan: trip, map } = cabinTrip();
    vi.setSystemTime(on("2027-06-13"));
    expect(card()).toMatchObject({ over: false });
    f.done(map);
    vi.setSystemTime(on("2027-06-14"));
    // Sam has the games, and Alex is asked about them too.
    for (const user of [f.t.alex, f.t.sam]) {
      expect(card(user)).toMatchObject({ over: true, ready: [], more: 0, plan: { id: trip.id } });
    }
    expect(overLabel(plan(trip.id))).toBe("The trip is over. 2 tasks are left.");
  });

  it("stops showing them as late, and takes them out of every list of what is ready", async () => {
    const { t } = f;
    const { games, kayak } = cabinTrip();
    const person = { user: t.sam, people: [t.alex, t.sam], days: [] };
    const weekly = (today: string) =>
      briefPrompt(t.db, tz, "weekly", { ...person, today }, new Date());

    vi.setSystemTime(on("2027-06-13"));
    const before = f.get(games);
    expect(isLate(before, "2027-06-13")).toBe(true);
    expect(before.points.lines).toContainEqual(expect.objectContaining({ kind: "rescue" }));
    expect(weekly("2027-06-13")).toContain("Pack the games");
    expect(repo.choresByDay(t.db, tz, "2027-06-13", 1, null).days[0]?.chores).toHaveLength(3);

    vi.setSystemTime(on("2027-06-14"));
    const after = f.get(games);
    expect(after).toMatchObject({ due: false, waiting: false });
    expect(stateClass(after, "2027-06-14")).toBe("later");
    expect(after.points.lines.map((l) => l.kind)).not.toContain("rescue");
    expect(upForGrabs(all())).toEqual([]);
    expect(tonight(all(), [t.alex.id, t.sam.id], () => false).flatMap((p) => p.due)).toEqual([]);
    expect(weekly("2027-06-14")).not.toContain("Pack the games");
    expect(repo.choresByDay(t.db, tz, "2027-06-14", 1, null).days[0]?.chores).toEqual([]);

    // Someone can still say it got done, and it pays with no rescue points.
    expect(f.done(kayak).pointsLines.map((l) => l.kind)).not.toContain("rescue");
  });

  it("leaves them out of the nudge", async () => {
    const { t } = f;
    cabinTrip();
    for (const { id } of [t.alex, t.sam]) {
      t.db.exec(
        `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at)
         VALUES (${id}, 'https://push.example/${id}', 'k', 'a', 'x')`,
      );
    }
    const night = async (day: string) => {
      t.notifier.sent.length = 0;
      const now = new Date(Date.parse(`${day}T03:05:00Z`) + 86_400_000);
      vi.setSystemTime(now);
      await tick(nudgeJobs(t.db, t.notifier, tz), { db: t.db, timezone: tz, now });
      return t.notifier.sent.length;
    };
    await night("2027-06-12");
    expect(await night("2027-06-13")).toBe(2);
    expect(await night("2027-06-14")).toBe(0);
  });

  it("still names a task that is due after the event, until its own day", () => {
    const { t, alex } = f;
    const { plan: trip } = cabinTrip();
    const unpack = repo.createChore(t.db, alex, tz, {
      title: "Unpack",
      areaId: null,
      assigneeId: null,
      cadence: "once",
      planId: trip.id,
      dueOffset: 4,
      showDays: 1,
    }).id;
    vi.setSystemTime(on("2027-06-15"));
    expect(f.get(unpack).due).toBe(true);
    expect(card()).toMatchObject({ over: true, ready: [{ id: unpack }] });
    vi.setSystemTime(on("2027-06-16"));
    expect(f.get(unpack).due).toBe(false);
    expect(card()?.ready).toEqual([]);
  });

  it("words what is left for each kind of event", () => {
    const say = (kind: Plan["kind"], tasks: number, done: number) =>
      overLabel({ title: "Robin's recital", kind, tasks, done });
    expect(say("trip", 3, 0)).toBe("The trip is over. 3 tasks are left.");
    expect(say("visitors", 3, 2)).toBe("The visit is over. 1 task is left.");
    expect(say("other", 3, 3)).toBe("Robin's recital is over. Everything is done.");
    expect(say("school", 0, 0)).toBe("Robin's recital is over.");
    expect(leftoversLabel(0, 0)).toBeNull();
    expect(leftoversLabel(0, 2)).toBe("kept 2 tasks");
    expect(leftoversLabel(1, 0)).toBe("dropped 1 task");
    expect(leftoversLabel(3, 1)).toBe("dropped 3 tasks and kept 1");
  });
});

describe("closing a plan", () => {
  it("keeps what someone wants to keep, and drops the rest", async () => {
    const { plan: trip, kayak, map, games } = cabinTrip();
    f.done(map);
    vi.setSystemTime(on("2027-06-15"));
    expect((await close(trip.id, [games])).status).toBe(200);

    // It goes on by itself, with nothing due, and no days against it yet.
    const kept = f.get(games);
    expect(kept).toMatchObject({ plan: null, dueOn: null, startsOn: "2027-06-15", due: true });
    expect(kept.effectiveAssigneeId).toBe(f.t.sam.id);
    expect(isLate(kept, "2027-06-15")).toBe(false);
    expect(() => f.get(kayak)).toThrow(repo.NotFoundError);
    expect(plan(trip.id)).toMatchObject({ tasks: 1, done: 1, closedAt: expect.any(String) });
    expect(card()).toBeUndefined();
    expect(f.latest()).toMatchObject({
      summary: "Closed Cabin trip, dropped 1 task and kept 1",
      dropped: ["Rent the kayak"],
      undoable: true,
      actorId: f.t.alex.id,
    });
  });

  it("is settled by the first person to close it", async () => {
    const { plan: trip } = cabinTrip();
    vi.setSystemTime(on("2027-06-14"));
    await close(trip.id, [], f.t.sam);
    const entries = f.history().length;
    const second = await close(trip.id);
    expect(second.status).toBe(409);
    expect(await f.t.json(second)).toEqual({ error: "Sam already closed Cabin trip." });
    expect(f.history()).toHaveLength(entries);
  });

  it("waits until the event is over, so a plan that just moved keeps its tasks", async () => {
    const { plan: trip } = cabinTrip();
    vi.setSystemTime(on("2027-06-13"));
    const res = await close(trip.id);
    expect(res.status).toBe(409);
    expect(await f.t.json(res)).toEqual({ error: "Cabin trip isn't over yet." });
    expect(all()).toHaveLength(3);
  });

  it("ignores an answer about a task that is done or isn't in the plan", async () => {
    const { plan: trip, kayak, map, games } = cabinTrip();
    const other = f.add("Water the plants", { dueOn: "2027-06-20" });
    vi.setSystemTime(on("2027-06-14"));
    f.done(map);
    await close(trip.id, [map, other, kayak]);
    expect(f.get(map).plan?.id).toBe(trip.id);
    expect(f.days(other)).toEqual([null, "2027-06-20"]);
    expect(titles(all()).sort()).toEqual(["Print the map", "Rent the kayak", "Water the plants"]);
    expect(() => f.get(games)).toThrow();
  });

  it("leaves nothing outside the plan waiting for good", async () => {
    const { plan: trip, kayak, games } = cabinTrip();
    const dry = f.add("Dry the paddles");
    const chess = f.add("Find the lost chess piece", { cadence: "weekly" });
    f.wait(dry, kayak);
    f.wait(chess, games);
    f.wait(games, kayak);
    vi.setSystemTime(on("2027-06-14"));
    await close(trip.id, [games]);
    // The kayak is gone, so it holds nothing up, in the plan or outside it.
    expect(f.get(dry)).toMatchObject({ waiting: false, due: true });
    expect(f.get(games)).toMatchObject({ waiting: false, due: true });
    // The games stay a real task, so finishing them frees the last one.
    expect(f.get(chess).waiting).toBe(true);
    f.done(games);
    expect(f.get(chess)).toMatchObject({ waiting: false, due: true });
  });

  it("takes no new tasks and no changes", async () => {
    const { plan: trip } = cabinTrip();
    const other = f.add("Water the plants");
    vi.setSystemTime(on("2027-06-14"));
    await close(trip.id);
    const { t, alex } = f;
    expect(() => repo.updateChore(t.db, alex, tz, other, { planId: trip.id })).toThrow(
      "Cabin trip is closed",
    );
    const res = await t.request(t.alex, `/api/plans/${trip.id}`, "PATCH", { title: "Lake trip" });
    expect(res.status).toBe(409);
  });

  it("can still remove the plan, and bring it back closed", async () => {
    const { plan: trip, map } = cabinTrip();
    f.done(map);
    vi.setSystemTime(on("2027-06-14"));
    await close(trip.id);
    archivePlan(f.t.db, f.alex, tz, trip.id);
    f.undoLatest();
    expect(plan(trip.id)).toMatchObject({ tasks: 1, done: 1, closedAt: expect.any(String) });
  });

  it("offers the template with every task still in it", () => {
    const { t, alex } = f;
    const { plan: trip, games } = cabinTrip();
    saveAsTemplate(t.db, alex, tz, trip.id, { title: "Cabin" });
    vi.setSystemTime(on("2027-06-14"));
    const changes = () => changesForTemplate(t.db, alex, tz, trip.id).changes;
    expect(changes()).toEqual([]);
    closePlan(t.db, alex, tz, trip.id, [games]);
    // From then on they count as removed, so the sheet starts with those unticked.
    expect(changes().map((c) => c.action)).toEqual(["remove", "remove", "remove"]);
  });
});

describe("a plan that closes itself", () => {
  it("closes with no question once nothing is left", async () => {
    const { plan: trip, kayak, map, games } = cabinTrip();
    for (const id of [kayak, map, games]) f.done(id);
    await runJob("2027-06-13");
    expect(plan(trip.id).closedAt).toBeNull();
    vi.setSystemTime(on("2027-06-14"));
    expect(card()).toBeUndefined();
    await runJob("2027-06-14");
    expect(plan(trip.id)).toMatchObject({ tasks: 3, done: 3, closedAt: expect.any(String) });
    expect(f.latest()).toMatchObject({
      summary: "Closed Cabin trip, with nothing left to do",
      actorId: null,
      via: "cody",
      dropped: [],
    });
  });

  it("closes a plan that never had a task", async () => {
    const { plan: picnic } = createPlan(f.t.db, f.alex, tz, {
      title: "Picnic",
      kind: "other",
      eventOn: "2027-06-05",
    });
    await runJob("2027-06-06");
    expect(plan(picnic.id).closedAt).not.toBeNull();
  });

  it("drops what is left after 7 days with no answer, and says which tasks", async () => {
    const { plan: trip, map } = cabinTrip();
    f.done(map);
    // The question shows from June 14, so June 20 is its seventh day.
    await runJob("2027-06-20");
    expect(plan(trip.id).closedAt).toBeNull();
    expect(card()).toMatchObject({ over: true });
    await runJob("2027-06-21");
    expect(plan(trip.id).closedAt).not.toBeNull();
    expect(titles(all())).toEqual(["Print the map"]);
    expect(f.latest()).toMatchObject({
      summary: `Closed Cabin trip after ${ANSWER_DAYS} days with no answer and dropped 2 tasks`,
      dropped: ["Rent the kayak", "Pack the games"],
      undoable: true,
    });
  });

  it("catches up when Cody was off as the week ran out", async () => {
    const { t } = f;
    const { plan: trip } = cabinTrip();
    const jobs = () => allJobs(t.db, { notifier: t.notifier, timezone: tz, dataDir: "unused" });
    await tick(jobs(), { db: t.db, timezone: tz, now: new Date() });
    vi.setSystemTime(on("2027-07-20"));
    const ran = await tick(jobs(), { db: t.db, timezone: tz, now: new Date() });
    expect(ran).toContain("close-plans");
    expect(plan(trip.id).closedAt).not.toBeNull();
    const closedOnce = f.history().length;
    await tick(jobs(), { db: t.db, timezone: tz, now: new Date() });
    expect(f.history()).toHaveLength(closedOnce);
  });

  it("never drops a task before its own day", async () => {
    const { t, alex } = f;
    const { plan: trip } = cabinTrip();
    repo.createChore(t.db, alex, tz, {
      title: "Send the photos",
      areaId: null,
      assigneeId: null,
      cadence: "once",
      planId: trip.id,
      dueOn: "2027-06-30",
    });
    await runJob("2027-07-07");
    expect(plan(trip.id).closedAt).toBeNull();
    await runJob("2027-07-08");
    expect(plan(trip.id).closedAt).not.toBeNull();
  });
});

describe("undoing the close", () => {
  it("opens the plan again with the tasks it dropped and kept", async () => {
    const { plan: trip, kayak, map, games } = cabinTrip();
    const dry = f.add("Dry the paddles");
    f.wait(dry, kayak);
    f.done(map);
    vi.setSystemTime(on("2027-06-14"));
    const before = [kayak, map, games].map(f.get);
    await close(trip.id, [games]);
    f.undoLatest();
    expect(plan(trip.id)).toMatchObject({ closedAt: null, tasks: 3, done: 1 });
    expect([kayak, map, games].map(f.get)).toEqual(before);
    expect(f.get(dry).waiting).toBe(true);
    expect(card()).toMatchObject({ over: true });
    expect(f.latest().summary).toBe("Undid: Closed Cabin trip, dropped 1 task and kept 1");
    expect(f.history()[1]).toMatchObject({ undone: true });
  });

  it("works after the kept task changed, and leaves one that went elsewhere alone", async () => {
    const { t, alex } = f;
    const { plan: trip, kayak, map, games } = cabinTrip();
    vi.setSystemTime(on("2027-06-14"));
    await close(trip.id, [kayak, map, games]);
    const closed = f.latest();
    f.done(games);
    repo.updateChore(t.db, alex, tz, map, { cadence: "weekly" });
    repo.archiveChore(t.db, alex, tz, kayak);
    undo(t.db, alex, tz, closed.id);
    expect(plan(trip.id)).toMatchObject({ closedAt: null, tasks: 1, done: 1 });
    expect(f.get(games)).toMatchObject({ plan: { dueOffset: -1 }, dueOn: "2027-06-10" });
    expect(f.get(map)).toMatchObject({ plan: null, cadence: "weekly" });
    expect(() => f.get(kayak)).toThrow();
  });

  it("puts an exact date and a count of late days back", async () => {
    const { plan: trip, kayak, map } = cabinTrip();
    f.wait(map, kayak);
    vi.setSystemTime(on("2027-06-06"));
    f.done(kayak);
    // It moved 2 days with the kayak, up to the event.
    expect(f.days(map)).toEqual(["2027-06-04", "2027-06-11"]);
    vi.setSystemTime(on("2027-06-14"));
    await close(trip.id, [map]);
    expect(f.get(map).waitsFor[0]?.lateDays).toBe(0);
    f.undoLatest();
    expect(f.days(map)).toEqual(["2027-06-04", "2027-06-11"]);
    expect(f.get(map).plan?.dueOffset).toBeNull();
    expect(f.get(map).waitsFor[0]?.lateDays).toBe(2);
  });

  it("gives the question another week, so Cody doesn't close it again at once", async () => {
    const { plan: trip } = cabinTrip();
    await runJob("2027-06-21");
    vi.setSystemTime(on("2027-06-23"));
    f.undoLatest();
    expect(card()).toMatchObject({ over: true, plan: { tasks: 3 } });
    await runJob("2027-06-30");
    expect(plan(trip.id).closedAt).toBeNull();
    await runJob("2027-07-01");
    expect(plan(trip.id).closedAt).not.toBeNull();
  });

  it("leaves an unfinished task outside, if it comes back while the plan is closed", async () => {
    const { t, alex } = f;
    const { plan: trip, kayak, map, games } = cabinTrip();
    f.done(map);
    const done = f.latest();
    repo.archiveChore(t.db, alex, tz, kayak);
    const removed = f.latest();
    vi.setSystemTime(on("2027-06-14"));
    await close(trip.id);
    undo(t.db, alex, tz, done.id);
    undo(t.db, alex, tz, removed.id);
    for (const id of [map, kayak]) {
      expect(f.get(id)).toMatchObject({ plan: null, dueOn: null, due: true });
    }
    expect(() => f.get(games)).toThrow();
    expect(plan(trip.id)).toMatchObject({ tasks: 0, closedAt: expect.any(String) });
  });

  it("lets the event move to a new day afterwards, with its tasks", async () => {
    const { plan: trip, games } = cabinTrip();
    vi.setSystemTime(on("2027-06-14"));
    await close(trip.id);
    f.undoLatest();
    updatePlan(f.t.db, f.alex, tz, trip.id, { eventOn: "2027-07-02" });
    expect(f.days(games)).toEqual(["2027-06-24", "2027-07-01"]);
    // The map has an exact date, so it stays there and is late again.
    expect(card()).toMatchObject({ over: false, ready: [{ title: "Print the map" }] });
  });
});
