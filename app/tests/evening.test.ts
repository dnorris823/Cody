import { beforeEach, describe, expect, it } from "vitest";
import { nudgeJobs, nudgeMessage } from "../server/evening.ts";
import * as repo from "../server/repo.ts";
import { tick } from "../server/scheduler.ts";
import { ALWAYS } from "../shared/choreDates.ts";
import type { Chore, Summary, Timer } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";
import { pointsWorth } from "./pointsFixture.ts";
import { MINIMUM, minimumId } from "./tagFixture.ts";

const tz = "America/Los_Angeles";
let t: ReturnType<typeof makeApp>;

beforeEach(() => {
  t = makeApp();
});

const chore = (title: string, minimum = false): Chore => ({
  id: 1,
  title,
  areaId: null,
  assigneeId: null,
  effectiveAssigneeId: 1,
  cadence: "daily",
  everyDays: null,
  weekday: null,
  ...ALWAYS,
  closed: null,
  flexible: false,
  tags: minimum ? [MINIMUM] : [],
  energy: "medium",
  firstStep: null,
  steps: [],
  lastDoneAt: null,
  lastDoneBy: null,
  due: true,
  freshness: "due",
  createdAt: "2026-03-01T18:00:00Z",
  points: pointsWorth(),
  estimateMinutes: null,
  estimateSource: null,
  typedEstimateMinutes: null,
  plan: null,
  handoff: null,
  made: null,
  waiting: false,
  whoDoes: "owner",
  turnOrder: [],
  movedTo: null,
  movedFrom: null,
  waitsFor: [],
  holdsUp: [],
});

async function addChore(title: string, assigneeId: number, minimum = false) {
  return t.json<Chore>(
    // Each person adds their own chore, so no assignment notice muddies the count.
    t.request(assigneeId === t.sam.id ? t.sam : t.alex, "/api/chores", "POST", {
      title,
      areaId: null,
      assigneeId,
      cadence: "daily",
      tagIds: minimum ? [minimumId(t.db)] : [],
    }),
  );
}

describe("the minimum evening", () => {
  it("puts minimum chores first and counts them", async () => {
    await addChore("Wipe the counters", t.alex.id);
    const bottles = await addChore("Wash bottles", t.alex.id, true);
    let summary = await t.json<Summary>(t.request(t.alex, "/api/summary"));
    expect(summary.dueForMe.map((c) => c.title)).toEqual(["Wash bottles", "Wipe the counters"]);
    expect(summary.minimum).toEqual({ total: 1, done: 0 });

    await t.request(t.alex, `/api/chores/${bottles.id}/done`, "POST");
    summary = await t.json<Summary>(t.request(t.alex, "/api/summary"));
    expect(summary.minimum).toEqual({ total: 1, done: 1 });
  });

  it("can be switched on and off for a chore, and says so in history", async () => {
    const c = await addChore("Run the dishwasher", t.alex.id);
    const on = await t.json<Chore>(
      t.request(t.alex, `/api/chores/${c.id}`, "PATCH", { tagIds: [minimumId(t.db)] }),
    );
    expect(on.tags.map((x) => x.name)).toEqual(["Minimum"]);
    const history = repo.listHistory(t.db, 1);
    expect(history[0]?.summary).toBe('"Run the dishwasher" is now tagged Minimum');
  });
});

describe("the evening nudge", () => {
  it("leads with the minimum when there is one", () => {
    expect(nudgeMessage([chore("Wash bottles", true), chore("Fold laundry")])).toMatchObject({
      title: "Tonight's minimum",
      body: "Wash bottles. The other 1 can wait if tonight is hard.",
    });
  });

  it("lists up to three chores otherwise", () => {
    const due = ["Dishes", "Counters", "Floors", "Trash"].map((n) => chore(n));
    expect(nudgeMessage(due)).toMatchObject({
      title: "4 things tonight",
      body: "Dishes, Counters, Floors and 1 more.",
    });
  });

  it("says nothing when nothing is due", () => {
    expect(nudgeMessage([])).toBeNull();
  });

  it("runs at each person's own nudge time", async () => {
    await t.request(t.alex, "/api/push/subscriptions", "POST", {
      endpoint: "https://push.example.com/alex",
      keys: { p256dh: "k", auth: "a" },
    });
    await t.request(t.sam, "/api/push/subscriptions", "POST", {
      endpoint: "https://push.example.com/sam",
      keys: { p256dh: "k", auth: "a" },
    });
    await t.request(t.sam, "/api/settings/nudgeTime", "PUT", { scope: "mine", value: "21:00" });
    await addChore("Dishes", t.alex.id);
    await addChore("Bottles", t.sam.id);

    const jobs = () => nudgeJobs(t.db, t.notifier, tz);
    // Register at noon, then tick at 8:15 p.m. and 9:15 p.m. local time.
    await tick(jobs(), { db: t.db, now: new Date("2026-01-15T20:00:00Z"), timezone: tz });
    await tick(jobs(), { db: t.db, now: new Date("2026-01-16T04:15:00Z"), timezone: tz });
    expect(t.notifier.sent.map((s) => s.endpoint)).toEqual(["https://push.example.com/alex"]);
    await tick(jobs(), { db: t.db, now: new Date("2026-01-16T05:15:00Z"), timezone: tz });
    expect(t.notifier.sent.map((s) => s.endpoint)).toEqual([
      "https://push.example.com/alex",
      "https://push.example.com/sam",
    ]);
  });

  it("stays quiet for someone who turned the nudge off", async () => {
    await t.request(t.alex, "/api/push/subscriptions", "POST", {
      endpoint: "https://push.example.com/alex",
      keys: { p256dh: "k", auth: "a" },
    });
    await t.request(t.alex, "/api/settings/eveningNudge", "PUT", { scope: "mine", value: false });
    await addChore("Dishes", t.alex.id);
    const jobs = () => nudgeJobs(t.db, t.notifier, tz);
    await tick(jobs(), { db: t.db, now: new Date("2026-01-15T20:00:00Z"), timezone: tz });
    await tick(jobs(), { db: t.db, now: new Date("2026-01-16T04:15:00Z"), timezone: tz });
    expect(t.notifier.sent).toEqual([]);
  });
});

describe("the shared tidy timer", () => {
  it("starts once, tells the others, and stops early", async () => {
    await t.request(t.sam, "/api/push/subscriptions", "POST", {
      endpoint: "https://push.example.com/sam",
      keys: { p256dh: "k", auth: "a" },
    });
    const first = await t.json<Timer>(t.request(t.alex, "/api/timer", "POST", { minutes: 15 }));
    const second = await t.json<Timer>(t.request(t.sam, "/api/timer", "POST", { minutes: 15 }));
    expect(second.id).toBe(first.id);
    await t.settle();
    expect(t.notifier.sent).toHaveLength(1);
    expect(t.notifier.sent[0]?.message.title).toBe("Alex started a 15-minute tidy");

    const stopped = await t.json<Timer>(t.request(t.sam, "/api/timer/stop", "POST"));
    expect(stopped.stoppedAt).not.toBeNull();
    const history = repo.listHistory(t.db, 2).map((h) => h.summary);
    expect(history).toEqual(["Sam stopped the tidy early", "Alex started a 15-minute tidy"]);
  });

  it("refuses a silly length", async () => {
    const res = await t.request(t.alex, "/api/timer", "POST", { minutes: 600 });
    expect(res.status).toBe(400);
  });
});
