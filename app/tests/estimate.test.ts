// How long each chore takes (issue 86). Invented people and chores.

import { beforeEach, describe, expect, it } from "vitest";
import { codyTools } from "../server/agent/tools.ts";
import type { Calendar } from "../server/calendar.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import { estimateLabel, learnedMinutes } from "../shared/estimate.ts";
import type { Chore, HistoryEntry, SessionOutcome } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
const MIN = 60_000;
let t: ReturnType<typeof makeApp>;

beforeEach(() => {
  t = makeApp();
});

async function addChore(body: Record<string, unknown> = {}): Promise<Chore> {
  return t.json<Chore>(
    t.request(t.alex, "/api/chores", "POST", {
      title: "Wipe the counters",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "daily",
      ...body,
    }),
  );
}

/**
 * A finished session on the chore. Each call ends a minute before the last, so
 * the first call is the newest.
 */
let ended = 0;
function session(choreId: number, minutes: number, outcome: SessionOutcome = "done") {
  ended += 1;
  const end = Date.now() - ended * MIN;
  t.db
    .prepare(
      "INSERT INTO chore_sessions (chore_id, user_id, started_at, ended_at, outcome) VALUES (?, ?, ?, ?, ?)",
    )
    .run(
      choreId,
      t.alex.id,
      new Date(end - minutes * MIN).toISOString(),
      new Date(end).toISOString(),
      outcome,
    );
}

const read = (id: number) => repo.listChores(t.db, tz, null).find((c) => c.id === id) as Chore;

describe("learnedMinutes", () => {
  it("is null with fewer than 3 sessions", () => {
    expect(learnedMinutes([])).toBeNull();
    expect(learnedMinutes([4 * MIN, 5 * MIN])).toBeNull();
  });

  it("takes the median, not the mean", () => {
    expect(learnedMinutes([2 * MIN, 30 * MIN, 4 * MIN])).toBe(4);
  });

  it("averages the middle two of an even count", () => {
    expect(learnedMinutes([2 * MIN, 4 * MIN, 6 * MIN, 40 * MIN])).toBe(5);
  });

  it("uses only the newest 5", () => {
    expect(learnedMinutes([3 * MIN, 3 * MIN, 3 * MIN, 9 * MIN, 9 * MIN, 50 * MIN, 50 * MIN])).toBe(
      3,
    );
  });

  it("rounds to whole minutes, with 0 for under a minute", () => {
    expect(learnedMinutes([150_000, 150_000, 150_000])).toBe(3);
    expect(learnedMinutes([20_000, 25_000, 10_000])).toBe(0);
  });
});

describe("estimateLabel", () => {
  it("says usually for learned, about for typed, and nothing with neither", () => {
    expect(estimateLabel({ estimateMinutes: 4, estimateSource: "learned" })).toBe("usually 4 min");
    expect(estimateLabel({ estimateMinutes: 0, estimateSource: "learned" })).toBe(
      "usually under a minute",
    );
    expect(estimateLabel({ estimateMinutes: 10, estimateSource: "typed" })).toBe("about 10 min");
    expect(estimateLabel({ estimateMinutes: null, estimateSource: null })).toBeNull();
  });
});

describe("the learned estimate", () => {
  it("shows once a chore has 3 sessions that ended with done", async () => {
    const chore = await addChore();
    expect(read(chore.id)).toMatchObject({ estimateMinutes: null, estimateSource: null });
    session(chore.id, 4);
    session(chore.id, 6);
    expect(read(chore.id).estimateMinutes).toBeNull();
    session(chore.id, 5);
    expect(read(chore.id)).toMatchObject({ estimateMinutes: 5, estimateSource: "learned" });
  });

  it("is the median of the last 5 done sessions", async () => {
    const chore = await addChore();
    for (const minutes of [3, 4, 3, 5, 4]) session(chore.id, minutes);
    // Older sessions, from before the chore got easier.
    session(chore.id, 40);
    session(chore.id, 40);
    expect(read(chore.id).estimateMinutes).toBe(4);
  });

  it("ignores stopped and expired sessions", async () => {
    const chore = await addChore();
    session(chore.id, 2, "stopped");
    session(chore.id, 120, "expired");
    session(chore.id, 1, "stopped");
    session(chore.id, 6);
    session(chore.id, 120, "expired");
    session(chore.id, 8);
    expect(read(chore.id).estimateMinutes).toBeNull();
    session(chore.id, 7);
    expect(read(chore.id).estimateMinutes).toBe(7);
  });

  it("ignores a session still open", async () => {
    const chore = await addChore();
    for (const minutes of [5, 5]) session(chore.id, minutes);
    repo.startSession(t.db, { userId: t.sam.id, via: "app" }, tz, chore.id);
    expect(read(chore.id).estimateMinutes).toBeNull();
  });

  it("belongs to each chore on its own", async () => {
    const counters = await addChore();
    const floor = await addChore({ title: "Sweep the floor" });
    for (const minutes of [3, 3, 3]) session(counters.id, minutes);
    for (const minutes of [12, 12]) session(floor.id, minutes);
    expect(read(counters.id).estimateMinutes).toBe(3);
    expect(read(floor.id).estimateMinutes).toBeNull();
  });

  it("learns from sessions that start and end through the app", async () => {
    const chore = await addChore();
    for (let i = 0; i < 3; i++) {
      repo.startSession(
        t.db,
        { userId: t.alex.id, via: "app" },
        tz,
        chore.id,
        {},
        new Date(Date.now() - 3 * MIN),
      );
      await t.request(t.alex, `/api/chores/${chore.id}/done`, "POST");
    }
    const [fromApi] = await t.json<Chore[]>(t.request(t.alex, "/api/chores"));
    expect(fromApi).toMatchObject({ estimateMinutes: 3, estimateSource: "learned" });
  });

  it("drops a session whose completion was undone", async () => {
    const chore = await addChore();
    for (const minutes of [4, 4]) session(chore.id, minutes);
    repo.startSession(
      t.db,
      { userId: t.alex.id, via: "app" },
      tz,
      chore.id,
      {},
      new Date(Date.now() - 4 * MIN),
    );
    await t.request(t.alex, `/api/chores/${chore.id}/done`, "POST");
    expect(read(chore.id).estimateMinutes).toBe(4);
    const [done] = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    await t.request(t.alex, `/api/history/${done?.id}/undo`, "POST");
    expect(read(chore.id).estimateMinutes).toBeNull();
  });
});

describe("a typed estimate", () => {
  const patch = (id: number, body: unknown) =>
    t.request(t.alex, `/api/chores/${id}`, "PATCH", body);

  it("saves through updateChore, with a history entry", async () => {
    const chore = await addChore();
    const after = await t.json<Chore>(patch(chore.id, { typedEstimateMinutes: 10 }));
    expect(after).toMatchObject({
      estimateMinutes: 10,
      estimateSource: "typed",
      typedEstimateMinutes: 10,
    });
    const [entry] = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    expect(entry).toMatchObject({
      entity: "chore",
      entityId: chore.id,
      action: "update",
      summary: '"Wipe the counters" takes about 10 min',
    });
  });

  it("can be set when the chore is added", async () => {
    const chore = await addChore({ typedEstimateMinutes: 15 });
    expect(chore).toMatchObject({ estimateMinutes: 15, estimateSource: "typed" });
  });

  it("clears with null", async () => {
    const chore = await addChore({ typedEstimateMinutes: 15 });
    const after = await t.json<Chore>(patch(chore.id, { typedEstimateMinutes: null }));
    expect(after).toMatchObject({ estimateMinutes: null, estimateSource: null });
  });

  it("stays put when another field changes", async () => {
    const chore = await addChore({ typedEstimateMinutes: 15 });
    const after = await t.json<Chore>(patch(chore.id, { minimum: true }));
    expect(after.typedEstimateMinutes).toBe(15);
  });

  it("gives way to the learned estimate after 3 sessions, and is kept", async () => {
    const chore = await addChore({ typedEstimateMinutes: 15 });
    for (const minutes of [6, 6]) session(chore.id, minutes);
    expect(read(chore.id)).toMatchObject({ estimateMinutes: 15, estimateSource: "typed" });
    session(chore.id, 6);
    expect(read(chore.id)).toMatchObject({
      estimateMinutes: 6,
      estimateSource: "learned",
      typedEstimateMinutes: 15,
    });
  });

  it("is whole minutes from 1 to 480", async () => {
    const chore = await addChore();
    for (const bad of [0, -5, 2.5, 481, "10"]) {
      expect((await patch(chore.id, { typedEstimateMinutes: bad })).status).toBe(400);
    }
  });

  it("can be undone, even after the learned estimate took over", async () => {
    const chore = await addChore({ typedEstimateMinutes: 15 });
    for (const minutes of [6, 6, 6]) session(chore.id, minutes);
    await patch(chore.id, { typedEstimateMinutes: 20 });
    const [edit] = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    await t.request(t.alex, `/api/history/${edit?.id}/undo`, "POST");
    expect(read(chore.id).typedEstimateMinutes).toBe(15);
  });
});

describe("Cody's list_chores tool", () => {
  it("returns the estimate and where it came from", async () => {
    const typed = await addChore({ title: "Sweep the floor", typedEstimateMinutes: 12 });
    const learned = await addChore();
    const none = await addChore({ title: "Water the plants" });
    for (const minutes of [3, 3, 3]) session(learned.id, minutes);

    const calendar: Calendar = {
      eventsBetween: async () => [],
      range: async () => ({ status: "not-connected" }),
      yearAhead: async () => ({ from: "2026-12-07", to: "2027-12-07", events: [] }),
      details: async () => ({ status: "not-found" }),
    };
    const tool = codyTools({
      db: t.db,
      timezone: tz,
      notifier: memoryNotifier(),
      calendar,
      user: t.alex,
    }).find((x) => x.name === "list_chores");
    if (!tool) throw new Error("no list_chores tool");
    // biome-ignore lint/suspicious/noExplicitAny: list_chores takes no input
    const result = await tool.handler({} as any, undefined);
    const rows = JSON.parse((result.content[0] as { text: string }).text) as Array<{
      id: number;
      estimateMinutes: number | null;
      estimateSource: string | null;
    }>;
    const byId = new Map(rows.map((r) => [r.id, r]));
    expect(byId.get(typed.id)).toMatchObject({ estimateMinutes: 12, estimateSource: "typed" });
    expect(byId.get(learned.id)).toMatchObject({ estimateMinutes: 3, estimateSource: "learned" });
    expect(byId.get(none.id)).toMatchObject({ estimateMinutes: null, estimateSource: null });
  });
});
