// Cody breaks a big chore into steps (issue 90), with a fake Agent SDK.
// CI never calls the API. Invented people and chores. No real family data in
// this repository.

import type { Options } from "@anthropic-ai/claude-agent-sdk";
import { beforeEach, describe, expect, it } from "vitest";
import { BREAKDOWN_MAX_TURNS, breakDownPrompt } from "../server/agent/breakDown.ts";
import type { QueryFn } from "../server/agent/chat.ts";
import { codyTools } from "../server/agent/tools.ts";
import { createApp } from "../server/app.ts";
import type { Calendar } from "../server/calendar.ts";
import type { Config } from "../server/config.ts";
import { type Db, openDb } from "../server/db.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import { undo } from "../server/undo.ts";
import { cleanSteps, MAX_STEP_LENGTH, MAX_STEPS } from "../shared/steps.ts";
import type { Chore, HistoryEntry, StepProposal, User } from "../shared/types.ts";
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
const STEPS = ["Open the garage door", "Carry the boxes out", "Sweep the floor"];
// Shaped like a card number, which the never-store guard refuses.
const SECRET = "Card 4111 1111 1111 1111";

let db: Db;
let alex: User;
let garage: Chore;
let as: repo.Actor;

beforeEach(() => {
  db = openDb(":memory:");
  alex = repo.createUser(db, system, { name: "Alex", tailscaleLogin: "alex@example.com" });
  as = { userId: alex.id, via: "app" };
  garage = repo.createChore(db, system, TZ, {
    title: "Sort the garage",
    areaId: null,
    assigneeId: alex.id,
    cadence: "weekly",
  });
});

const chore = (at = new Date()) =>
  repo.listChores(db, TZ, null, at).find((c) => c.id === garage.id);
const stepCount = () =>
  (db.prepare("SELECT COUNT(*) AS n FROM chore_steps").get() as { n: number }).n;
const lastHistory = () => repo.listHistory(db, 1)[0] as HistoryEntry;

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
        num_turns: 1,
        total_cost_usd: 0.002,
        usage: {
          input_tokens: 300,
          output_tokens: 80,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      };
    })();
  }) as unknown as QueryFn;
}

function app(queryFn: QueryFn = fakeQuery("{}"), overrides: Partial<Config> = {}) {
  const a = createApp(db, { ...config, ...overrides }, memoryNotifier(), calendar, queryFn);
  return (path: string, method = "GET", body?: unknown) =>
    a.request(`/api${path}`, {
      method,
      headers: { "tailscale-user-login": "alex@example.com", "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
}

describe("saving steps", () => {
  it("saves them in order, and history says so", () => {
    const saved = repo.saveChoreSteps(db, as, TZ, garage.id, STEPS);
    expect(saved.steps.map((s) => s.text)).toEqual(STEPS);
    expect(saved.steps.every((s) => !s.done)).toBe(true);
    expect(lastHistory()).toMatchObject({
      entity: "chore",
      action: "steps",
      summary: '"Sort the garage" has 3 steps',
      undoable: true,
    });
  });

  it("makes the first step the chore's first step when none is set", () => {
    expect(repo.saveChoreSteps(db, as, TZ, garage.id, STEPS).firstStep).toBe(
      "Open the garage door",
    );
  });

  it("keeps a first step the person already set", () => {
    repo.updateChore(db, as, TZ, garage.id, { firstStep: "Put on old shoes" });
    expect(repo.saveChoreSteps(db, as, TZ, garage.id, STEPS).firstStep).toBe("Put on old shoes");
  });

  it("refuses a secret and saves none of the steps", () => {
    expect(() => repo.saveChoreSteps(db, as, TZ, garage.id, [...STEPS, SECRET])).toThrow(/secret/);
    expect(stepCount()).toBe(0);
    expect(chore()?.firstStep).toBeNull();
  });

  it("replaces the list, keeps ticks on unchanged steps, and clears with an empty list", () => {
    const first = repo.saveChoreSteps(db, as, TZ, garage.id, STEPS);
    repo.tickChoreStep(db, as, TZ, garage.id, first.steps[1]?.id as number, true);
    const edited = repo.saveChoreSteps(db, as, TZ, garage.id, [
      "Carry the boxes out",
      "Hose down the floor",
    ]);
    expect(edited.steps.map((s) => [s.text, s.done])).toEqual([
      ["Carry the boxes out", true],
      ["Hose down the floor", false],
    ]);
    expect(repo.saveChoreSteps(db, as, TZ, garage.id, []).steps).toEqual([]);
    expect(lastHistory().summary).toBe('Cleared the steps on "Sort the garage"');
  });

  it("can be undone from history", () => {
    repo.saveChoreSteps(db, as, TZ, garage.id, STEPS);
    repo.saveChoreSteps(db, as, TZ, garage.id, ["Hire a skip"]);
    undo(db, as, TZ, lastHistory().id);
    expect(chore()?.steps.map((s) => s.text)).toEqual(STEPS);
    // Undo puts back the steps only. The first step stays as it was.
    expect(chore()?.firstStep).toBe("Open the garage door");
  });
});

describe("ticking steps", () => {
  it("ticks and unticks a step, and history records each", () => {
    const [step] = repo.saveChoreSteps(db, as, TZ, garage.id, STEPS).steps;
    const ticked = repo.tickChoreStep(db, as, TZ, garage.id, step?.id as number, true);
    expect(ticked.steps[0]?.done).toBe(true);
    expect(lastHistory()).toMatchObject({
      entity: "chore_step",
      action: "tick",
      summary: 'Alex ticked "Open the garage door" on "Sort the garage"',
    });
    const unticked = repo.tickChoreStep(db, as, TZ, garage.id, step?.id as number, false);
    expect(unticked.steps[0]?.done).toBe(false);
    expect(lastHistory().action).toBe("untick");
  });

  it("does not complete the chore when every step is ticked", () => {
    const { steps } = repo.saveChoreSteps(db, as, TZ, garage.id, STEPS);
    for (const step of steps) repo.tickChoreStep(db, as, TZ, garage.id, step.id, true);
    const after = chore();
    expect(after?.steps.every((s) => s.done)).toBe(true);
    expect(after?.due).toBe(true);
    expect(after?.lastDoneAt).toBeNull();
  });

  it("refuses a step from another chore", () => {
    const other = repo.createChore(db, system, TZ, {
      title: "Wash the car",
      areaId: null,
      assigneeId: null,
      cadence: "weekly",
    });
    const [step] = repo.saveChoreSteps(db, as, TZ, garage.id, STEPS).steps;
    expect(() => repo.tickChoreStep(db, as, TZ, other.id, step?.id as number, true)).toThrow(
      repo.NotFoundError,
    );
  });
});

describe("steps reset when the chore comes due again", () => {
  /** Set a step's tick and the chore's completion to known times. */
  function setup(tickedAt: string, doneAt: string) {
    const [step] = repo.saveChoreSteps(db, as, TZ, garage.id, STEPS).steps;
    db.prepare("UPDATE chore_steps SET done_at = ? WHERE id = ?").run(tickedAt, step?.id ?? 0);
    db.prepare("INSERT INTO completions (chore_id, user_id, done_at) VALUES (?, ?, ?)").run(
      garage.id,
      alex.id,
      doneAt,
    );
  }

  it("keeps ticks while the chore is done", () => {
    setup("2026-11-30T18:00:00Z", "2026-11-30T19:00:00Z");
    const days = chore(new Date("2026-12-03T20:00:00Z"));
    expect(days?.due).toBe(false);
    expect(days?.steps[0]?.done).toBe(true);
  });

  it("clears ticks from the last round on the next due day", () => {
    setup("2026-11-30T18:00:00Z", "2026-11-30T19:00:00Z");
    const next = chore(new Date("2026-12-07T20:00:00Z"));
    expect(next?.due).toBe(true);
    expect(next?.steps[0]?.done).toBe(false);
  });

  it("keeps a tick made after the last completion", () => {
    setup("2026-12-07T18:00:00Z", "2026-11-30T19:00:00Z");
    expect(chore(new Date("2026-12-07T20:00:00Z"))?.steps[0]?.done).toBe(true);
  });
});

describe("the Break it down endpoint", () => {
  it("proposes steps from one locked-down turn and saves nothing", async () => {
    const calls: Call[] = [];
    const answer = `Here you go:\n\`\`\`json\n${JSON.stringify({ steps: [...STEPS, " ", STEPS[0]] })}\n\`\`\``;
    const res = await app(fakeQuery(answer, calls))(`/chores/${garage.id}/breakdown`, "POST", {
      detail: "few",
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ steps: STEPS });
    expect(stepCount()).toBe(0);
    expect(db.prepare("SELECT kind, outcome FROM agent_runs").get()).toEqual({
      kind: "breakdown",
      outcome: "success",
    });

    const [call] = calls;
    expect(call?.prompt).toContain("Chore: Sort the garage");
    const o = call?.options as Options;
    expect(o.maxTurns).toBe(BREAKDOWN_MAX_TURNS);
    expect(o.maxTurns).toBe(1);
    expect(o.tools).toEqual([]);
    expect(o.settingSources).toEqual([]);
    expect(o.persistSession).toBe(false);
    expect(o.systemPrompt).toBe(breakDownPrompt("few"));
    const signal = new AbortController().signal;
    const check = (name: string) => o.canUseTool?.(name, {}, { signal, toolUseID: "t" } as never);
    expect(await check("mcp__cody__add_chore")).toMatchObject({ behavior: "deny" });
    expect(await check("Bash")).toMatchObject({ behavior: "deny" });
  });

  it("asks for the step count that matches the detail level", () => {
    expect(breakDownPrompt("few")).toContain("3 or 4 steps");
    expect(breakDownPrompt("many")).toContain("8 to 12 steps");
  });

  it("says so when the answer isn't usable", async () => {
    const res = await app(fakeQuery("I can't help with that."))(
      `/chores/${garage.id}/breakdown`,
      "POST",
      { detail: "some" },
    );
    expect(res.status).toBe(424);
    expect(db.prepare("SELECT outcome FROM agent_runs").get()).toEqual({ outcome: "bad_answer" });
  });

  it("says so when Cody isn't set up", async () => {
    const res = await app(fakeQuery("{}"), { anthropicApiKey: null })(
      `/chores/${garage.id}/breakdown`,
      "POST",
      { detail: "some" },
    );
    expect(res.status).toBe(424);
  });

  it("passes the person's steer to Cody as a note in the request", async () => {
    const calls: Call[] = [];
    const answer = JSON.stringify({ steps: STEPS });
    const res = await app(fakeQuery(answer, calls))(`/chores/${garage.id}/breakdown`, "POST", {
      detail: "few",
      hint: "  I only have 10 minutes  ",
    });
    expect(res.status).toBe(200);
    expect(calls[0]?.prompt).toContain("The person's note: I only have 10 minutes");
    // The system prompt says how to treat the note, and it is not where the note goes.
    expect(calls[0]?.options.systemPrompt).not.toContain("10 minutes");
  });

  it("leaves the note out when there is none", async () => {
    const calls: Call[] = [];
    await app(fakeQuery(JSON.stringify({ steps: STEPS }), calls))(
      `/chores/${garage.id}/breakdown`,
      "POST",
      { detail: "some", hint: "   " },
    );
    expect(calls[0]?.prompt).not.toContain("The person's note");
  });

  it("refuses a steer with a secret in it, before calling Cody", async () => {
    const calls: Call[] = [];
    const res = await app(fakeQuery(JSON.stringify({ steps: STEPS }), calls))(
      `/chores/${garage.id}/breakdown`,
      "POST",
      { detail: "some", hint: SECRET },
    );
    expect(res.status).toBe(422);
    expect(calls).toHaveLength(0);
  });

  it("refuses a steer that is too long", async () => {
    const res = await app()(`/chores/${garage.id}/breakdown`, "POST", {
      detail: "some",
      hint: "x".repeat(501),
    });
    expect(res.status).toBe(400);
  });

  it("404s for a chore that doesn't exist, and 400s for an unknown detail", async () => {
    const call = app();
    expect((await call("/chores/999/breakdown", "POST", { detail: "some" })).status).toBe(404);
    expect((await call(`/chores/${garage.id}/breakdown`, "POST", { detail: "lots" })).status).toBe(
      400,
    );
  });
});

describe("the steps endpoints", () => {
  it("save the accepted steps as Cody's work when Cody proposed them", async () => {
    const res = await app()(`/chores/${garage.id}/steps`, "PUT", { steps: STEPS, fromCody: true });
    expect(res.status).toBe(200);
    const saved = (await res.json()) as Chore;
    expect(saved.steps.map((s) => s.text)).toEqual(STEPS);
    expect(saved.firstStep).toBe("Open the garage door");
    const entry = repo.listHistory(db, 5).find((h) => h.action === "steps");
    expect(entry?.via).toBe("cody");
    expect(entry?.actorId).toBe(alex.id);
  });

  it("refuse a secret, a step that is too long, and too many steps", async () => {
    const call = app();
    const put = (steps: string[]) => call(`/chores/${garage.id}/steps`, "PUT", { steps });
    expect((await put([SECRET])).status).toBe(422);
    expect((await put(["x".repeat(MAX_STEP_LENGTH + 1)])).status).toBe(400);
    expect((await put(Array.from({ length: MAX_STEPS + 1 }, (_, i) => `Step ${i}`))).status).toBe(
      400,
    );
    expect(stepCount()).toBe(0);
  });

  it("tick a step, and the chore list shows it", async () => {
    const call = app();
    const saved = (await (
      await call(`/chores/${garage.id}/steps`, "PUT", { steps: STEPS })
    ).json()) as Chore;
    const stepId = saved.steps[2]?.id;
    const res = await call(`/chores/${garage.id}/steps/${stepId}`, "PATCH", { done: true });
    expect(res.status).toBe(200);
    const listed = (await (await call("/chores")).json()) as Chore[];
    expect(listed[0]?.steps.map((s) => s.done)).toEqual([false, false, true]);
  });
});

describe("the chat's break_down_chore tool", () => {
  function run(args: Record<string, unknown>) {
    const proposals: StepProposal[] = [];
    const tool = codyTools({
      db,
      timezone: TZ,
      notifier: memoryNotifier(),
      calendar,
      user: alex,
      onSteps: (p) => proposals.push(p),
    }).find((t) => t.name === "break_down_chore");
    if (!tool) throw new Error("no break_down_chore tool");
    // biome-ignore lint/suspicious/noExplicitAny: the tool checks its own input
    return { result: tool.handler(args as any, undefined), proposals };
  }

  it("proposes steps for the chat to show, and saves nothing", async () => {
    const { result, proposals } = run({
      chore_id: garage.id,
      steps: [...STEPS, ""],
    });
    const value = JSON.parse(((await result).content[0] as { text: string }).text);
    expect(value).toMatchObject({ proposed: STEPS, saved: false });
    expect(proposals).toEqual([
      { choreId: garage.id, choreTitle: "Sort the garage", steps: STEPS },
    ]);
    expect(stepCount()).toBe(0);
    expect(chore()?.firstStep).toBeNull();
  });

  it("says so for a chore that doesn't exist", async () => {
    const { result, proposals } = run({ chore_id: 999, steps: STEPS });
    expect((await result).isError).toBe(true);
    expect(proposals).toEqual([]);
  });
});

describe("cleanSteps", () => {
  it("trims, drops blanks and repeats, and caps length and count", () => {
    expect(cleanSteps(["  Open  the door ", "", "open the door", "Sweep"])).toEqual([
      "Open the door",
      "Sweep",
    ]);
    expect(cleanSteps(["y".repeat(150)])[0]).toHaveLength(MAX_STEP_LENGTH);
    expect(cleanSteps(Array.from({ length: 30 }, (_, i) => `Step ${i}`))).toHaveLength(MAX_STEPS);
  });
});
