// Tell Cody your chores (issue 109), with a fake Agent SDK. CI never calls the API.
// Invented people, areas and chores. No real family data in this repository.

import type { Options } from "@anthropic-ai/claude-agent-sdk";
import { beforeEach, describe, expect, it } from "vitest";
import type { QueryFn } from "../server/agent/chat.ts";
import { PROPOSE_MAX_TURNS, proposeChores, sameTask } from "../server/agent/tellCody.ts";
import { createApp } from "../server/app.ts";
import type { Calendar } from "../server/calendar.ts";
import type { Config } from "../server/config.ts";
import { type Db, openDb } from "../server/db.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import type { Area, Chore, ChoreProposal, User } from "../shared/types.ts";
import { testConfig } from "./helpers.ts";

const TZ = "America/Los_Angeles";
// A fake key in the right shape. Never a real one.
const config: Config = { ...testConfig, anthropicApiKey: "test-key" };
const calendar: Calendar = {
  eventsBetween: async () => [],
  range: async () => ({ status: "not-connected" }),
  details: async () => ({ status: "not-found" }),
};
const system: repo.Actor = { userId: null, via: "system" };

let db: Db;
let alex: User;
let sam: User;
let kitchen: Area;
let bins: Chore;

beforeEach(() => {
  db = openDb(":memory:");
  alex = repo.createUser(db, system, { name: "Alex", tailscaleLogin: "alex@example.com" });
  sam = repo.createUser(db, system, { name: "Sam", tailscaleLogin: "sam@example.com" });
  kitchen = repo.createArea(db, system, { name: "Kitchen", ownerId: alex.id });
  bins = repo.createChore(db, system, TZ, {
    title: "Take out the bins",
    areaId: null,
    assigneeId: sam.id,
    cadence: "weekly",
  });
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
        total_cost_usd: 0.003,
        usage: {
          input_tokens: 800,
          output_tokens: 120,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      };
    })();
  }) as unknown as QueryFn;
}

const json = (chores: unknown[]) => JSON.stringify({ chores });

const deps = (queryFn: QueryFn, overrides: Partial<Config> = {}) => ({
  db,
  config: { ...config, ...overrides },
  notifier: memoryNotifier(),
  calendar,
  queryFn,
});

const PARAGRAPH =
  "The dishwasher needs emptying every day, someone should clean the oven, and Sam has to mow the lawn every week.";

describe("proposeChores", () => {
  it("turns a paragraph with three chores into three proposals", async () => {
    const answer = json([
      {
        title: "Empty the dishwasher",
        area_id: kitchen.id,
        assignee_id: null,
        cadence: "daily",
        duplicate_of: null,
      },
      {
        title: "Clean the oven",
        area_id: kitchen.id,
        assignee_id: null,
        cadence: "once",
        duplicate_of: null,
      },
      {
        title: "Mow the lawn",
        area_id: null,
        assignee_id: sam.id,
        cadence: "weekly",
        duplicate_of: null,
      },
    ]);
    const proposals = await proposeChores(deps(fakeQuery(answer)), alex, PARAGRAPH);
    expect(proposals).toEqual<ChoreProposal[]>([
      {
        title: "Empty the dishwasher",
        areaId: kitchen.id,
        assigneeId: null,
        cadence: "daily",
        duplicateOf: null,
      },
      {
        title: "Clean the oven",
        areaId: kitchen.id,
        assigneeId: null,
        cadence: "once",
        duplicateOf: null,
      },
      {
        title: "Mow the lawn",
        areaId: null,
        assigneeId: sam.id,
        cadence: "weekly",
        duplicateOf: null,
      },
    ]);
  });

  it("saves nothing but the run's cost", async () => {
    const answer = json([{ title: "Clean the oven", cadence: "once" }]);
    await proposeChores(deps(fakeQuery(answer)), alex, "Clean the oven");
    expect(repo.listChores(db, TZ)).toHaveLength(1);
    const run = db.prepare("SELECT kind, outcome FROM agent_runs").get();
    expect(run).toEqual({ kind: "tell", outcome: "success" });
  });

  it("flags duplicates, whether the model spots them or not", async () => {
    const answer = json([
      { title: "Empty the bins", cadence: "weekly", duplicate_of: bins.id },
      { title: "take out the BINS!", cadence: "weekly", duplicate_of: null },
      { title: "Clean the oven", cadence: "once", duplicate_of: null },
    ]);
    const proposals = await proposeChores(deps(fakeQuery(answer)), alex, "bins, bins, oven");
    expect(proposals.map((p) => p.duplicateOf)).toEqual([
      { id: bins.id, title: "Take out the bins" },
      { id: bins.id, title: "Take out the bins" },
      null,
    ]);
  });

  it("drops areas, people and duplicates the database doesn't have", async () => {
    const answer = json([
      { title: "Clean the oven", area_id: 99, assignee_id: 99, cadence: "once", duplicate_of: 99 },
      { title: "clean the oven", cadence: "once" },
    ]);
    const proposals = await proposeChores(deps(fakeQuery(answer)), alex, "oven");
    expect(proposals).toEqual([
      {
        title: "Clean the oven",
        areaId: null,
        assigneeId: null,
        cadence: "once",
        duplicateOf: null,
      },
    ]);
  });

  it("reads JSON the model wrapped in a code fence", async () => {
    const answer = `\`\`\`json\n${json([{ title: "Clean the oven", cadence: "once" }])}\n\`\`\``;
    const proposals = await proposeChores(deps(fakeQuery(answer)), alex, "oven");
    expect(proposals).toHaveLength(1);
  });

  it("runs read-only, with two turns and Cody's lock-down", async () => {
    const calls: Call[] = [];
    await proposeChores(deps(fakeQuery(json([]), calls)), alex, "Clean the oven");
    const o = calls[0]?.options as Options;
    expect(o.maxTurns).toBe(PROPOSE_MAX_TURNS);
    expect(PROPOSE_MAX_TURNS).toBe(2);
    expect(o.tools).toEqual([]);
    expect(o.settingSources).toEqual([]);
    expect(o.persistSession).toBe(false);
    expect(o.env?.ANTHROPIC_API_KEY).toBe("test-key");
    const signal = new AbortController().signal;
    const check = (name: string) => o.canUseTool?.(name, {}, { signal, toolUseID: "t" } as never);
    expect(await check("mcp__cody__list_areas")).toMatchObject({ behavior: "allow" });
    expect(await check("mcp__cody__list_chores")).toMatchObject({ behavior: "allow" });
    expect(await check("mcp__cody__add_chore")).toMatchObject({ behavior: "deny" });
    expect(await check("Bash")).toMatchObject({ behavior: "deny" });
  });

  it("neither sends nor saves text holding a password", async () => {
    const calls: Call[] = [];
    await expect(
      proposeChores(deps(fakeQuery(json([]), calls)), alex, "Reset the wifi, password: hunter22"),
    ).rejects.toThrow(/looks like a secret/);
    expect(calls).toEqual([]);
  });

  it("says so when the answer isn't usable, and records the run", async () => {
    await expect(
      proposeChores(deps(fakeQuery("I'm not sure what you mean.")), alex, "hmm"),
    ).rejects.toThrow(/couldn't sort that/);
    const run = db.prepare("SELECT outcome FROM agent_runs").get() as { outcome: string };
    expect(run.outcome).toBe("bad_answer");
  });

  it("says so when the run hits its turn limit", async () => {
    const q = fakeQuery(json([]), [], "error_max_turns");
    await expect(proposeChores(deps(q), alex, "oven")).rejects.toThrow(/couldn't sort that/);
  });
});

describe("sameTask", () => {
  it("ignores case, punctuation and a leading 'the'", () => {
    expect(sameTask("The bins!")).toBe(sameTask("bins"));
    expect(sameTask("Mow  the lawn")).toBe("mow the lawn");
  });
});

describe("the Tell Cody routes", () => {
  function app(queryFn: QueryFn, overrides: Partial<Config> = {}) {
    const a = createApp(db, { ...config, ...overrides }, memoryNotifier(), calendar, queryFn);
    return (path: string, method = "GET", body?: unknown) =>
      a.request(`/api${path}`, {
        method,
        headers: { "tailscale-user-login": "alex@example.com", "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
  }

  it("says the box isn't set up when there is no key", async () => {
    const call = app(fakeQuery(json([])), { anthropicApiKey: null });
    expect(await (await call("/chores/tell")).json()).toEqual({ enabled: false });
    const res = await call("/chores/tell", "POST", { text: "Clean the oven" });
    expect(res.status).toBe(424);
    expect(((await res.json()) as { error: string }).error).toMatch(/isn't set up/);
  });

  it("proposes without saving", async () => {
    const call = app(fakeQuery(json([{ title: "Clean the oven", cadence: "once" }])));
    const res = await call("/chores/tell", "POST", { text: "Clean the oven" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { proposals: ChoreProposal[] };
    expect(body.proposals.map((p) => p.title)).toEqual(["Clean the oven"]);
    expect(repo.listChores(db, TZ)).toHaveLength(1);
  });

  it("saves confirmed chores as Cody, working for the person", async () => {
    const res = await app(fakeQuery(json([])))("/chores/tell/confirm", "POST", {
      chores: [
        { title: "Clean the oven", areaId: kitchen.id, assigneeId: null, cadence: "once" },
        { title: "Mow the lawn", areaId: null, assigneeId: sam.id, cadence: "weekly" },
      ],
    });
    expect(res.status).toBe(201);
    const titles = repo.listChores(db, TZ).map((c) => c.title);
    expect(titles).toEqual(expect.arrayContaining(["Clean the oven", "Mow the lawn"]));
    const [latest, before] = repo.listHistory(db, 2);
    expect(latest).toMatchObject({ via: "cody", actorId: alex.id, entity: "chore" });
    expect(before).toMatchObject({ via: "cody", actorId: alex.id, entity: "chore" });
  });

  it("blocks a title with a credential in it, and saves none of the batch", async () => {
    const res = await app(fakeQuery(json([])))("/chores/tell/confirm", "POST", {
      chores: [
        { title: "Clean the oven", areaId: null, assigneeId: null, cadence: "once" },
        { title: "Pay with 4111 1111 1111 1111", areaId: null, assigneeId: null, cadence: "once" },
      ],
    });
    expect(res.status).toBe(422);
    const { error } = (await res.json()) as { error: string };
    expect(error).toMatch(/Chore 2/);
    expect(error).not.toContain("4111");
    expect(repo.listChores(db, TZ).map((c) => c.title)).toEqual(["Take out the bins"]);
  });
});
