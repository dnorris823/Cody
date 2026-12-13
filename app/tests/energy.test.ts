// Energy tags and the low-battery filter (issue 94).
// Invented people and chores. No real family data in this repository.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { codyTools } from "../server/agent/tools.ts";
import type { Calendar } from "../server/calendar.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import type { Chore, Energy, HistoryEntry } from "../shared/types.ts";
import {
  LOW_BATTERY_KEY,
  lowBatteryChores,
  readLowBattery,
  writeLowBattery,
} from "../src/lib/lowBattery.ts";
import { makeApp, testConfig } from "./helpers.ts";

const TZ = testConfig.timezone;
let t: ReturnType<typeof makeApp>;

beforeEach(() => {
  t = makeApp();
});

async function addChore(title: string, energy?: Energy) {
  return t.json<Chore>(
    t.request(t.alex, "/api/chores", "POST", {
      title,
      areaId: null,
      assigneeId: null,
      cadence: "daily",
      ...(energy ? { energy } : {}),
    }),
  );
}

describe("energy tags", () => {
  it("default to medium, and take a level on add", async () => {
    expect((await addChore("Vacuum the stairs")).energy).toBe("medium");
    expect((await addChore("Wipe the counters", "low")).energy).toBe("low");
  });

  it("change on edit, with a history entry", async () => {
    const chore = await addChore("Mop the floor");
    const res = await t.request(t.alex, `/api/chores/${chore.id}`, "PATCH", { energy: "high" });
    expect((await t.json<Chore>(res)).energy).toBe("high");
    const [latest] = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    expect(latest?.summary).toBe('"Mop the floor" is now high energy');
  });

  it("go back on undo", async () => {
    const chore = await addChore("Mop the floor");
    await t.request(t.alex, `/api/chores/${chore.id}`, "PATCH", { energy: "low" });
    const [latest] = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    await t.request(t.alex, `/api/history/${latest?.id}/undo`, "POST");
    expect(repo.listChores(t.db, TZ, null)[0]?.energy).toBe("medium");
  });

  it("reject a level that doesn't exist", async () => {
    const res = await t.request(t.alex, "/api/chores", "POST", {
      title: "Sort the mail",
      areaId: null,
      assigneeId: null,
      cadence: "daily",
      energy: "exhausted",
    });
    expect(res.status).toBe(400);
  });

  it("are enforced by the database too", () => {
    expect(() =>
      t.db
        .prepare("INSERT INTO chores (title, cadence, energy, created_at) VALUES (?, ?, ?, ?)")
        .run("Sort the mail", "daily", "exhausted", new Date().toISOString()),
    ).toThrow(/CHECK constraint/);
  });
});

describe("Cody's chore tools", () => {
  const calendar: Calendar = {
    eventsBetween: async () => [],
    range: async () => ({ status: "not-connected" }),
    yearAhead: async () => ({ from: "2026-12-07", to: "2027-12-07", events: [] }),
    details: async () => ({ status: "not-found" }),
  };

  async function call(name: string, args: Record<string, unknown> = {}) {
    const tools = codyTools({
      db: t.db,
      timezone: TZ,
      notifier: memoryNotifier(),
      calendar,
      user: t.alex,
    });
    const found = tools.find((tool) => tool.name === name);
    if (!found) throw new Error(`no tool ${name}`);
    // biome-ignore lint/suspicious/noExplicitAny: each tool checks its own input
    const result = await found.handler(args as any, undefined);
    return JSON.parse((result.content[0] as { text: string }).text);
  }

  it("set the energy on add, and return it on list", async () => {
    await call("add_chore", { title: "Water the plants", cadence: "daily", energy: "low" });
    await call("add_chore", { title: "Clean the oven", cadence: "weekly" });
    const chores = (await call("list_chores")) as Array<{ title: string; energy: Energy }>;
    expect(chores.map((c) => [c.title, c.energy])).toEqual([
      ["Clean the oven", "medium"],
      ["Water the plants", "low"],
    ]);
  });
});

describe("the low-battery toggle", () => {
  function stubStorage(options: { throws?: boolean } = {}) {
    const store = new Map<string, string>();
    const fail = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.stubGlobal("localStorage", {
      getItem: options.throws ? fail : (k: string) => store.get(k) ?? null,
      setItem: options.throws ? fail : (k: string, v: string) => store.set(k, v),
      removeItem: options.throws ? fail : (k: string) => store.delete(k),
    });
    return store;
  }

  afterEach(() => vi.unstubAllGlobals());

  it("stays on for the rest of the day", () => {
    stubStorage();
    writeLowBattery(true, "2026-12-06");
    expect(readLowBattery("2026-12-06")).toBe(true);
  });

  it("is off the next day", () => {
    stubStorage();
    writeLowBattery(true, "2026-12-06");
    expect(readLowBattery("2026-12-07")).toBe(false);
  });

  it("forgets the day once turned off", () => {
    const store = stubStorage();
    writeLowBattery(true, "2026-12-06");
    writeLowBattery(false, "2026-12-06");
    expect(store.has(LOW_BATTERY_KEY)).toBe(false);
  });

  it("reads as off when storage is blocked", () => {
    stubStorage({ throws: true });
    expect(() => writeLowBattery(true, "2026-12-06")).not.toThrow();
    expect(readLowBattery("2026-12-06")).toBe(false);
  });

  it("shows only low-energy chores, and works with Mine", async () => {
    const mine = await addChore("Wipe the counters", "low");
    await addChore("Mop the floor", "high");
    const theirs = await t.json<Chore>(
      t.request(t.alex, "/api/chores", "POST", {
        title: "Water the plants",
        areaId: null,
        assigneeId: t.sam.id,
        cadence: "daily",
        energy: "low",
      }),
    );
    await t.request(t.alex, `/api/chores/${mine.id}`, "PATCH", { assigneeId: t.alex.id });
    const chores = repo.listChores(t.db, TZ, null);

    expect(lowBatteryChores(chores, false)).toHaveLength(3);
    const low = lowBatteryChores(chores, true);
    expect(low.map((c) => c.id).sort()).toEqual([mine.id, theirs.id].sort());
    expect(low.filter((c) => c.effectiveAssigneeId === t.alex.id).map((c) => c.id)).toEqual([
      mine.id,
    ]);
  });
});
