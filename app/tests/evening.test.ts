import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Calendar } from "../server/calendar.ts";
import { nudgeJobs, nudgeMessage } from "../server/evening.ts";
import * as repo from "../server/repo.ts";
import { tick } from "../server/scheduler.ts";
import { ALWAYS } from "../shared/choreDates.ts";
import type { CalendarEvent, Chore, Summary, Timer } from "../shared/types.ts";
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
  it("counts minimum chores", async () => {
    await addChore("Wipe the counters", t.alex.id);
    const bottles = await addChore("Wash bottles", t.alex.id, true);
    let summary = await t.json<Summary>(t.request(t.alex, "/api/summary"));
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
  // A chore is for tonight only once its day has come, so it has to be made before that.
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-01-15T18:00:00Z"), toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const today = "2027-04-13";

  it("reads out the events, then tonight's list and how long it takes", () => {
    const left = [chore("Take out the trash"), chore("Run the washer"), chore("TV shelf")];
    expect(nudgeMessage({ today, left, events: ["6:30 Swim class", "8:00 Book club"] })).toEqual({
      title: "Tuesday",
      body: "6:30 Swim class\n8:00 Book club\nTonight, 30 min: Take out the trash, run the washer and TV shelf.",
      url: "/",
      tag: "nudge",
    });
  });

  it("names four chores and counts the others", () => {
    const left = ["Dishes", "Counters", "Floors", "Trash", "Litter", "Beds"].map((n) => chore(n));
    expect(nudgeMessage({ today, left })?.body).toBe(
      "Tonight, 1 h: Dishes, counters, floors, trash and 2 more.",
    );
  });

  it("names tasks with a day close by, and what nobody has", () => {
    const task = (title: string, dueOn: string) =>
      ({ ...chore(title), cadence: "once", dueOn }) as Chore;
    const evening = {
      today,
      left: [chore("Dishes")],
      soon: [task("Buy sunscreen", "2027-04-15"), task("Pay the invoice", "2027-04-12")],
      free: [task("Book the pet sitter", "2027-04-16")],
    };
    expect(nudgeMessage(evening)?.body).toBe(
      [
        "Tonight, 10 min: Dishes.",
        "Due soon: Buy sunscreen, Thursday; Pay the invoice, today.",
        'Nobody has "Book the pet sitter" yet.',
      ].join("\n"),
    );
  });

  it("says nothing when nothing is left, whatever the calendar says", () => {
    expect(nudgeMessage({ today, left: [], events: ["8:00 Book club"] })).toBeNull();
  });

  describe("on a phone", () => {
    const evening = new Date("2026-01-16T04:15:00Z");
    const event = (title: string, start: string, more: Partial<CalendarEvent> = {}) =>
      ({
        title,
        start,
        time: "9:00 PM to 10:00 PM",
        allDay: false,
        holiday: false,
        ...more,
      }) as CalendarEvent;
    let found: () => Promise<CalendarEvent[]>;
    const calendar = { eventsBetween: () => found() } as unknown as Calendar;
    const nudged = async () => {
      const jobs = nudgeJobs(t.db, t.notifier, tz, calendar);
      await tick(jobs, { db: t.db, now: new Date("2026-01-15T20:00:00Z"), timezone: tz });
      await tick(jobs, { db: t.db, now: evening, timezone: tz });
      return t.notifier.sent.at(-1)?.message;
    };
    beforeEach(() => {
      found = async () => [];
      return t.request(t.alex, "/api/push/subscriptions", "POST", {
        endpoint: "https://push.example.com/alex",
        keys: { p256dh: "k", auth: "a" },
      });
    });

    it("has tonight's list, without what is done, and the events still to come", async () => {
      const dishes = await addChore("Dishes", t.alex.id, true);
      await addChore("Counters", t.alex.id);
      await addChore("Floors", t.alex.id);
      await t.request(t.alex, `/api/chores/${dishes.id}/done`, "POST");
      found = async () => [
        event("Swim class", "2026-01-16T03:00:00Z"),
        event("Book club", "2026-01-16T05:00:00Z"),
        event("No school", "2026-01-15", { allDay: true, time: "All day" }),
      ];
      expect(await nudged()).toMatchObject({
        title: "Thursday",
        body: "9:00 Book club\nTonight, 20 min: Counters and floors.",
      });
    });

    it("comes without events when Google can't answer", async () => {
      await addChore("Dishes", t.alex.id);
      found = async () => {
        throw new Error("Google is down");
      };
      expect((await nudged())?.body).toBe("Tonight, 10 min: Dishes.");
    });

    it("names a chore for whoever gets to it, to everyone", async () => {
      const cat = await addChore("Feed the cat", t.sam.id);
      await t.request(t.sam, `/api/chores/${cat.id}`, "PATCH", { whoDoes: "either" });
      expect(await nudged()).toMatchObject({
        body: 'Nobody has "Feed the cat" yet.',
        url: `/#chore-${cat.id}`,
      });
    });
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
