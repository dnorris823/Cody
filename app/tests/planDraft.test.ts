// Cody drafts a plan (issue 202), with a fake Agent SDK. CI never calls the API.
// Invented people, plans and tasks only.

import type { Options } from "@anthropic-ai/claude-agent-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answer, type QueryFn } from "../server/agent/chat.ts";
import {
  DRAFT_MAX_BUDGET_USD,
  DRAFT_MAX_TURNS,
  draftPlan,
  draftPrompt,
} from "../server/agent/draftPlan.ts";
import { type DraftRequest, planTools } from "../server/agent/tools.ts";
import { createApp } from "../server/app.ts";
import type { Calendar } from "../server/calendar.ts";
import { createPlan, listPlans } from "../server/plans.ts";
import { listPlanTemplates } from "../server/planTemplates.ts";
import * as repo from "../server/repo.ts";
import { MAX_DRAFT_TASKS, MAX_NEW_PLAN_TASKS } from "../shared/planDraft.ts";
import type { ChatEvent, Chore, Plan, PlanDraft } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

const tz = testConfig.timezone;
// A fake key in the right shape. Never a real one.
const config = { ...testConfig, anthropicApiKey: "test-key" };
const calendar: Calendar = {
  eventsBetween: async () => [],
  range: async () => ({ status: "not-connected" }),
  yearAhead: async () => ({ from: "2027-05-03", to: "2028-05-03", events: [] }),
  details: async () => ({ status: "not-found" }),
};
const FAKE_CARD = "4111 1111 1111 1111";

let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  // Monday, May 3, 2027, midday in Los Angeles.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-05-03T20:00:00Z") });
  t = makeApp();
});
afterEach(() => {
  vi.useRealTimers();
});

interface Call {
  prompt: string;
  options: Options;
}

/** A fake run: one assistant message with the given text, then a result. */
function fakeQuery(text: string, calls: Call[] = [], subtype = "success"): QueryFn {
  return ((params: Call) => {
    calls.push(params);
    return (async function* () {
      yield { type: "assistant", message: { content: [{ type: "text", text }] } };
      yield {
        type: "result",
        subtype,
        num_turns: 2,
        total_cost_usd: 0.02,
        usage: {
          input_tokens: 7000,
          output_tokens: 1200,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      };
    })();
  }) as unknown as QueryFn;
}

type RawTask = Record<string, unknown> & { title: string };

/** An answer about an invented week at the coast. */
const answerWith = (tasks: RawTask[], event: Record<string, unknown> = {}) =>
  JSON.stringify({
    title: "Beach trip",
    kind: "trip",
    event_on: "2027-06-12",
    ends_on: "2027-06-19",
    note: null,
    tasks,
    ...event,
  });

const TRIP: RawTask[] = [
  { n: 1, title: "Unpack and start the laundry", days_before: null, days_after: 1 },
  { n: 2, title: "Book the travel", days_before: 35, show_days: 14, minutes: 45 },
  { n: 3, title: "Check in online", days_before: 1, show_days: 1, waits_for: [2] },
  {
    n: 4,
    title: "Pack the clothes",
    days_before: 2,
    steps: ["Alex's clothes", "Sam's clothes", " "],
  },
];

const ask = (
  text: string,
  request: Partial<DraftRequest> = {},
  calls: Call[] = [],
): Promise<PlanDraft> =>
  draftPlan({ db: t.db, config, calendar, queryFn: fakeQuery(text, calls) }, t.alex, {
    text: "We're going to the coast on June 12 for a week",
    ...request,
  });

const runs = () =>
  t.db.prepare("SELECT user_id, kind, outcome, cost_usd FROM agent_runs").all() as unknown[];

const titles = (draft: PlanDraft) => draft.tasks.map((task) => task.title);

describe("a draft", () => {
  it("puts the tasks in date order, counted from the first day", async () => {
    const draft = await ask(`\`\`\`json\n${answerWith(TRIP)}\n\`\`\``);
    expect(draft).toMatchObject({
      title: "Beach trip",
      kind: "trip",
      eventOn: "2027-06-12",
      endsOn: "2027-06-19",
    });
    expect(draft.tasks.map((x) => [x.title, x.dueOffset, x.showDays])).toEqual([
      ["Book the travel", -35, 14],
      ["Pack the clothes", -2, 7],
      ["Check in online", -1, 1],
      // One day after the trip, which is 7 days long.
      ["Unpack and start the laundry", 8, 7],
    ]);
    expect(draft.tasks[1]?.steps).toEqual(["Alex's clothes", "Sam's clothes"]);
    // "Check in online" waits for the first task, wherever the sort put it.
    expect(draft.tasks[2]?.waitsFor).toEqual([0]);
  });

  it("saves nothing but the run's cost", async () => {
    const before = repo.listHistory(t.db, 100, t.alex.id).length;
    await ask(answerWith(TRIP));
    expect(listPlans(t.db)).toEqual([]);
    expect(repo.listChores(t.db, tz, t.alex.id)).toEqual([]);
    expect(repo.listHistory(t.db, 100, t.alex.id)).toHaveLength(before);
    expect(runs()).toEqual([
      { user_id: t.alex.id, kind: "plan", outcome: "success", cost_usd: 0.02 },
    ]);
  });

  it.each([
    ["words", "Sure! Here are some ideas for your trip."],
    ["broken JSON", '{"title": "Beach trip", "tasks": ['],
    ["no tasks", answerWith([])],
    ["the wrong shape", JSON.stringify({ chores: [{ title: "Pack" }] })],
  ])("fails with a sentence when the answer is %s", async (_what, text) => {
    await expect(ask(text)).rejects.toThrow(
      "Cody couldn't write that list. Try again, or make the plan without Cody.",
    );
    expect(runs()).toMatchObject([{ kind: "plan", outcome: "bad_answer", cost_usd: 0.02 }]);
  });

  it("says so when a run hits its limit, even though the SDK then throws", async () => {
    const limited = (() =>
      (async function* () {
        yield* fakeQuery("", [], "error_max_turns")({ prompt: "" });
        throw new Error("Reached maximum number of turns (3)");
      })()) as unknown as QueryFn;
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    await expect(
      draftPlan({ db: t.db, config, calendar, queryFn: limited }, t.alex, { text: "A trip" }),
    ).rejects.toThrow("Cody couldn't write that list.");
    expect(runs()).toMatchObject([{ outcome: "error_max_turns", cost_usd: 0.02 }]);
  });

  it("turns an unknown person into nobody, and drops a tag that doesn't exist", async () => {
    const outside = repo.createTag(
      t.db,
      { userId: null, via: "system" },
      { name: "Outside", color: "#3f8f5a", points: 0, goesFirst: false },
    );
    const minimum = repo.listTags(t.db).find((x) => x.builtin)?.id;
    const { tasks } = await ask(
      answerWith([
        { title: "Check the tent", days_before: 9, person_id: 999, tag_ids: [outside.id, 999] },
        { title: "Buy fuel", days_before: 8, person_id: t.sam.id, tag_ids: [minimum, outside.id] },
      ]),
    );
    expect(tasks.map((x) => x.suggestedId)).toEqual([null, t.sam.id]);
    // Minimum is for a hard evening's chores, so a plan never gets it.
    expect(tasks.map((x) => x.tagIds)).toEqual([[outside.id], [outside.id]]);
  });

  it("breaks a circle of waits, and drops one that points nowhere or at a later task", async () => {
    const { tasks } = await ask(
      answerWith([
        { n: 1, title: "Wash the clothes", days_before: 4, waits_for: [3, 1, 99] },
        { n: 2, title: "Dry the clothes", days_before: 4, waits_for: [1, 1] },
        { n: 3, title: "Fold the clothes", days_before: 4, waits_for: [2] },
        { n: 4, title: "Buy a suitcase", days_before: 20, waits_for: [1] },
      ]),
    );
    expect(tasks.map((x) => [x.title, x.waitsFor])).toEqual([
      ["Buy a suitcase", []],
      ["Wash the clothes", [3]],
      ["Dry the clothes", [1]],
      // It would have closed the circle.
      ["Fold the clothes", []],
    ]);
  });

  it("keeps at most 25 tasks, and one of each title", async () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      title: `Task ${i}`,
      days_before: 40 - i,
    }));
    const draft = await ask(answerWith([{ title: "task 0!", days_before: 50 }, ...many]));
    expect(draft.tasks).toHaveLength(MAX_DRAFT_TASKS);
    expect(titles(draft)[0]).toBe("task 0!");
    expect(titles(draft)).not.toContain("Task 0");
  });

  it("repairs numbers that make no sense", async () => {
    const { tasks } = await ask(
      answerWith([
        { title: "Far away", days_before: 5000, show_days: -3, minutes: 0 },
        { title: "Halves", days_before: 2.4, show_days: 1.6, minutes: "long" },
        { title: "No day" },
      ]),
    );
    expect(tasks.map((x) => [x.dueOffset, x.showDays, x.estimateMinutes])).toEqual([
      [-366, 0, null],
      [-2, 2, null],
      [0, 7, null],
    ]);
  });
});

describe("the day of the event", () => {
  it.each([
    ["nobody said", null, null],
    ["it isn't a real day", "2027-02-30", null],
    ["it has passed", "2026-06-12", "2026-06-19"],
    ["it is years off", "2035-06-12", null],
  ])("stays blank when %s, so the sheet asks", async (_why, event_on, ends_on) => {
    const draft = await ask(answerWith(TRIP, { event_on, ends_on }));
    expect([draft.eventOn, draft.endsOn]).toEqual([null, null]);
    expect(draft.tasks.at(-1)?.dueOffset).toBe(1);
  });

  it("comes from the request when it is known, whatever the model answers", async () => {
    const calls: Call[] = [];
    const draft = await ask(
      answerWith(TRIP, { event_on: "2027-07-01", ends_on: "2027-07-03" }),
      { eventOn: "2027-08-02", endsOn: "2027-08-04" },
      calls,
    );
    expect([draft.eventOn, draft.endsOn]).toEqual(["2027-08-02", "2027-08-04"]);
    expect(draft.tasks.at(-1)?.dueOffset).toBe(3);
    expect(calls[0]?.prompt).toContain(
      "The first day is 2027-08-02 and the last day is 2027-08-04.",
    );
  });

  it("drops a last day that comes before the first", async () => {
    const draft = await ask(answerWith(TRIP, { ends_on: "2027-06-01" }));
    expect(draft.endsOn).toBe("2027-06-12");
  });
});

describe("the run", () => {
  it("has read-only lookups, no built-in tools, and the issue's limits", async () => {
    const calls: Call[] = [];
    await ask(answerWith(TRIP), {}, calls);
    const options = calls[0]?.options as Options;
    expect(options).toMatchObject({
      tools: [],
      maxTurns: DRAFT_MAX_TURNS,
      maxBudgetUsd: DRAFT_MAX_BUDGET_USD,
      settingSources: [],
      persistSession: false,
    });
    expect([DRAFT_MAX_TURNS, DRAFT_MAX_BUDGET_USD]).toEqual([3, 0.15]);
    const names = planTools({ db: t.db, timezone: tz, calendar }).map((x) => x.name);
    expect(names).toEqual(["list_tags", "find_events", "list_plan_templates", "list_open_work"]);

    const use = (name: string) =>
      options.canUseTool?.(name, {}, { signal: new AbortController().signal } as never);
    for (const name of ["WebSearch", "Bash", "mcp__cody__add_chore", "mcp__cody__draft_plan"]) {
      expect(await use(name)).toMatchObject({ behavior: "deny" });
    }
    expect(await use("mcp__cody__find_events")).toMatchObject({ behavior: "allow" });
    // A second search would use up the turns.
    expect(await use("mcp__cody__find_events")).toMatchObject({ behavior: "deny" });
  });

  it("works with nobody asking, as a scheduled job does", async () => {
    const calls: Call[] = [];
    const queryFn = fakeQuery(answerWith(TRIP), calls);
    const draft = await draftPlan({ db: t.db, config, calendar, queryFn }, null, {
      text: "Beach trip",
      eventOn: "2027-06-12",
      endsOn: "2027-06-19",
    });
    expect(draft.tasks).toHaveLength(4);
    expect(calls[0]?.prompt).toContain("This is on the calendar:");
    expect(runs()).toMatchObject([{ user_id: null, kind: "plan" }]);
  });

  it("never sends a secret, and never runs without a key", async () => {
    const calls: Call[] = [];
    await expect(ask(answerWith(TRIP), { text: `Pay with ${FAKE_CARD}` }, calls)).rejects.toThrow(
      /looks like a secret/,
    );
    await expect(
      draftPlan({ db: t.db, config: testConfig, calendar, queryFn: fakeQuery("", calls) }, t.alex, {
        text: "A trip",
      }),
    ).rejects.toThrow("Cody isn't set up.");
    expect(calls).toEqual([]);
    expect(runs()).toEqual([]);
  });

  it("tells the model today's date and to ask for a day it doesn't know", () => {
    const prompt = draftPrompt([t.alex, t.sam], "2027-05-03");
    expect(prompt).toContain("Today is Monday, 2027-05-03.");
    expect(prompt).toContain("Never guess a day.");
  });

  it("sees who has what on their plate, and the open tasks", async () => {
    const actor: repo.Actor = { userId: t.alex.id, via: "app" };
    repo.createChore(t.db, actor, tz, {
      title: "Wash the bottles",
      areaId: null,
      assigneeId: t.sam.id,
      cadence: "daily",
      typedEstimateMinutes: 5,
    });
    repo.createChore(t.db, actor, tz, {
      title: "Renew the parking pass",
      areaId: null,
      assigneeId: null,
      cadence: "once",
      dueOn: "2027-05-20",
    });
    const tool = planTools({ db: t.db, timezone: tz, calendar }).find(
      (x) => x.name === "list_open_work",
    );
    // biome-ignore lint/suspicious/noExplicitAny: the tool takes no input
    const result = await tool?.handler({} as any, undefined);
    expect(JSON.parse((result?.content[0] as { text: string } | undefined)?.text ?? "")).toEqual({
      people: [
        { id: t.alex.id, name: "Alex", weeklyMinutes: 0, openTasks: 0 },
        { id: t.sam.id, name: "Sam", weeklyMinutes: 35, openTasks: 0 },
      ],
      tasks: [{ title: "Renew the parking pass", dueBy: "2027-05-20", doneBy: null, plan: null }],
    });
  });
});

describe("a draft from a template or a past plan", () => {
  const CAKE: RawTask[] = [{ title: "Order the cake", days_before: 14 }];
  const birthday = () => listPlanTemplates(t.db).find((x) => x.title === "Birthday")?.id as number;

  it("is asked for in the first turn, and the run sees the one that matches", async () => {
    const looked: unknown[] = [];
    // A run that looks before it answers, as the real one does.
    const queryFn = ((params: Call) => {
      const server = params.options.mcpServers?.cody as unknown as {
        instance: {
          _registeredTools: Record<string, { handler: (a: unknown, b: unknown) => unknown }>;
        };
      };
      return (async function* () {
        const name = "mcp__cody__list_plan_templates";
        looked.push(await params.options.canUseTool?.(name, {}, {} as never));
        const tool = server.instance._registeredTools.list_plan_templates;
        looked.push(await tool?.handler({ kinds: ["birthday"] }, {}));
        const note = "I used your Birthday template.";
        yield* fakeQuery(answerWith(CAKE, { template_id: birthday(), note }))({ prompt: "" });
      })();
    }) as unknown as QueryFn;
    const deps = { db: t.db, config, calendar, queryFn };
    const draft = await draftPlan(deps, t.alex, { text: "Sam turns 40 on June 12" });
    expect(looked[0]).toMatchObject({ behavior: "allow" });
    const found = (looked[1] as { content: Array<{ text: string }> }).content[0]?.text ?? "";
    expect(JSON.parse(found).templates[0]).toMatchObject({
      id: birthday(),
      title: "Birthday",
      tasks: expect.arrayContaining([expect.objectContaining({ title: "Order the cake" })]),
    });
    expect(draft).toMatchObject({
      templateId: birthday(),
      note: "I used your Birthday template.",
    });
    expect(draftPrompt([t.alex], "2027-05-03")).toContain(
      "In your first turn, call list_tags, list_open_work and list_plan_templates together.",
    );
  });

  it("says so even when the model forgets to", async () => {
    const note = "No birthday cake is booked.";
    const draft = await ask(answerWith(CAKE, { template_id: birthday(), note }));
    expect(draft.note).toBe(`I started from your Birthday template. ${note}`);
  });

  it("keeps the template of the past plan it started from", async () => {
    const { plan } = createPlan(t.db, { userId: t.alex.id, via: "app" }, tz, {
      title: "Sam turns 39",
      kind: "birthday",
      eventOn: "2027-04-12",
      templateId: birthday(),
      tasks: [{ title: "Order the cake", dueOffset: -14 }],
    });
    const draft = await ask(answerWith(CAKE, { past_plan_id: plan.id }));
    expect(draft).toMatchObject({
      templateId: birthday(),
      note: "I started from your Sam turns 39 plan.",
    });
  });

  it("is its own list when the template or the plan isn't there", async () => {
    const draft = await ask(answerWith(CAKE, { template_id: 999, past_plan_id: 999 }));
    expect(draft).toMatchObject({ templateId: null, note: null });
  });
});

describe("the endpoints", () => {
  const post = (path: string, body: unknown, queryFn?: QueryFn) =>
    queryFn
      ? createApp(t.db, config, t.notifier, calendar, queryFn).request(`/api${path}`, {
          method: "POST",
          headers: {
            "tailscale-user-login": "alex@example.com",
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        })
      : t.request(t.alex, `/api${path}`, "POST", body);

  const PLAN = { title: "Beach trip", kind: "trip", eventOn: "2027-06-12", endsOn: "2027-06-19" };
  const TASKS = [
    { title: "Book the travel", dueOffset: -35, typedEstimateMinutes: 45 },
    { title: "Pack the clothes", dueOffset: -2, showDays: 2, steps: ["Alex", "Sam"] },
    { title: "Check in online", dueOffset: -1, waitsFor: [0, 1] },
  ];
  const saved = () => repo.listChores(t.db, tz, t.alex.id).filter((c) => c.plan !== null);

  it("draft a plan without saving it", async () => {
    const res = await post("/plans/draft", { text: "The coast" }, fakeQuery(answerWith(TRIP)));
    expect(res.status).toBe(200);
    expect(titles((await res.json()) as PlanDraft)).toHaveLength(4);
    expect(listPlans(t.db)).toEqual([]);
    const failed = await post("/plans/draft", { text: "The coast" }, fakeQuery("No."));
    expect(failed.status).toBe(424);
  });

  it("say whether Cody can draft one", async () => {
    expect(await t.json(t.request(t.alex, "/api/plans/draft"))).toEqual({ enabled: false });
  });

  it("save the plan, its steps and its waits as one change of Cody's, with one undo", async () => {
    const res = await post("/plans", { ...PLAN, tasks: TASKS, fromCody: true });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ title: "Beach trip", tasks: 3, done: 0 });
    const [travel, clothes, checkIn] = TASKS.map(
      ({ title }) => saved().find((c) => c.title === title) as Chore,
    );
    expect(travel).toMatchObject({ dueOn: "2027-05-08", typedEstimateMinutes: 45 });
    expect(travel?.effectiveAssigneeId).toBeNull();
    expect(clothes?.steps.map((s) => s.text)).toEqual(["Alex", "Sam"]);
    expect(checkIn?.waitsFor.map((w) => w.title).sort()).toEqual([
      "Book the travel",
      "Pack the clothes",
    ]);

    const [entry] = repo.listHistory(t.db, 100, t.alex.id);
    expect(entry).toMatchObject({
      via: "cody",
      actorId: t.alex.id,
      summary: "Made the plan Beach trip with 3 tasks",
      undoable: true,
    });
    await t.request(t.alex, `/api/history/${entry?.id}/undo`, "POST");
    expect(saved()).toEqual([]);
    expect(listPlans(t.db)).toEqual([]);
  });

  it("record a plan nobody drafted as the person's own", async () => {
    await post("/plans", { ...PLAN, tasks: TASKS });
    expect(repo.listHistory(t.db, 1, t.alex.id)[0]?.via).toBe("app");
  });

  it.each([
    [
      "a secret in a step",
      422,
      [TASKS[0], { title: "Pay", dueOffset: -3, steps: [`Card ${FAKE_CARD}`] }],
      "Nothing was saved. Task 2:",
    ],
    [
      "a circle of waits",
      409,
      [
        { title: "Fold", dueOffset: -3, waitsFor: [1] },
        { title: "Wash", dueOffset: -3, waitsFor: [0] },
      ],
      "That would make a circle",
    ],
    ["a wait for nothing", 400, [{ title: "Fold", dueOffset: -3, waitsFor: [4] }], ""],
    [
      "too many tasks",
      400,
      Array.from({ length: MAX_NEW_PLAN_TASKS + 1 }, (_, i) => ({ title: `T${i}`, dueOffset: 0 })),
      "",
    ],
  ])("save none of it when there is %s", async (_what, status, tasks, message) => {
    const before = repo.listHistory(t.db, 100, t.alex.id).length;
    const res = await post("/plans", { ...PLAN, tasks });
    expect(res.status).toBe(status);
    const { error } = (await res.json()) as { error: string };
    expect(error).toContain(message);
    expect(error).not.toContain("4111");
    expect(listPlans(t.db)).toEqual([]);
    expect(saved()).toEqual([]);
    expect(repo.listHistory(t.db, 100, t.alex.id)).toHaveLength(before);
  });

  it("tell each person about their tasks in one push", async () => {
    const phone = { endpoint: "https://push.example.com/sam", keys: { p256dh: "a", auth: "b" } };
    await t.request(t.sam, "/api/push/subscriptions", "POST", phone);
    await post("/plans", {
      ...PLAN,
      tasks: TASKS.map((task, i) => ({ ...task, assigneeId: i < 2 ? t.sam.id : t.alex.id })),
      fromCody: true,
    });
    await t.settle();
    expect(t.notifier.sent.map((s) => s.message)).toEqual([
      expect.objectContaining({
        title: "Alex gave you 2 tasks",
        body: "For Beach trip: Book the travel and 1 more.",
      }),
    ]);
  });
});

describe("in the chat", () => {
  /** A chat run that calls draft_plan `times` times, and a draft run that answers with the trip. */
  function chatQuery(times: number, results: unknown[]): QueryFn {
    const draft = fakeQuery(answerWith(TRIP));
    return ((params: Call & { options: Options }) => {
      if (params.options.maxBudgetUsd === DRAFT_MAX_BUDGET_USD) return draft(params as never);
      const server = params.options.mcpServers?.cody as unknown as {
        instance: {
          _registeredTools: Record<string, { handler: (a: unknown, b: unknown) => unknown }>;
        };
      };
      const tool = server.instance._registeredTools.draft_plan;
      // The run that names a new chat has no tools.
      if (!tool) return fakeQuery("Beach trip")({ prompt: "" });
      return (async function* () {
        for (let i = 0; i < times; i++) {
          results.push(
            await tool.handler(
              { about: "A week at the coast", event_on: "2027-06-12", ends_on: "2027-06-19" },
              {},
            ),
          );
        }
        yield* fakeQuery("Here is a list to look over.")({ prompt: "" });
      })();
    }) as unknown as QueryFn;
  }

  async function chat(times: number) {
    const results: Array<{ isError?: boolean; content: Array<{ text: string }> }> = [];
    const events: ChatEvent[] = [];
    const deps = { db: t.db, config, notifier: t.notifier, calendar };
    const run = answer({ ...deps, queryFn: chatQuery(times, results) }, t.alex, "The coast!", null);
    for await (const event of run) events.push(event);
    return { results, plans: events.filter((e) => e.type === "plan") };
  }

  it("shows the draft for the person to save, and saves nothing", async () => {
    const { results, plans } = await chat(1);
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ draft: { title: "Beach trip", eventOn: "2027-06-12" } });
    expect(JSON.parse(results[0]?.content[0]?.text ?? "")).toMatchObject({ saved: false });
    expect(listPlans(t.db)).toEqual([] satisfies Plan[]);
    // The draft has its own row, beside the chat's.
    expect(runs()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "plan", user_id: t.alex.id }),
        expect.objectContaining({ kind: "chat" }),
      ]),
    );
  });

  it("drafts one plan for each message", async () => {
    const { results, plans } = await chat(2);
    expect(plans).toHaveLength(1);
    expect(results.map((r) => r.isError === true)).toEqual([false, true]);
    expect(runs().filter((r) => (r as { kind: string }).kind === "plan")).toHaveLength(1);
  });
});
