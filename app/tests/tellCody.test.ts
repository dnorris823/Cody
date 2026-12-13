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
import { ALWAYS } from "../shared/choreDates.ts";
import type { Area, Chore, ChoreProposal, TellCodyProposals, User } from "../shared/types.ts";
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
    const { chores: proposals } = await proposeChores(deps(fakeQuery(answer)), alex, PARAGRAPH);
    expect(proposals).toEqual<ChoreProposal[]>([
      {
        title: "Empty the dishwasher",
        areaId: kitchen.id,
        assigneeId: null,
        cadence: "daily",
        everyDays: null,
        weekday: null,
        ...ALWAYS,
        flexible: false,
        note: null,
        duplicateOf: null,
        newArea: null,
      },
      {
        title: "Clean the oven",
        areaId: kitchen.id,
        assigneeId: null,
        cadence: "once",
        everyDays: null,
        weekday: null,
        ...ALWAYS,
        flexible: false,
        note: null,
        duplicateOf: null,
        newArea: null,
      },
      {
        title: "Mow the lawn",
        areaId: null,
        assigneeId: sam.id,
        cadence: "weekly",
        everyDays: null,
        weekday: null,
        ...ALWAYS,
        flexible: false,
        note: null,
        duplicateOf: null,
        newArea: null,
      },
    ]);
  });

  it("saves nothing but the run's cost", async () => {
    const answer = json([{ title: "Clean the oven", cadence: "once" }]);
    await proposeChores(deps(fakeQuery(answer)), alex, "Clean the oven");
    expect(repo.listChores(db, TZ, null)).toHaveLength(1);
    const run = db.prepare("SELECT kind, outcome FROM agent_runs").get();
    expect(run).toEqual({ kind: "tell", outcome: "success" });
  });

  it("flags duplicates, whether the model spots them or not", async () => {
    const answer = json([
      { title: "Empty the bins", cadence: "weekly", duplicate_of: bins.id },
      { title: "take out the BINS!", cadence: "weekly", duplicate_of: null },
      { title: "Clean the oven", cadence: "once", duplicate_of: null },
    ]);
    const { chores: proposals } = await proposeChores(
      deps(fakeQuery(answer)),
      alex,
      "bins, bins, oven",
    );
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
    const { chores: proposals } = await proposeChores(deps(fakeQuery(answer)), alex, "oven");
    expect(proposals).toEqual([
      {
        title: "Clean the oven",
        areaId: null,
        assigneeId: null,
        cadence: "once",
        everyDays: null,
        weekday: null,
        ...ALWAYS,
        flexible: false,
        note: null,
        duplicateOf: null,
        newArea: null,
      },
    ]);
  });

  it("reads JSON the model wrapped in a code fence", async () => {
    const answer = `\`\`\`json\n${json([{ title: "Clean the oven", cadence: "once" }])}\n\`\`\``;
    const { chores: proposals } = await proposeChores(deps(fakeQuery(answer)), alex, "oven");
    expect(proposals).toHaveLength(1);
  });

  it("ignores the chat style, which is for chat replies only", async () => {
    repo.setSetting(db, system, { userId: alex.id }, "chatStyle", "theme");
    repo.setSetting(db, system, { userId: alex.id }, "theme", "jet-age");
    const calls: Call[] = [];
    await proposeChores(deps(fakeQuery(json([]), calls)), alex, "Clean the oven");
    expect(String(calls[0]?.options.systemPrompt)).not.toContain("Your voice");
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
    const body = (await res.json()) as TellCodyProposals;
    expect(body.chores.map((p) => p.title)).toEqual(["Clean the oven"]);
    expect(body.areas).toEqual([]);
    expect(repo.listChores(db, TZ, null)).toHaveLength(1);
  });

  it("saves confirmed chores as Cody, working for the person", async () => {
    const res = await app(fakeQuery(json([])))("/chores/tell/confirm", "POST", {
      chores: [
        { title: "Clean the oven", areaId: kitchen.id, assigneeId: null, cadence: "once" },
        { title: "Mow the lawn", areaId: null, assigneeId: sam.id, cadence: "weekly" },
      ],
    });
    expect(res.status).toBe(201);
    const titles = repo.listChores(db, TZ, null).map((c) => c.title);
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
    expect(repo.listChores(db, TZ, null).map((c) => c.title)).toEqual(["Take out the bins"]);
  });
});

describe("new areas from Tell Cody", () => {
  const answerWith = (areas: unknown[], chores: unknown[]) => JSON.stringify({ areas, chores });

  it("proposes a new area, and chores that go in it", async () => {
    const answer = answerWith(
      [{ name: "Garage", owner_id: sam.id, duplicate_of: null }],
      [
        { title: "Sweep the garage", new_area: "garage", cadence: "weekly" },
        { title: "Wipe the counters", area_id: kitchen.id, cadence: "daily" },
      ],
    );
    const proposals = await proposeChores(deps(fakeQuery(answer)), alex, "Add a garage area");
    expect(proposals.areas).toEqual([{ name: "Garage", ownerId: sam.id, duplicateOf: null }]);
    expect(proposals.chores.map((c) => [c.title, c.areaId, c.newArea])).toEqual([
      ["Sweep the garage", null, "Garage"],
      ["Wipe the counters", kitchen.id, null],
    ]);
  });

  it("flags an area that already exists, and files its chores there", async () => {
    const answer = answerWith(
      [{ name: "the kitchen", owner_id: 99 }],
      [{ title: "Descale the kettle", new_area: "Kitchen", cadence: "once" }],
    );
    const proposals = await proposeChores(deps(fakeQuery(answer)), alex, "kitchen");
    expect(proposals.areas).toEqual([
      { name: "the kitchen", ownerId: null, duplicateOf: { id: kitchen.id, name: "Kitchen" } },
    ]);
    expect(proposals.chores[0]).toMatchObject({ areaId: kitchen.id, newArea: null });
  });

  it("drops a new_area that names no proposed or existing area", async () => {
    const answer = answerWith(
      [],
      [{ title: "Fix the shed door", new_area: "Shed", cadence: "once" }],
    );
    const proposals = await proposeChores(deps(fakeQuery(answer)), alex, "shed");
    expect(proposals.chores[0]).toMatchObject({ areaId: null, newArea: null });
  });

  it("reads an answer with no areas key", async () => {
    const proposals = await proposeChores(
      deps(fakeQuery(json([{ title: "Clean the oven", cadence: "once" }]))),
      alex,
      "oven",
    );
    expect(proposals.areas).toEqual([]);
  });
});

describe("confirming new areas", () => {
  function confirm(body: unknown) {
    const a = createApp(db, config, memoryNotifier(), calendar, fakeQuery(json([])));
    return a.request("/api/chores/tell/confirm", {
      method: "POST",
      headers: { "tailscale-user-login": "alex@example.com", "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("adds the area first, then files chores into it, all as Cody", async () => {
    const res = await confirm({
      areas: [{ name: "Garage", ownerId: sam.id }],
      chores: [
        {
          title: "Sweep the garage",
          areaId: null,
          assigneeId: null,
          cadence: "weekly",
          newArea: "Garage",
        },
      ],
    });
    expect(res.status).toBe(201);
    const garage = repo.listAreas(db).find((a) => a.name === "Garage");
    expect(garage).toMatchObject({ ownerId: sam.id });
    const sweep = repo.listChores(db, TZ, null).find((c) => c.title === "Sweep the garage");
    expect(sweep).toMatchObject({ areaId: garage?.id, effectiveAssigneeId: sam.id });
    const [latest, before] = repo.listHistory(db, 2);
    expect(before).toMatchObject({ via: "cody", entity: "area" });
    expect(latest).toMatchObject({ via: "cody", entity: "chore" });
  });

  it("adds just an area", async () => {
    const res = await confirm({ areas: [{ name: "Garage", ownerId: null }] });
    expect(res.status).toBe(201);
    expect(repo.listAreas(db).map((a) => a.name)).toContain("Garage");
  });

  it("reuses an area that already exists by that name", async () => {
    await confirm({ areas: [{ name: "kitchen", ownerId: null }] });
    expect(repo.listAreas(db).map((a) => a.name)).toEqual(["Kitchen"]);
  });

  it("files a chore with no area when its new area wasn't confirmed", async () => {
    await confirm({
      chores: [
        {
          title: "Sweep the garage",
          areaId: null,
          assigneeId: null,
          cadence: "weekly",
          newArea: "Garage",
        },
      ],
    });
    const sweep = repo.listChores(db, TZ, null).find((c) => c.title === "Sweep the garage");
    expect(sweep?.areaId).toBeNull();
  });

  it("refuses an empty confirm", async () => {
    expect((await confirm({ areas: [], chores: [] })).status).toBe(400);
  });

  it("blocks an area name with a credential in it, and saves none of the batch", async () => {
    const res = await confirm({
      areas: [{ name: "Card 4111 1111 1111 1111", ownerId: null }],
      chores: [{ title: "Clean the oven", areaId: null, assigneeId: null, cadence: "once" }],
    });
    expect(res.status).toBe(422);
    const { error } = (await res.json()) as { error: string };
    expect(error).toMatch(/Area 1/);
    expect(error).not.toContain("4111");
    expect(repo.listAreas(db).map((a) => a.name)).toEqual(["Kitchen"]);
    expect(repo.listChores(db, TZ, null).map((c) => c.title)).toEqual(["Take out the bins"]);
  });
});

describe("how often Tell Cody proposes", () => {
  const one = async (chore: Record<string, unknown>) => {
    const answer = json([{ title: "Take out the trash", area_id: null, ...chore }]);
    const { chores } = await proposeChores(deps(fakeQuery(answer)), alex, PARAGRAPH);
    return chores[0] as ChoreProposal;
  };

  it("keeps a weekly chore's day", async () => {
    expect(await one({ cadence: "weekly", weekday: "tuesday" })).toMatchObject({
      cadence: "weekly",
      weekday: 2,
      everyDays: null,
    });
  });

  it("keeps every N days, and a month as 30", async () => {
    expect(await one({ cadence: "every", every_days: 30, flexible: true })).toMatchObject({
      cadence: "every",
      everyDays: 30,
      flexible: true,
    });
  });

  it("falls back to weekly, and says so, when N is missing or out of range", async () => {
    const proposal = await one({ cadence: "every", every_days: 90 });
    expect(proposal).toMatchObject({ cadence: "weekly", everyDays: null });
    expect(proposal.note).toMatch(/weekly/);
  });

  it("passes on what Cody couldn't match", async () => {
    const note = "Twice a week isn't a choice, so this is every 3 days.";
    expect((await one({ cadence: "every", every_days: 3, note })).note).toBe(note);
  });

  it("drops a day from a chore that isn't weekly", async () => {
    expect((await one({ cadence: "daily", weekday: "friday" })).weekday).toBeNull();
  });

  it("turns April to October into a season", async () => {
    const proposal = await one({ cadence: "weekly", season_from: "04-01", season_to: "10-31" });
    expect(proposal).toMatchObject({
      ...ALWAYS,
      cadence: "weekly",
      seasonFrom: "04-01",
      seasonTo: "10-31",
      note: null,
    });
  });

  it("keeps exact dates, with one end open", async () => {
    expect(await one({ cadence: "daily", ends_on: "2027-06-05" })).toMatchObject({
      ...ALWAYS,
      endsOn: "2027-06-05",
      note: null,
    });
  });

  it("drops dates it can't save, and says so", async () => {
    for (const dates of [
      { starts_on: "2027-02-30" },
      { starts_on: "2027-06-05", ends_on: "2027-06-01" },
      { season_from: "04-01" },
      { season_from: "04-01", season_to: "October" },
      { season_from: "04-01", season_to: "10-31", starts_on: "2027-06-05" },
    ]) {
      const proposal = await one({ cadence: "weekly", ...dates });
      expect(proposal).toMatchObject(ALWAYS);
      expect(proposal.note).toMatch(/Always/);
    }
  });

  it("keeps both dates of a task, and leaves a repeating chore's dates off it", async () => {
    const both = { starts_on: "2027-06-01", due_on: "2027-06-05" };
    expect(
      await one({ cadence: "once", ...both, ends_on: "2027-06-09", season_from: "04-01" }),
    ).toMatchObject({ ...ALWAYS, startsOn: "2027-06-01", dueOn: "2027-06-05", note: null });
    expect(await one({ cadence: "once" })).toMatchObject({ ...ALWAYS, note: null });
    expect(await one({ cadence: "weekly", due_on: "2027-06-05" })).toMatchObject(ALWAYS);
  });

  it("drops a task's date it can't save, and says so", async () => {
    const noDue = await one({ cadence: "once", due_on: "June 5" });
    expect(noDue).toMatchObject(ALWAYS);
    expect(noDue.note).toMatch(/no due day/);
    const late = await one({ cadence: "once", starts_on: "2027-06-09", due_on: "2027-06-05" });
    expect(late).toMatchObject({ ...ALWAYS, dueOn: "2027-06-05" });
    expect(late.note).toMatch(/shows right away/);
  });
});
