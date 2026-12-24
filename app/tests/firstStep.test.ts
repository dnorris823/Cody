// A tiny first step on each chore (issue 87).
// Invented people and chores. No real family data in this repository.

import { beforeEach, describe, expect, it } from "vitest";
import { codyTools } from "../server/agent/tools.ts";
import type { Calendar } from "../server/calendar.ts";
import { nudgeMessage } from "../server/evening.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import { ALWAYS } from "../shared/choreDates.ts";
import type { Chore, HistoryEntry } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";
import { pointsWorth } from "./pointsFixture.ts";
import { MINIMUM } from "./tagFixture.ts";

const tz = "America/Los_Angeles";
let t: ReturnType<typeof makeApp>;

beforeEach(() => {
  t = makeApp();
});

function addChore(body: Record<string, unknown>) {
  return t.request(t.alex, "/api/chores", "POST", {
    title: "Clean the bathroom",
    areaId: null,
    assigneeId: null,
    cadence: "weekly",
    ...body,
  });
}

const due = (title: string, firstStep: string | null, minimum = false): Chore => ({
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
  firstStep,
  steps: [],
  lastDoneAt: null,
  lastDoneBy: null,
  due: true,
  freshness: "due",
  createdAt: "2026-03-01T18:00:00Z",
});

describe("the first step", () => {
  it("is set by the add form and trimmed", async () => {
    const chore = await t.json<Chore>(addChore({ firstStep: "  Put the spray on the sink " }));
    expect(chore.firstStep).toBe("Put the spray on the sink");
  });

  it("is optional, and a blank one means none", async () => {
    expect((await t.json<Chore>(addChore({}))).firstStep).toBeNull();
    expect((await t.json<Chore>(addChore({ firstStep: "   " }))).firstStep).toBeNull();
  });

  it("can be edited and cleared, and history says so", async () => {
    const chore = await t.json<Chore>(addChore({}));
    const set = await t.json<Chore>(
      t.request(t.alex, `/api/chores/${chore.id}`, "PATCH", { firstStep: "Open the window" }),
    );
    expect(set.firstStep).toBe("Open the window");
    expect(repo.listHistory(t.db, 1)[0]?.summary).toBe(
      '"Clean the bathroom" starts with: Open the window',
    );

    const cleared = await t.json<Chore>(
      t.request(t.alex, `/api/chores/${chore.id}`, "PATCH", { firstStep: null }),
    );
    expect(cleared.firstStep).toBeNull();
    expect(repo.listHistory(t.db, 1)[0]?.summary).toBe(
      '"Clean the bathroom" has no first step now',
    );
  });

  it("stays put when another field changes", async () => {
    const chore = await t.json<Chore>(addChore({ firstStep: "Open the window" }));
    const after = await t.json<Chore>(
      t.request(t.alex, `/api/chores/${chore.id}`, "PATCH", { energy: "low" }),
    );
    expect(after.firstStep).toBe("Open the window");
  });

  it("can be undone", async () => {
    const chore = await t.json<Chore>(addChore({ firstStep: "Open the window" }));
    await t.request(t.alex, `/api/chores/${chore.id}`, "PATCH", { firstStep: "Grab a sponge" });
    const [edit] = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    await t.request(t.alex, `/api/history/${edit?.id}/undo`, "POST");
    const [after] = repo.listChores(t.db, tz, null);
    expect(after?.firstStep).toBe("Open the window");
  });

  it("is at most 100 characters", async () => {
    const res = await addChore({ firstStep: "x".repeat(101) });
    expect(res.status).toBe(400);
  });

  it("refuses a credential on add and on edit, and writes nothing", async () => {
    const res = await addChore({ firstStep: "wifi password: hunter2" });
    expect(res.status).toBe(422);
    expect(repo.listChores(t.db, tz, null)).toEqual([]);

    const chore = await t.json<Chore>(addChore({ firstStep: "Open the window" }));
    const before = repo.listHistory(t.db, 50).length;
    const edit = await t.request(t.alex, `/api/chores/${chore.id}`, "PATCH", {
      firstStep: "card 4111 1111 1111 1111",
    });
    expect(edit.status).toBe(422);
    expect(repo.listChores(t.db, tz, null)[0]?.firstStep).toBe("Open the window");
    expect(repo.listHistory(t.db, 50)).toHaveLength(before);
  });
});

describe("the evening nudge", () => {
  it("ends with the first step when there is one", () => {
    expect(nudgeMessage([due("Dishes", "Open the dishwasher")])).toMatchObject({
      title: "One thing tonight",
      body: "Dishes. Start with: open the dishwasher.",
    });
  });

  it("uses the first chore that has a step", () => {
    const message = nudgeMessage([due("Floors", null), due("Dishes", "Open the dishwasher.")]);
    expect(message?.body).toBe("Floors and Dishes. Start with: open the dishwasher.");
  });

  it("takes the step from a minimum chore when there is a minimum", () => {
    const message = nudgeMessage([
      due("Bottles", "Fill the sink", true),
      due("Laundry", "Grab the basket"),
    ]);
    expect(message?.body).toBe(
      "Bottles. The other 1 can wait if tonight is hard. Start with: fill the sink.",
    );
  });

  it("keeps a leading acronym as written", () => {
    expect(nudgeMessage([due("Living room", "TV off first")])?.body).toBe(
      "Living room. Start with: TV off first.",
    );
  });

  it("says nothing extra without a step", () => {
    expect(nudgeMessage([due("Dishes", null)])?.body).toBe("Dishes.");
  });
});

describe("Cody's add_chore tool", () => {
  const calendar: Calendar = {
    eventsBetween: async () => [],
    range: async () => ({ status: "not-connected" }),
    yearAhead: async () => ({ from: "2026-12-07", to: "2027-12-07", events: [] }),
    details: async () => ({ status: "not-found" }),
  };

  async function call(args: Record<string, unknown>) {
    const tools = codyTools({
      db: t.db,
      timezone: tz,
      notifier: memoryNotifier(),
      calendar,
      user: t.alex,
    });
    const found = tools.find((tool) => tool.name === "add_chore");
    if (!found) throw new Error("no add_chore tool");
    // biome-ignore lint/suspicious/noExplicitAny: the tool checks its own input
    const result = await found.handler(args as any, undefined);
    return { error: result.isError === true, text: (result.content[0] as { text: string }).text };
  }

  it("accepts a first step", async () => {
    const result = await call({
      title: "Clean the bathroom",
      cadence: "weekly",
      first_step: "Put the spray on the sink",
    });
    expect(result.error).toBe(false);
    expect(repo.listChores(t.db, tz, null)[0]?.firstStep).toBe("Put the spray on the sink");
  });

  it("refuses a credential in the first step", async () => {
    const result = await call({
      title: "Log in to the router",
      cadence: "once",
      first_step: "password: hunter2",
    });
    expect(result.error).toBe(true);
    expect(result.text).toMatch(/can't store that/);
    expect(repo.listChores(t.db, tz, null)).toEqual([]);
  });
});
