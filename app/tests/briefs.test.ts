import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import {
  type BriefDeps,
  type BriefWriter,
  briefJobs,
  briefPrompt,
  firstSentence,
  ON_DEMAND_PER_DAY,
  writeBrief,
} from "../server/briefs.ts";
import type { Calendar } from "../server/calendar.ts";
import { createNote } from "../server/notes.ts";
import * as repo from "../server/repo.ts";
import { jobStatuses, tick } from "../server/scheduler.ts";
import type { BriefsResponse, CalendarEvent, User } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";
import { minimumId } from "./tagFixture.ts";

const tz = "America/Los_Angeles";
// Thursday, January 15, 2026. Los Angeles is 8 hours behind UTC in winter.
const thursdayNoon = new Date("2026-01-15T20:00:00Z");

function fakeWriter(text = "The dentist at 9 overlaps the school run. Wash the bottles tonight.") {
  const calls: Array<{ system: string; prompt: string }> = [];
  const writer: BriefWriter = {
    model: "claude-sonnet-5-5",
    write: async (request) => {
      calls.push(request);
      return { text, problem: null, inputTokens: 900, outputTokens: 60 };
    },
  };
  return { writer, calls };
}

const event = (title: string, start: string, end: string): CalendarEvent => ({
  key: `family/${title}`,
  calendarIds: ["family"],
  calendar: "Family",
  color: "#336699",
  title,
  allDay: false,
  start,
  end,
  time: "",
  free: false,
  holiday: false,
  private: false,
  busyOnly: false,
  overlapsWith: [],
});

function calendarWith(events: CalendarEvent[] | Error): Calendar {
  return {
    eventsBetween: async () => {
      if (events instanceof Error) throw events;
      return events;
    },
    range: async () => ({ status: "ok", calendars: [], days: [] }),
    yearAhead: async () => ({ from: "2026-12-07", to: "2027-12-07", events: [] }),
    details: async () => ({ status: "not-found" }),
  };
}

let t: ReturnType<typeof makeApp>;
let fake: ReturnType<typeof fakeWriter>;
let deps: BriefDeps;

beforeEach(() => {
  t = makeApp();
  fake = fakeWriter();
  deps = {
    db: t.db,
    timezone: tz,
    calendar: calendarWith([]),
    notifier: t.notifier,
    writer: fake.writer,
  };
});

/** An app whose briefs are written by `writer`. */
function briefApp(writer: BriefWriter | null = fake.writer) {
  const app = createApp(t.db, testConfig, t.notifier, deps.calendar, undefined, writer);
  return (user: { tailscaleLogin: string | null }, path: string, method = "GET", body?: unknown) =>
    app.request(path, {
      method,
      headers: {
        "tailscale-user-login": user.tailscaleLogin ?? "",
        "content-type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
}

async function subscribe(user: User, name: string) {
  await t.request(user, "/api/push/subscriptions", "POST", {
    endpoint: `https://push.example.com/${name}`,
    keys: { p256dh: "k", auth: "a" },
  });
}

const setMine = (user: User, key: string, value: string) =>
  t.request(user, `/api/settings/${key}`, "PUT", { scope: "mine", value });

describe("what goes in", () => {
  it("leaves out sensitive notes", () => {
    const actor = { userId: t.alex.id, via: "app" as const };
    createNote(t.db, actor, {
      title: "Swim lessons",
      body: "Tuesdays after school",
      aboutUserId: null,
      sensitive: false,
    });
    createNote(t.db, actor, {
      title: "Allergist",
      body: "Results back in March",
      aboutUserId: t.sam.id,
      sensitive: true,
    });
    const facts = { user: t.alex, people: [t.alex, t.sam], today: "2026-01-15", days: [] };
    const prompt = briefPrompt(t.db, tz, "morning", facts, thursdayNoon);
    expect(prompt).toContain("Swim lessons");
    expect(prompt).not.toContain("Allergist");
    expect(prompt).not.toContain("Results back in March");
  });

  it("marks overlapping events and lists only this person's chores", async () => {
    repo.createChore(t.db, { userId: t.alex.id, via: "app" }, tz, {
      title: "Wash bottles",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "daily",
      tagIds: [minimumId(t.db)],
    });
    const me = { userId: t.alex.id, via: "app" } as const;
    const pets = repo.createTag(t.db, me, {
      name: "Pets",
      color: "#1b7f79",
      points: 0,
      goesFirst: true,
    });
    repo.createChore(t.db, me, tz, {
      title: "Feed the fish",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "daily",
      tagIds: [pets.id],
    });
    repo.createChore(t.db, { userId: t.sam.id, via: "app" }, tz, {
      title: "Mow the lawn",
      areaId: null,
      assigneeId: t.sam.id,
      cadence: "weekly",
    });
    t.db.exec("UPDATE chores SET created_at = '2026-01-10T20:00:00Z'");
    deps.calendar = calendarWith([
      event("Dentist", "2026-01-15T17:00:00Z", "2026-01-15T18:00:00Z"),
      event("School run", "2026-01-15T17:30:00Z", "2026-01-15T18:30:00Z"),
    ]);
    await writeBrief(deps, t.alex, "morning", "on-demand", thursdayNoon);
    const prompt = fake.calls[0]?.prompt ?? "";
    expect(prompt).toContain("Dentist, on the Family calendar (overlaps School run)");
    expect(prompt).toContain("- Wash bottles (minimum)");
    expect(prompt).toContain("- Feed the fish (goes first)");
    expect(prompt).not.toContain("Mow the lawn");
  });

  it("still writes a brief when the calendar can't be read", async () => {
    deps.calendar = calendarWith(new Error("Google is down"));
    const res = await briefApp()(t.alex, "/api/briefs/morning", "POST");
    expect(res.status).toBe(201);
    expect(fake.calls[0]?.prompt).toContain("The calendar couldn't be read just now.");
  });
});

describe("scheduled briefs", () => {
  it("arrive at each person's brief time, with a push and a history entry", async () => {
    await subscribe(t.alex, "alex");
    await subscribe(t.sam, "sam");
    await setMine(t.sam, "briefTime", "08:00");
    const jobs = () => briefJobs(deps);

    await tick(jobs(), { db: t.db, now: new Date("2026-01-15T10:00:00Z"), timezone: tz }); // 2 a.m.
    await tick(jobs(), { db: t.db, now: new Date("2026-01-15T15:15:00Z"), timezone: tz }); // 7:15
    expect(t.notifier.sent.map((s) => s.endpoint)).toEqual(["https://push.example.com/alex"]);
    expect(t.notifier.sent[0]?.message).toMatchObject({
      title: "Your morning brief",
      body: "The dentist at 9 overlaps the school run.",
      tag: "brief",
    });

    await tick(jobs(), { db: t.db, now: new Date("2026-01-15T16:15:00Z"), timezone: tz }); // 8:15
    expect(t.notifier.sent.map((s) => s.endpoint)).toEqual([
      "https://push.example.com/alex",
      "https://push.example.com/sam",
    ]);

    const brief = repo.latestBrief(t.db, t.alex.id, "morning");
    expect(brief).toMatchObject({ forDate: "2026-01-15", trigger: "scheduled" });
    const tokens = t.db.prepare("SELECT input_tokens, output_tokens FROM briefs LIMIT 1").get();
    expect(tokens).toEqual({ input_tokens: 900, output_tokens: 60 });
    const entry = repo.listHistory(t.db, 5).find((h) => h.entity === "brief");
    expect(entry).toMatchObject({ via: "cody", summary: "Wrote Sam's morning brief" });
  });

  it("skips a morning brief more than 3 hours late", async () => {
    const jobs = () => briefJobs(deps);
    await tick(jobs(), { db: t.db, now: new Date("2026-01-15T10:00:00Z"), timezone: tz }); // 2 a.m.
    // The PC slept through 7 a.m. and wakes at 11.
    await tick(jobs(), { db: t.db, now: new Date("2026-01-15T19:00:00Z"), timezone: tz });
    expect(fake.calls).toHaveLength(0);
    const status = jobStatuses(t.db).find((s) => s.name === `brief:morning:${t.alex.id}`);
    expect(status?.lastStatus).toBe("ok");
  });

  it("sends the weekly brief on Sunday, and catches up once after a missed Sunday", async () => {
    const jobs = () => briefJobs(deps).filter((j) => j.name.startsWith("brief:weekly"));
    await tick(jobs(), { db: t.db, now: thursdayNoon, timezone: tz });
    // Saturday evening: not yet.
    await tick(jobs(), { db: t.db, now: new Date("2026-01-18T02:15:00Z"), timezone: tz });
    expect(fake.calls).toHaveLength(0);
    // Sunday 6:15 p.m.
    await tick(jobs(), { db: t.db, now: new Date("2026-01-19T02:15:00Z"), timezone: tz });
    expect(fake.calls).toHaveLength(2);
    expect(fake.calls[0]?.prompt).toContain("The next 7 days:");
    // Asleep from Sunday the 25th until Tuesday: one catch-up per person, not more.
    await tick(jobs(), { db: t.db, now: new Date("2026-01-27T17:00:00Z"), timezone: tz });
    await tick(jobs(), { db: t.db, now: new Date("2026-01-27T17:15:00Z"), timezone: tz });
    expect(fake.calls).toHaveLength(4);
  });

  it("writes nothing on a schedule when a person chose on demand or off", async () => {
    await setMine(t.alex, "morningBrief", "on-demand");
    await setMine(t.sam, "morningBrief", "off");
    const jobs = () => briefJobs(deps);
    await tick(jobs(), { db: t.db, now: new Date("2026-01-15T10:00:00Z"), timezone: tz });
    await tick(jobs(), { db: t.db, now: new Date("2026-01-15T15:15:00Z"), timezone: tz });
    expect(fake.calls).toHaveLength(0);
  });

  it("doesn't save a brief that trips the never-store guard", async () => {
    deps.writer = fakeWriter("Pay the plumber with card 4111 1111 1111 1111.").writer;
    const jobs = () => briefJobs(deps);
    await tick(jobs(), { db: t.db, now: new Date("2026-01-15T10:00:00Z"), timezone: tz });
    await tick(jobs(), { db: t.db, now: new Date("2026-01-15T15:15:00Z"), timezone: tz });
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM briefs").get()).toEqual({ n: 0 });
    const status = jobStatuses(t.db).find((s) => s.name === `brief:morning:${t.alex.id}`);
    expect(status?.lastStatus).toBe("error");
  });

  it("makes no jobs without an API key", () => {
    expect(briefJobs({ ...deps, writer: null })).toEqual([]);
  });
});

describe("briefs on demand", () => {
  it("writes one when asked and shows it on the summary page", async () => {
    await setMine(t.alex, "morningBrief", "on-demand");
    const request = briefApp();
    let state = (await (await request(t.alex, "/api/briefs")).json()) as BriefsResponse;
    expect(state.morning).toMatchObject({ mode: "on-demand", latest: null, canAsk: true });

    const res = await request(t.alex, "/api/briefs/morning", "POST");
    expect(res.status).toBe(201);
    state = (await res.json()) as BriefsResponse;
    expect(state.morning.latest?.body).toContain("dentist");
    expect(state.morning.latest?.trigger).toBe("on-demand");
    expect(state.morning.canAsk).toBe(true);
    // No push: the person is looking at the screen.
    expect(t.notifier.sent).toEqual([]);
  });

  it("hides the button for a scheduled brief that already came", async () => {
    const request = briefApp();
    await request(t.alex, "/api/briefs/morning", "POST");
    const state = (await (await request(t.alex, "/api/briefs")).json()) as BriefsResponse;
    expect(state.morning).toMatchObject({ mode: "scheduled", canAsk: false });
    expect(state.morning.latest).not.toBeNull();
  });

  it("refuses a brief that is off", async () => {
    await setMine(t.alex, "weeklyBrief", "off");
    const res = await briefApp()(t.alex, "/api/briefs/weekly", "POST");
    expect(res.status).toBe(409);
    expect(fake.calls).toHaveLength(0);
  });

  it("follows each person's own setting", async () => {
    await setMine(t.alex, "morningBrief", "off");
    const request = briefApp();
    expect((await request(t.alex, "/api/briefs/morning", "POST")).status).toBe(409);
    expect((await request(t.sam, "/api/briefs/morning", "POST")).status).toBe(201);
  });

  it(`stops after ${ON_DEMAND_PER_DAY} a day`, async () => {
    await setMine(t.alex, "morningBrief", "on-demand");
    const request = briefApp();
    for (let i = 0; i < ON_DEMAND_PER_DAY; i++) {
      expect((await request(t.alex, "/api/briefs/morning", "POST")).status).toBe(201);
    }
    expect((await request(t.alex, "/api/briefs/morning", "POST")).status).toBe(429);
    const state = (await (await request(t.alex, "/api/briefs")).json()) as BriefsResponse;
    expect(state.morning.canAsk).toBe(false);
  });

  it("answers 422 and saves nothing when the guard trips", async () => {
    const res = await briefApp(fakeWriter("The wifi password: hunter2").writer)(
      t.alex,
      "/api/briefs/morning",
      "POST",
    );
    expect(res.status).toBe(422);
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM briefs").get()).toEqual({ n: 0 });
  });

  it("counts in what Cody costs, even when no brief came back", async () => {
    await briefApp()(t.alex, "/api/briefs/weekly", "POST");
    const refused: BriefWriter = {
      model: "claude-sonnet-5-5",
      write: async () => ({
        text: null,
        problem: "refusal",
        inputTokens: 1000,
        outputTokens: 100,
      }),
    };
    expect((await briefApp(refused)(t.sam, "/api/briefs/weekly", "POST")).status).toBe(424);
    const spend = repo.agentSpend(t.db, tz);
    expect(spend.byKind).toMatchObject([{ kind: "brief", runs: 2 }]);
    // $2 in and $10 out per million tokens: 0.0024 and then 0.003.
    expect(spend.costUsd).toBeCloseTo(0.0054, 6);
  });

  it("says so when the AI service can't be reached, and saves nothing", async () => {
    const down: BriefWriter = {
      model: "claude-sonnet-5-5",
      write: async () => {
        throw new Error("connect ECONNREFUSED");
      },
    };
    const res = await briefApp(down)(t.alex, "/api/briefs/morning", "POST");
    expect(res.status).toBe(424);
    expect(await res.json()).toEqual({
      error: "Cody couldn't reach its AI service just now. Try again soon.",
    });
    expect(repo.latestBrief(t.db, t.alex.id, "morning")).toBeNull();
  });

  it("is off without an API key", async () => {
    const request = briefApp(null);
    const state = (await (await request(t.alex, "/api/briefs")).json()) as BriefsResponse;
    expect(state.enabled).toBe(false);
    expect((await request(t.alex, "/api/briefs/morning", "POST")).status).toBe(424);
  });
});

describe("brief settings", () => {
  it("accept only the three modes", async () => {
    expect((await setMine(t.alex, "morningBrief", "sometimes")).status).toBe(400);
    expect((await setMine(t.alex, "morningBrief", "on-demand")).status).toBe(200);
    const entry = repo.listHistory(t.db, 1)[0];
    expect(entry?.summary).toBe("Morning brief for Alex: Only when I ask");
  });

  it("refuse a time that isn't one", async () => {
    expect((await setMine(t.alex, "briefTime", "7am")).status).toBe(400);
  });
});

describe("firstSentence", () => {
  it("takes the first sentence for the notification", () => {
    expect(firstSentence("Busy morning. Two things overlap.")).toBe("Busy morning.");
    expect(firstSentence("No full stop here")).toBe("No full stop here");
    expect(firstSentence("x".repeat(300))).toHaveLength(180);
  });
});
