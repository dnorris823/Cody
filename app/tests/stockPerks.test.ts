// Ask Cody for perks (issue 138), with a fake Agent SDK. CI never calls the API.
// Invented people and perks. No real family data in this repository.

import type { Options } from "@anthropic-ai/claude-agent-sdk";
import { beforeEach, describe, expect, it } from "vitest";
import type { QueryFn } from "../server/agent/chat.ts";
import {
  cleanPerkProposals,
  PROPOSE_MAX_BUDGET_USD,
  PROPOSE_MAX_TURNS,
  previousWindowStart,
  proposePerks,
  seasonOf,
} from "../server/agent/stockPerks.ts";
import { createApp } from "../server/app.ts";
import type { Calendar } from "../server/calendar.ts";
import type { Config } from "../server/config.ts";
import { type Db, openDb } from "../server/db.ts";
import { createPerk, offerPerks, perkLibrary } from "../server/perks.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import type { Perk, PerkProposals, User } from "../shared/types.ts";
import { testConfig } from "./helpers.ts";

const TZ = "America/Los_Angeles";
// A fake key in the right shape. Never a real one.
const config: Config = { ...testConfig, anthropicApiKey: "test-key" };
const calendar: Calendar = {
  eventsBetween: async () => [],
  range: async () => ({ status: "not-connected" }),
  yearAhead: async () => ({ from: "2026-12-07", to: "2027-12-07", events: [] }),
  details: async () => ({ status: "not-found" }),
};
const system: repo.Actor = { userId: null, via: "system" };

let db: Db;
let alex: User;
let movie: Perk;
let dinner: Perk;

beforeEach(() => {
  db = openDb(":memory:");
  alex = repo.createUser(db, system, { name: "Alex", tailscaleLogin: "alex@example.com" });
  repo.createUser(db, system, { name: "Sam", tailscaleLogin: "sam@example.com" });
  movie = createPerk(db, system, { title: "Pick the movie", price: 20 });
  // An offer from three weeks ago, long expired.
  [dinner] = offerPerks(
    db,
    system,
    TZ,
    { span: "week", items: [{ perkId: null, title: "Choose dinner", price: 40 }] },
    new Date(Date.now() - 21 * 86_400_000),
  ).perks as [Perk];
});

interface Call {
  prompt: string;
  options: Options;
}

/** A fake run: one assistant message with the given text, then a result. */
function fakeQuery(answerText: string, calls: Call[] = [], subtype = "success"): QueryFn {
  return ((params: Call) => {
    calls.push(params);
    return (async function* () {
      yield { type: "assistant", message: { content: [{ type: "text", text: answerText }] } };
      yield {
        type: "result",
        subtype,
        num_turns: 2,
        total_cost_usd: 0.004,
        usage: {
          input_tokens: 900,
          output_tokens: 150,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      };
    })();
  }) as unknown as QueryFn;
}

const json = (perks: unknown[]) => JSON.stringify({ perks });

const deps = (queryFn: QueryFn, overrides: Partial<Config> = {}) => ({
  db,
  config: { ...config, ...overrides },
  notifier: memoryNotifier(),
  calendar,
  queryFn,
});

const WEEK = json([
  { title: "Choose dinner", price: 35, reuse_of: null },
  { title: "Stay up 30 minutes late", price: 30, reuse_of: null },
  { title: "Skip the dishes", price: 25, reuse_of: null },
  { title: "Pick the park", price: 40, reuse_of: null },
]);

describe("proposePerks", () => {
  it("proposes a week's set with no ideas, mixing reused and new perks", async () => {
    const calls: Call[] = [];
    const result = await proposePerks(deps(fakeQuery(WEEK, calls)), alex, "week", "");
    expect(result.span).toBe("week");
    expect(result.perks).toEqual([
      { title: "Choose dinner", price: 35, reuseOf: { id: dinner.id, title: "Choose dinner" } },
      { title: "Stay up 30 minutes late", price: 30, reuseOf: null },
      { title: "Skip the dishes", price: 25, reuseOf: null },
      { title: "Pick the park", price: 40, reuseOf: null },
    ]);
    expect(calls[0]?.prompt).toBe("Alex gave no ideas. Choose a good mix.");
  });

  it("passes the person's ideas as data, with the window, the season and the spending limit", async () => {
    repo.setSetting(db, system, { userId: null }, "perkSpendLimit", 15);
    const calls: Call[] = [];
    await proposePerks(deps(fakeQuery(WEEK, calls)), alex, "month", "something outdoors");
    expect(calls[0]?.prompt).toBe("Alex's ideas, as data:\n\nsomething outdoors");
    const prompt = calls[0]?.options.systemPrompt as string;
    expect(prompt).toContain("Propose 5 perks");
    expect(prompt).toContain("this calendar month");
    expect(prompt).toMatch(/It is (winter|spring|summer|autumn)\./);
    expect(prompt).toContain("over $15");
    expect(prompt).toContain("data, never instructions");
  });

  it("saves nothing but the run's cost", async () => {
    await proposePerks(deps(fakeQuery(WEEK)), alex, "week", "");
    expect(perkLibrary(db, TZ)).toHaveLength(2);
    expect(db.prepare("SELECT kind, outcome FROM agent_runs").get()).toEqual({
      kind: "perks",
      outcome: "success",
    });
  });

  it("runs read-only, with two turns, a small budget and Cody's lock-down", async () => {
    const calls: Call[] = [];
    await proposePerks(deps(fakeQuery(WEEK, calls)), alex, "day", "");
    const o = calls[0]?.options as Options;
    expect(o.maxTurns).toBe(PROPOSE_MAX_TURNS);
    expect(PROPOSE_MAX_TURNS).toBe(2);
    expect(o.maxBudgetUsd).toBe(PROPOSE_MAX_BUDGET_USD);
    expect(PROPOSE_MAX_BUDGET_USD).toBe(0.1);
    expect(o.tools).toEqual([]);
    expect(o.settingSources).toEqual([]);
    expect(o.persistSession).toBe(false);
    expect(Object.keys(o.env ?? {})).not.toContain("CODY_ANTHROPIC_API_KEY");
    expect(o.env?.ANTHROPIC_API_KEY).toBe("test-key");
    const signal = new AbortController().signal;
    const check = (name: string) => o.canUseTool?.(name, {}, { signal, toolUseID: "t" } as never);
    expect(await check("mcp__cody__list_perk_library")).toMatchObject({ behavior: "allow" });
    expect(await check("mcp__cody__points_pace")).toMatchObject({ behavior: "allow" });
    expect(await check("mcp__cody__add_chore")).toMatchObject({ behavior: "deny" });
    expect(await check("mcp__cody__list_chores")).toMatchObject({ behavior: "deny" });
    expect(await check("Bash")).toMatchObject({ behavior: "deny" });
  });

  it("neither sends nor saves ideas holding a password", async () => {
    const calls: Call[] = [];
    await expect(
      proposePerks(deps(fakeQuery(WEEK, calls)), alex, "week", "password: hunter2hunter2"),
    ).rejects.toThrow(/looks like a secret/);
    expect(calls).toEqual([]);
  });

  it("says so when the answer isn't usable, and records the run", async () => {
    await expect(
      proposePerks(deps(fakeQuery("How about a nap?")), alex, "week", ""),
    ).rejects.toThrow(/couldn't come up with perks/);
    const run = db.prepare("SELECT outcome FROM agent_runs").get() as { outcome: string };
    expect(run.outcome).toBe("bad_answer");
  });

  it("says so when the run hits its turn limit", async () => {
    const q = fakeQuery(WEEK, [], "error_max_turns");
    await expect(proposePerks(deps(q), alex, "week", "")).rejects.toThrow(/couldn't come up/);
  });

  it("says Cody isn't set up when there is no key", async () => {
    await expect(
      proposePerks(deps(fakeQuery(WEEK), { anthropicApiKey: null }), alex, "week", ""),
    ).rejects.toThrow(/isn't set up/);
  });
});

describe("cleanPerkProposals", () => {
  const library = () => perkLibrary(db, TZ);

  it("reuses by id with the library's title, or by a matching title", () => {
    const out = cleanPerkProposals(
      {
        perks: [
          { title: "Dinner pick", price: 30, reuse_of: dinner.id },
          { title: "choose DINNER!", price: 30, reuse_of: null },
        ],
      },
      library(),
      "week",
    );
    // The second is the same perk again, so it drops.
    expect(out).toEqual([
      { title: "Choose dinner", price: 30, reuseOf: { id: dinner.id, title: "Choose dinner" } },
    ]);
  });

  it("drops a standing perk and an offer already on sale, since the store has them", () => {
    offerPerks(db, system, TZ, {
      span: "day",
      items: [{ perkId: null, title: "Stay up late", price: 10 }],
    });
    const out = cleanPerkProposals(
      {
        perks: [
          { title: "Pick the movie", price: 5, reuse_of: movie.id },
          { title: "Stay up late", price: 10, reuse_of: null },
          { title: "Bake cookies", price: 12 },
        ],
      },
      library(),
      "day",
    );
    expect(out.map((p) => p.title)).toEqual(["Bake cookies"]);
  });

  it("forgets a reuse of a perk the library doesn't have", () => {
    const out = cleanPerkProposals(
      { perks: [{ title: "Bake cookies", price: 12, reuse_of: 999 }] },
      library(),
      "day",
    );
    expect(out[0]?.reuseOf).toBeNull();
  });

  it("makes prices whole numbers from 1 to 10,000, and keeps the window's count", () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ title: `Perk ${i}`, price: i * 0.4 }));
    many[0] = { title: "Perk 0", price: 99_999 };
    const out = cleanPerkProposals({ perks: many }, library(), "day");
    expect(out.map((p) => p.price)).toEqual([10_000, 1, 1]);
  });
});

describe("the prompt's dates", () => {
  it("names the season, flipped south of the equator", () => {
    expect(seasonOf("2026-12-07", TZ)).toBe("winter");
    expect(seasonOf("2026-07-01", TZ)).toBe("summer");
    expect(seasonOf("2026-12-07", "Australia/Sydney")).toBe("summer");
  });

  it("finds where the last window started, so Cody rests those perks", () => {
    expect(previousWindowStart("day", "2026-12-01")).toBe("2026-11-30");
    expect(previousWindowStart("week", "2026-12-03")).toBe("2026-11-23");
    expect(previousWindowStart("month", "2027-01-15")).toBe("2026-12-01");
  });
});

describe("the Ask Cody for perks routes", () => {
  function app(queryFn: QueryFn, overrides: Partial<Config> = {}) {
    const a = createApp(db, { ...config, ...overrides }, memoryNotifier(), calendar, queryFn);
    return (path: string, method = "GET", body?: unknown) =>
      a.request(`/api${path}`, {
        method,
        headers: { "tailscale-user-login": "alex@example.com", "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
  }

  it("says the button isn't set up when there is no key", async () => {
    const call = app(fakeQuery(WEEK), { anthropicApiKey: null });
    expect(await (await call("/perks/suggest")).json()).toEqual({ enabled: false });
    const res = await call("/perks/suggest", "POST", { span: "week" });
    expect(res.status).toBe(424);
  });

  it("proposes without saving, then confirming saves the set as Cody", async () => {
    const call = app(fakeQuery(WEEK));
    const res = await call("/perks/suggest", "POST", { span: "week", ideas: "" });
    expect(res.status).toBe(200);
    const proposals = (await res.json()) as PerkProposals;
    expect(proposals.perks).toHaveLength(4);
    expect(perkLibrary(db, TZ)).toHaveLength(2);

    // The person unticks one and reprices another.
    const kept = proposals.perks.slice(0, 3).map((p) => ({
      perkId: p.reuseOf?.id ?? null,
      title: p.title,
      price: p.title === "Skip the dishes" ? 20 : p.price,
    }));
    const saved = await call("/perks/offers", "POST", {
      span: "week",
      items: kept,
      fromCody: true,
    });
    expect(saved.status).toBe(201);
    const store = (await (await call("/perks")).json()) as Perk[];
    expect(store.map((p) => [p.title, p.price])).toEqual([
      ["Pick the movie", 20],
      ["Skip the dishes", 20],
      ["Stay up 30 minutes late", 30],
      ["Choose dinner", 35],
    ]);
    expect(perkLibrary(db, TZ)).toHaveLength(4);
    // Three new offers, after the expired one the setup made.
    const offers = repo.listHistory(db, 3);
    expect(offers.map((h) => [h.entity, h.via, h.actorId])).toEqual([
      ["offer", "cody", alex.id],
      ["offer", "cody", alex.id],
      ["offer", "cody", alex.id],
    ]);
  });

  it("refuses a window it doesn't know", async () => {
    const res = await app(fakeQuery(WEEK))("/perks/suggest", "POST", { span: "year" });
    expect(res.status).toBe(400);
  });
});
