// The Sunday reset on the server (issue 110), with a fake Agent SDK. CI never
// calls the API. Invented people, chores and words only.

import type { Options } from "@anthropic-ai/claude-agent-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QueryFn } from "../server/agent/chat.ts";
import { parseWeek, RESET_MAX_TURNS, resetPrompt } from "../server/agent/planWeek.ts";
import { createApp } from "../server/app.ts";
import type { Calendar } from "../server/calendar.ts";
import type { Config } from "../server/config.ts";
import { createNote, listNotes, notesForAgent } from "../server/notes.ts";
import { createPlan, listPlans, tasksIn } from "../server/plans.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import { resetNudgeJobs } from "../server/reset.ts";
import { tick } from "../server/scheduler.ts";
import { undo } from "../server/undo.ts";
import { ALWAYS } from "../shared/choreDates.ts";
import {
  addLines,
  changedFields,
  fieldsOf,
  type ResetChange,
  type ResetEvent,
  type ResetFields,
  type ResetSaved,
  type ResetState,
  type ResetStep,
  resetDays,
  resetWeekOf,
} from "../shared/reset.ts";
import type { Area, Chore, HistoryEntry, User } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

const TZ = "America/Los_Angeles";
// Sunday, January 10, 2027, 5 p.m. in Los Angeles.
const SUNDAY = new Date("2027-01-11T01:00:00Z");
const SECRET_TALK = "the purple elephant sings on thursdays";
const config: Config = { ...testConfig, anthropicApiKey: "test-key" };

let t: ReturnType<typeof makeApp>;
let kitchen: Area;
let mop: Chore;
let bins: Chore;
let books: Chore;
let me: repo.Actor;
let asked: Array<{ from: string | undefined; days: number }>;
const calendar: Calendar = {
  eventsBetween: async () => [],
  range: async (from, days) => {
    asked.push({ from, days });
    return { status: "ok", calendars: [], days: [] };
  },
  yearAhead: async () => ({ from: "2027-01-10", to: "2028-01-10", events: [] }),
  details: async () => ({ status: "not-found" }),
};

beforeEach(() => {
  vi.useFakeTimers({ now: SUNDAY, toFake: ["Date"] });
  asked = [];
  t = makeApp();
  me = { userId: t.alex.id, via: "app" };
  kitchen = repo.createArea(t.db, me, { name: "Kitchen", ownerId: t.alex.id });
  mop = repo.createChore(t.db, me, TZ, {
    title: "Mop the floor",
    areaId: kitchen.id,
    assigneeId: null,
    cadence: "weekly",
  });
  bins = repo.createChore(t.db, me, TZ, {
    title: "Take out the bins",
    areaId: null,
    assigneeId: t.sam.id,
    cadence: "weekly",
    weekday: 2,
  });
  books = repo.createChore(t.db, me, TZ, {
    title: "Return the books",
    areaId: null,
    assigneeId: t.sam.id,
    cadence: "once",
    dueOn: "2027-01-12",
  });
});
afterEach(() => vi.useRealTimers());

interface Call {
  prompt: string;
  options: Options;
}

/** A fake run that answers with this JSON, or this text. */
function fakeQuery(answer: unknown, calls: Call[] = [], subtype = "success"): QueryFn {
  const text = typeof answer === "string" ? answer : JSON.stringify(answer);
  return ((params: Call) => {
    calls.push(params);
    return (async function* () {
      yield { type: "assistant", message: { content: [{ type: "thinking", thinking: "" }] } };
      yield { type: "assistant", message: { content: [{ type: "text", text }] } };
      yield {
        type: "result",
        subtype,
        num_turns: 2,
        total_cost_usd: 0.04,
        usage: {
          input_tokens: 8000,
          output_tokens: 900,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      };
    })();
  }) as unknown as QueryFn;
}

function appWith(queryFn: QueryFn, over: Partial<Config> = {}) {
  const app = createApp(t.db, { ...config, ...over }, t.notifier, calendar, queryFn);
  return (path: string, method = "GET", body?: unknown, user: User = t.alex) =>
    app.request(`/api${path}`, {
      method,
      headers: {
        "tailscale-user-login": user.tailscaleLogin ?? "",
        "content-type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
}

async function events(res: Response | Promise<Response>): Promise<ResetEvent[]> {
  const text = await (await res).text();
  return text
    .split("\n\n")
    .filter((f) => f.startsWith("data:"))
    .map((f) => JSON.parse(f.slice(5)) as ResetEvent);
}

const say = { talk: SECRET_TALK, answers: [], round: 0 };

/** One step's result. Fails the test when Cody gave none. */
async function stepOf(answer: unknown, round = 0, calls: Call[] = []): Promise<ResetStep> {
  const all = await events(
    appWith(fakeQuery(answer, calls))("/reset/step", "POST", { ...say, round }),
  );
  const found = all.find((e) => e.type === "step");
  if (found?.type !== "step") throw new Error(`No step in ${JSON.stringify(all)}`);
  return found.step;
}

async function changesFrom(answer: Record<string, unknown>): Promise<ResetChange[]> {
  const step = await stepOf({ summary: "- A week", ...answer });
  return step.kind === "changes" ? step.changes : [];
}

/** Every text column of every table, to look for something that must not be there. */
function everythingStored(): string {
  const tables = t.db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all() as Array<{ name: string }>;
  return JSON.stringify(tables.map(({ name }) => t.db.prepare(`SELECT * FROM "${name}"`).all()));
}

const session = "0123456789abcdef-test";
const finish = (changes: unknown[], more: Record<string, unknown> = {}, user = t.alex) =>
  appWith(fakeQuery({}))(
    "/reset/finish",
    "POST",
    { session, summary: "- A calm week.", changes, ...more },
    user,
  );
const newTask = (title: string, over: Partial<ResetFields> = {}): ResetFields => ({
  title,
  areaId: null,
  assigneeId: null,
  cadence: "once",
  everyDays: null,
  weekday: null,
  flexible: false,
  ...ALWAYS,
  ...over,
});
const chore = (id: number) => repo.getChore(t.db, id, TZ, t.alex.id);
const history = () => repo.listHistory(t.db, 50) as HistoryEntry[];

describe("which week", () => {
  it("is the coming one from Thursday to Sunday, and this one before that", () => {
    // Monday January 4 to Sunday January 10, 2027.
    expect(resetWeekOf("2027-01-04")).toBe("2027-01-04");
    expect(resetWeekOf("2027-01-06")).toBe("2027-01-04");
    expect(resetWeekOf("2027-01-07")).toBe("2027-01-11");
    expect(resetWeekOf("2027-01-10")).toBe("2027-01-11");
  });

  it("covers the days up to that week's Sunday", () => {
    expect(resetDays("2027-01-10")).toEqual({ from: "2027-01-11", days: 7 });
    expect(resetDays("2027-01-05")).toEqual({ from: "2027-01-05", days: 6 });
    expect(resetDays("2027-01-07")).toEqual({ from: "2027-01-07", days: 11 });
  });
});

describe("what to talk about", () => {
  it("has last week's wins, what still waits and the days ahead", async () => {
    repo.completeChore(t.db, { userId: t.sam.id, via: "app" }, TZ, mop.id);
    const late = repo.createChore(t.db, me, TZ, {
      title: "Call the dentist",
      areaId: null,
      assigneeId: null,
      cadence: "once",
      dueOn: "2027-01-08",
    });
    const state = await t.json<ResetState>(appWith(fakeQuery({}))("/reset"));
    expect(state).toMatchObject({ enabled: true, weekOf: "2027-01-11", done: null });
    expect(state.agenda.wins).toContainEqual({
      userId: t.sam.id,
      count: 1,
      titles: ["Mop the floor"],
    });
    expect(state.agenda.waiting).toEqual([
      { id: late.id, title: "Call the dentist", effectiveAssigneeId: null },
    ]);
    expect(asked).toEqual([{ from: "2027-01-11", days: 7 }]);
    expect(state.models.map((m) => m.value)).toContain("claude-opus-5-6");
    expect(state.defaults).toEqual({ model: "claude-sonnet-5-5", effort: "high" });
  });
});

describe("a step", () => {
  it("runs read-only, on the picked model, with Cody's lock-down and limits", async () => {
    const calls: Call[] = [];
    const request = appWith(fakeQuery({ summary: "- Ok" }, calls));
    await events(
      request("/reset/step", "POST", { ...say, model: "claude-opus-5-6", effort: "low" }),
    );
    const o = calls[0]?.options as Options;
    expect(o).toMatchObject({
      model: "claude-opus-5-6",
      effort: "low",
      maxTurns: RESET_MAX_TURNS,
      maxBudgetUsd: 0.75,
      tools: [],
      settingSources: [],
      persistSession: false,
    });
    const signal = new AbortController().signal;
    const check = async (name: string) =>
      (await o.canUseTool?.(name, {}, { signal, toolUseID: "t" } as never))?.behavior;
    for (const name of [
      "list_chores",
      "list_areas",
      "list_plans",
      "read_calendar",
      "find_events",
    ]) {
      expect(await check(`mcp__cody__${name}`), name).toBe("allow");
    }
    // list_notes can hand over sensitive notes, so it stays out with the writes.
    for (const name of ["add_chore", "assign_chore", "complete_chore", "add_note", "list_notes"]) {
      expect(await check(`mcp__cody__${name}`), name).toBe("deny");
    }
    for (const name of ["Bash", "WebSearch", "WebFetch"]) expect(await check(name)).toBe("deny");
  });

  it("starts on the person's usual chat model", async () => {
    repo.setSetting(t.db, me, { userId: t.alex.id }, "chatModel", "claude-haiku-5-5");
    const calls: Call[] = [];
    await stepOf({ summary: "- Ok" }, 0, calls);
    expect(calls[0]?.options.model).toBe("claude-haiku-5-5");
  });

  it("keeps what people said out of the database and the log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await stepOf({ heard: ["A note"], questions: [{ question: "Who?", options: ["Alex"] }] });
    const broken = (() => {
      throw new Error(`could not send: ${SECRET_TALK}`);
    }) as unknown as QueryFn;
    const failed = await events(appWith(broken)("/reset/step", "POST", say));
    expect(failed).toEqual([{ type: "error", error: expect.stringMatching(/Nothing is lost/) }]);
    expect(everythingStored()).not.toContain("elephant");
    expect(JSON.stringify(log.mock.calls)).not.toContain("elephant");
    log.mockRestore();
    expect(
      t.db.prepare("SELECT kind, outcome, cost_usd FROM agent_runs ORDER BY id").all(),
    ).toEqual([
      { kind: "reset", outcome: "success", cost_usd: 0.04 },
      { kind: "reset", outcome: "error", cost_usd: 0 },
    ]);
  });

  it("neither sends nor saves words that hold a secret, in the talk or an answer", async () => {
    const calls: Call[] = [];
    const request = appWith(fakeQuery({}, calls));
    const bad = [
      { ...say, talk: "the wifi is password: hunter22" },
      { ...say, answers: [{ question: "How?", answer: "password: hunter22" }] },
    ];
    for (const body of bad) {
      const res = await request("/reset/step", "POST", body);
      expect(res.status).toBe(422);
      expect(await res.text()).not.toContain("hunter22");
    }
    expect(calls).toEqual([]);
  });

  it("asks up to 6 questions, then 3, then none", async () => {
    const questions = Array.from({ length: 9 }, (_, i) => ({
      question: `Question ${i}?`,
      options: ["a", "a", "b", "c", "d", "e"],
    }));
    const first = await stepOf({ heard: ["h"], questions });
    expect(first.kind === "questions" && first.questions).toHaveLength(6);
    expect(first.kind === "questions" && first.questions[0]?.options).toEqual(["a", "b", "c", "d"]);
    const second = await stepOf({ questions }, 1);
    expect(second.kind === "questions" && second.questions).toHaveLength(3);
    const third = await stepOf({ questions, summary: "- Done" }, 2);
    expect(third).toMatchObject({ kind: "changes", summary: "- Done", changes: [] });
    expect(resetPrompt([t.alex], "2027-01-10", 2)).toContain("You have asked all you can");
  });

  it("sends each answer, and says which were skipped", async () => {
    const calls: Call[] = [];
    await events(
      appWith(fakeQuery({ summary: "- Ok" }, calls))("/reset/step", "POST", {
        talk: "talk",
        round: 1,
        answers: [
          { question: "Who mops?", answer: "Sam" },
          { question: "When?", answer: null },
        ],
      }),
    );
    expect(calls[0]?.prompt).toContain("You asked: Who mops?\nThey answered: Sam");
    expect(calls[0]?.prompt).toMatch(/When\?\nThey answered: \(they skipped this/);
  });

  it("says so when there is no answer to use", async () => {
    const none = await events(appWith(fakeQuery("I can't."))("/reset/step", "POST", say));
    expect(none).toEqual([
      { type: "error", error: expect.stringMatching(/couldn't work that out/) },
    ]);
    const spent = appWith(fakeQuery("", [], "error_max_budget_usd"));
    const [error] = await events(spent("/reset/step", "POST", say));
    expect(error).toMatchObject({ type: "error", error: expect.stringMatching(/spending limit/) });
    const off = appWith(fakeQuery({}), { anthropicApiKey: null });
    expect((await events(off("/reset/step", "POST", say)))[0]).toMatchObject({ type: "error" });
  });

  it("keeps the good entries when one is broken", () => {
    const raw = parseWeek(
      '```json\n{"heard": ["ok", 7], "add": [{"title": ""}, {"title": "Mop", "cadence": "hourly"}], "drop": [{"id": "x"}, {"id": 3}], "plans": null}\n```',
    );
    expect(raw).toMatchObject({
      heard: ["ok"],
      add: [{ title: "Mop", cadence: "once" }],
      plans: [],
    });
    expect(raw?.drop.map((d) => d.id)).toEqual([3]);
  });
});

describe("what Cody may propose", () => {
  it("shows a change from and to, with only what the model gave", async () => {
    const [change] = await changesFrom({ change: [{ id: mop.id, weekday: "saturday" }] });
    expect(change).toMatchObject({ kind: "change", choreId: mop.id });
    if (change?.kind !== "change") throw new Error("no change");
    expect(changedFields(change.from, change.to)).toEqual({ weekday: 6 });
  });

  it("puts two entries about one chore together", async () => {
    const changes = await changesFrom({
      change: [
        { id: bins.id, assignee_id: t.alex.id },
        { id: bins.id, weekday: "monday" },
      ],
    });
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      to: { assigneeId: t.alex.id, weekday: 1, title: bins.title },
    });
  });

  it("drops ids that don't exist, and changes that change nothing", async () => {
    repo.completeChore(t.db, me, TZ, books.id);
    const changes = await changesFrom({
      change: [
        { id: 999, title: "Ghost" },
        { id: books.id, due_on: "2027-01-20" },
        { id: bins.id, assignee_id: 77, area_id: 88 },
        // Pinning a chore to its area's owner.
        { id: mop.id, assignee_id: t.alex.id },
      ],
      drop: [{ id: 998 }],
      this_round: [
        { id: bins.id, assignee_id: t.sam.id },
        { id: mop.id, assignee_id: 77 },
      ],
    });
    expect(changes).toEqual([]);
  });

  it("ignores a day that is made up or has passed, and keeps the good one", async () => {
    for (const due_on of ["2027-02-30", "2027-01-01", "Friday"]) {
      expect(await changesFrom({ change: [{ id: books.id, due_on }] }), due_on).toEqual([]);
    }
    const [add] = await changesFrom({
      add: [{ title: "Buy tape", cadence: "once", due_on: "2020-01-01" }],
    });
    expect(add).toMatchObject({ kind: "add", to: { dueOn: null } });
  });

  it("changes each chore once, and a drop wins", async () => {
    const changes = await changesFrom({
      change: [{ id: bins.id, title: "Bins" }],
      this_round: [{ id: bins.id, assignee_id: t.alex.id }],
      drop: [{ id: bins.id }],
    });
    expect(changes).toEqual([
      { kind: "drop", choreId: bins.id, title: bins.title, task: false, note: null },
    ]);
  });

  it("gives a task to someone for good, because it has one round", async () => {
    const changes = await changesFrom({ this_round: [{ id: books.id, assignee_id: t.alex.id }] });
    expect(changes).toMatchObject([{ kind: "change", to: { assigneeId: t.alex.id } }]);
  });

  it("flags something that is on the list already, whether the model saw it or not", async () => {
    const changes = await changesFrom({
      add: [
        { title: "return the BOOKS", cadence: "once" },
        { title: "Library run", cadence: "once", duplicate_of: books.id },
        { title: "Buy tape", cadence: "once" },
      ],
    });
    expect(changes.map((c) => c.kind === "add" && c.looksLike)).toEqual([
      "Return the books",
      "Return the books",
      null,
    ]);
  });

  it("offers a plan for an event that has none", async () => {
    const plan = {
      title: "Grandma visits",
      kind: "visitors",
      event_on: "2027-01-16",
      ends_on: "2027-01-17",
      tasks: [{ title: "Make up the bed", days_before: 1, person_id: t.sam.id }],
    };
    const [offered] = await changesFrom({
      plans: [plan, { ...plan, title: "Old", event_on: "2026-01-01", ends_on: null }],
    });
    expect(offered).toMatchObject({
      kind: "plan",
      draft: { eventOn: "2027-01-16", tasks: [{ dueOffset: -1, suggestedId: t.sam.id }] },
    });
    createPlan(t.db, me, TZ, { title: "Grandma visits", kind: "visitors", eventOn: "2027-01-16" });
    expect(await changesFrom({ plans: [plan] })).toEqual([]);
  });
});

describe("the words for a change", () => {
  const fields: ResetFields = {
    ...ALWAYS,
    title: "Rake the leaves",
    areaId: null,
    assigneeId: null,
    cadence: "weekly",
    everyDays: null,
    weekday: null,
    flexible: false,
  };
  const names = { person: () => undefined, area: () => undefined };

  it("keeps a month's capital inside a line", () => {
    const season = { ...fields, seasonFrom: "10-01", seasonTo: "11-30" };
    expect(addLines(season, names)).toEqual([
      "Nobody yet",
      "every week",
      "October 1 to November 30",
    ]);
    expect(addLines({ ...fields, startsOn: "2027-01-05" }, names)[2]).toBe("from January 5, 2027");
    const monthly = { ...fields, cadence: "every" as const, everyDays: 30 };
    expect(addLines(monthly, names)[1]).toBe("every 30 days");
  });
});

describe("saving", () => {
  const plan = {
    kind: "plan",
    plan: {
      title: "Grandma visits",
      kind: "visitors",
      eventOn: "2027-01-16",
      endsOn: "2027-01-17",
      tasks: [
        { title: "Make up the bed", dueOffset: -1, assigneeId: null, steps: [], waitsFor: [] },
      ],
    },
  };
  const all = () => [
    { kind: "add", to: newTask("Call the plumber", { assigneeId: t.sam.id }), planId: null },
    plan,
    {
      kind: "change",
      choreId: mop.id,
      from: fieldsOf(mop),
      to: { ...fieldsOf(mop), weekday: 6, assigneeId: t.sam.id },
    },
    { kind: "round", choreId: bins.id, fromId: t.sam.id, toId: t.alex.id },
    { kind: "drop", choreId: books.id },
  ];

  it("saves every approved change and the note, as Cody working for the person", async () => {
    const res = await finish(all());
    expect(res.status).toBe(201);
    const saved = await t.json<ResetSaved>(res);
    expect(saved).toMatchObject({ weekOf: "2027-01-11", changes: 5 });

    expect(chore(mop.id)).toMatchObject({ weekday: 6, effectiveAssigneeId: t.sam.id });
    expect(chore(bins.id)).toMatchObject({ assigneeId: t.sam.id, effectiveAssigneeId: t.alex.id });
    expect(() => chore(books.id)).toThrow();
    const [made] = listPlans(t.db);
    expect(tasksIn(t.db, me, TZ, made?.id ?? 0)[0]?.dueOn).toBe("2027-01-15");

    const [note] = listNotes(t.db);
    expect(note).toMatchObject({ id: saved.noteId, title: "Week of January 11", sensitive: false });
    expect(note?.body).toBe(
      [
        "- A calm week.",
        "",
        "Changes:",
        "- New task: Call the plumber (Sam)",
        "- New plan: Grandma visits, with 1 task",
        "- Mop the floor: who is now Sam, how often is now every Saturday",
        "- Take out the bins: Alex does it this time",
        "- Dropped: Return the books",
      ].join("\n"),
    );
    const mine = history().filter((h) => h.via === "cody");
    expect(mine.map((h) => `${h.entity}:${h.action}`)).toEqual([
      "reset:finish",
      "note:create",
      "chore:archive",
      "handoff:agree",
      "chore:update",
      "plan:create",
      "chore:create",
    ]);
    expect(mine.every((h) => h.actorId === t.alex.id)).toBe(true);
  });

  it("lets each change be undone on its own", async () => {
    await finish(all());
    const before = history().filter((h) => h.via === "cody" && h.entity !== "reset");
    expect(before.every((h) => h.undoable)).toBe(true);
    for (const entry of before) undo(t.db, me, TZ, entry.id);
    expect(fieldsOf(chore(mop.id))).toEqual(fieldsOf(mop));
    expect(chore(bins.id)).toMatchObject({ effectiveAssigneeId: t.sam.id, handoff: null });
    expect(chore(books.id).title).toBe("Return the books");
    expect(listPlans(t.db)).toEqual([]);
    expect(listNotes(t.db)).toEqual([]);
  });

  it("won't undo a round that is over", async () => {
    await finish([{ kind: "round", choreId: bins.id, fromId: t.sam.id, toId: t.alex.id }]);
    const entry = history().find((h) => h.action === "agree");
    repo.completeChore(t.db, me, TZ, bins.id);
    expect(() => undo(t.db, me, TZ, entry?.id ?? 0)).toThrow(/already over/);
  });

  it("saves nothing when one of them can't be saved", async () => {
    const before = everythingStored();
    const guarded = await finish([
      { kind: "drop", choreId: books.id },
      { kind: "add", to: newTask("Wifi password: hunter22"), planId: null },
    ]);
    expect(guarded.status).toBe(422);
    const { error } = await t.json<{ error: string }>(guarded);
    expect(error).toMatch(/^Nothing was saved. Change 2:/);
    expect(error).not.toContain("hunter22");
    const note = await finish([{ kind: "drop", choreId: books.id }], {
      summary: "password: hunter22",
    });
    expect(note.status).toBe(422);
    expect(everythingStored()).toBe(before);
  });

  it("refuses a change to something that changed since Cody looked", async () => {
    const from = fieldsOf(mop);
    repo.updateChore(t.db, me, TZ, mop.id, { title: "Mop everything" });
    const stale = await finish([
      { kind: "drop", choreId: books.id },
      { kind: "change", choreId: mop.id, from, to: { ...from, weekday: 6 } },
    ]);
    expect(stale.status).toBe(409);
    expect(await stale.text()).toContain("changed since Cody looked");
    expect(chore(books.id).title).toBe("Return the books");

    repo.completeChore(t.db, me, TZ, books.id);
    expect((await finish([{ kind: "drop", choreId: books.id }])).status).toBe(409);
    expect((await finish([{ kind: "drop", choreId: 999 }])).status).toBe(409);
    const wrong = { kind: "round", choreId: bins.id, fromId: t.alex.id, toId: t.sam.id };
    expect((await finish([wrong])).status).toBe(409);
  });

  it("refuses fields and people that make no sense", async () => {
    const odd = [
      { kind: "add", to: { ...newTask("x"), cadence: "hourly" }, planId: null },
      { kind: "add", to: newTask("x", { dueOn: "2027-02-30" }), planId: null },
      { kind: "explode", choreId: 1 },
    ];
    for (const change of odd) expect((await finish([change])).status).toBe(400);
    const nobody = await finish([{ kind: "round", choreId: bins.id, fromId: t.sam.id, toId: 77 }]);
    expect(nobody.status).toBe(404);
  });

  it("keeps a plan's task counting from its event", async () => {
    const { tasks } = createPlan(t.db, me, TZ, {
      title: "Trip",
      kind: "trip",
      eventOn: "2027-02-01",
      tasks: [{ title: "Pack", dueOffset: -2 }],
    });
    const pack = tasks[0] as Chore;
    await finish([
      {
        kind: "change",
        choreId: pack.id,
        from: fieldsOf(pack),
        to: { ...fieldsOf(pack), assigneeId: t.sam.id },
      },
    ]);
    expect(chore(pack.id).plan?.dueOffset).toBe(-2);
  });

  it("saves a session once, even when it is sent twice", async () => {
    const add = [{ kind: "add", to: newTask("Call the plumber"), planId: null }];
    const first = await t.json<ResetSaved>(finish(add));
    expect(await t.json<ResetSaved>(finish(add))).toEqual(first);
    expect(
      repo.listChores(t.db, TZ, null).filter((c) => c.title === "Call the plumber"),
    ).toHaveLength(1);
    expect(listNotes(t.db)).toHaveLength(1);
  });

  it("can keep the note alone, or no note", async () => {
    expect(await t.json<ResetSaved>(finish([]))).toMatchObject({ changes: 0 });
    expect(listNotes(t.db)[0]?.body).toBe("- A calm week.");
    const none = await t.json<ResetSaved>(
      finish([], { session: "another-session-0001", summary: "" }),
    );
    expect(none.noteId).toBeNull();
  });

  it("tells the other person once, and never the one who saved", async () => {
    for (const user of [t.alex, t.sam]) {
      await t.request(user, "/api/push/subscriptions", "POST", {
        endpoint: `https://push.example.com/${user.name}`,
        keys: { p256dh: "k", auth: "a" },
      });
    }
    await finish([
      { kind: "add", to: newTask("One", { assigneeId: t.sam.id }), planId: null },
      { kind: "add", to: newTask("Two", { assigneeId: t.sam.id }), planId: null },
      { kind: "add", to: newTask("Three", { assigneeId: t.sam.id }), planId: null },
      { kind: "add", to: newTask("Mine", { assigneeId: t.alex.id }), planId: null },
    ]);
    await t.settle();
    expect(t.notifier.sent.map((s) => s.message.body)).toEqual([
      "New for you: One, Two and 1 more.",
    ]);
  });

  it("shows Cody only the newest week's note, and people all of them", async () => {
    createNote(t.db, me, { title: "Allergies", body: "none", aboutUserId: null, sensitive: false });
    await finish([], { summary: "- Old week" });
    vi.setSystemTime(new Date("2027-01-18T01:00:00Z"));
    await finish([], { session: "another-session-0001", summary: "- New week" });
    expect(listNotes(t.db).map((n) => n.title)).toEqual([
      "Allergies",
      "Week of January 18",
      "Week of January 11",
    ]);
    expect(notesForAgent(t.db).map((n) => n.title)).toEqual(["Allergies", "Week of January 18"]);
  });
});

describe("the nudge", () => {
  const at = (iso: string) => ({ db: t.db, now: new Date(iso), timezone: TZ });
  const run = (iso: string) => tick(resetNudgeJobs(t.db, t.notifier, TZ), at(iso));
  const sent = () => t.notifier.sent.map((s) => s.message.url);
  // 6 p.m. on Sunday, January 10 in Los Angeles is 2 a.m. UTC on Monday.
  const SIX = "2027-01-11T02:05:00Z";

  beforeEach(async () => {
    await t.request(t.alex, "/api/push/subscriptions", "POST", {
      endpoint: "https://push.example.com/alex",
      keys: { p256dh: "k", auth: "a" },
    });
    await run("2027-01-09T00:00:00Z");
  });

  it("comes on Sunday at 6 and opens the reset, once", async () => {
    await run("2027-01-11T01:55:00Z");
    expect(sent()).toEqual([]);
    await run(SIX);
    await run("2027-01-11T02:20:00Z");
    expect(sent()).toEqual(["/reset"]);
  });

  it("is skipped when it is more than 3 hours late", async () => {
    await run("2027-01-11T05:10:00Z");
    expect(sent()).toEqual([]);
  });

  it("is skipped when someone has done this week's", async () => {
    await finish([], {}, t.sam);
    await run(SIX);
    expect(sent()).toEqual([]);
  });

  it("still comes when the last reset was for the week before", async () => {
    vi.setSystemTime(new Date("2027-01-05T20:00:00Z"));
    await finish([]);
    vi.setSystemTime(SUNDAY);
    await run(SIX);
    expect(sent()).toEqual(["/reset"]);
  });

  it("follows each person's own setting and time", async () => {
    repo.setSetting(t.db, me, { userId: t.alex.id }, "resetNudgeTime", "19:30");
    await run(SIX);
    expect(sent()).toEqual([]);
    await run("2027-01-11T03:35:00Z");
    expect(sent()).toEqual(["/reset"]);
    repo.setSetting(t.db, me, { userId: t.alex.id }, "resetNudge", false);
    await run("2027-01-18T03:35:00Z");
    expect(sent()).toHaveLength(1);
  });
});
