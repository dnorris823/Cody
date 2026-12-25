// Tell Cody (issue 109) with a fake Agent SDK: a long talk in, and areas, chores,
// tasks, plans and notes out. CI never calls the API. Invented people, areas and
// words. No real family data in this repository.

import type { Options } from "@anthropic-ai/claude-agent-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QueryFn } from "../server/agent/chat.ts";
import { TELL_BUDGET, TELL_MAX_TURNS } from "../server/agent/tellCody.ts";
import { tellTools } from "../server/agent/tools.ts";
import { createApp } from "../server/app.ts";
import type { Calendar } from "../server/calendar.ts";
import type { Config } from "../server/config.ts";
import { addGroceries, openGroceries } from "../server/groceries.ts";
import { createNote } from "../server/notes.ts";
import { createPlan } from "../server/plans.ts";
import * as repo from "../server/repo.ts";
import { spreadStarts } from "../server/tell.ts";
import { ALWAYS } from "../shared/choreDates.ts";
import type { ToCheck } from "../shared/made.ts";
import type { ResetFields } from "../shared/reset.ts";
import {
  TELL_QUESTIONS,
  type TellEvent,
  type TellFound,
  type TellSaved,
  type TellState,
  type TellStep,
  tellCount,
  tellGroups,
} from "../shared/tell.ts";
import type { Area, Chore, HistoryEntry, Note, Plan, User } from "../shared/types.ts";
import { type TellSession, tellBody } from "../src/lib/tellSession.ts";
import { makeApp, testConfig } from "./helpers.ts";

const TZ = "America/Los_Angeles";
// Tuesday, December 8, 2026, noon in Los Angeles.
const NOW = new Date("2026-12-08T20:00:00Z");
const SECRET_TALK = "the green walrus polishes the spoons";
// A fake key in the right shape. Never a real one.
const config: Config = { ...testConfig, anthropicApiKey: "test-key" };
const calendar: Calendar = {
  eventsBetween: async () => [],
  range: async () => ({ status: "not-connected" }),
  yearAhead: async () => ({ from: "2026-12-08", to: "2027-12-08", events: [] }),
  details: async () => ({ status: "not-found" }),
};

let t: ReturnType<typeof makeApp>;
let kitchen: Area;
let bins: Chore;
let me: repo.Actor;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  t = makeApp();
  me = { userId: t.alex.id, via: "app" };
  kitchen = repo.createArea(t.db, me, { name: "Kitchen", ownerId: t.alex.id });
  bins = repo.createChore(t.db, me, TZ, {
    title: "Take out the bins",
    areaId: null,
    assigneeId: t.sam.id,
    cadence: "weekly",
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
      yield { type: "assistant", message: { content: [{ type: "text", text }] } };
      yield {
        type: "result",
        subtype,
        num_turns: 2,
        total_cost_usd: 0.09,
        usage: {
          input_tokens: 9000,
          output_tokens: 4000,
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

async function events(res: Response | Promise<Response>): Promise<TellEvent[]> {
  const text = await (await res).text();
  return text
    .split("\n\n")
    .filter((f) => f.startsWith("data:"))
    .map((f) => JSON.parse(f.slice(5)) as TellEvent);
}

const say = { talk: SECRET_TALK, answers: [], round: 0 };

async function stepOf(answer: unknown, round = 0, calls: Call[] = []): Promise<TellStep> {
  const all = await events(
    appWith(fakeQuery(answer, calls))("/tell/step", "POST", { ...say, round }),
  );
  const step = all.find((e) => e.type === "step");
  if (step?.type !== "step") throw new Error(JSON.stringify(all));
  return step.step;
}

async function foundIn(answer: unknown): Promise<TellFound> {
  const step = await stepOf(answer);
  if (step.kind !== "found") throw new Error(`Got ${step.kind}`);
  return step.found;
}

const chore = (title: string, more: Record<string, unknown> = {}) => ({
  title,
  cadence: "weekly",
  ...more,
});

const chores = () => repo.listChores(t.db, TZ, null);
const history = (path = "/history") => t.json<HistoryEntry[]>(appWith(fakeQuery({}))(path));
const toCheck = () => t.json<ToCheck>(appWith(fakeQuery({}))("/check"));

describe("a step", () => {
  it("runs read-only, on the picked model, with room for a long talk", async () => {
    const calls: Call[] = [];
    await events(
      appWith(fakeQuery({}, calls))("/tell/step", "POST", {
        ...say,
        model: "claude-haiku-5-5",
        effort: "low",
      }),
    );
    const { options, prompt } = calls[0] as Call;
    expect(prompt).toContain(SECRET_TALK);
    expect(options).toMatchObject({
      model: "claude-haiku-5-5",
      effort: "low",
      maxTurns: TELL_MAX_TURNS,
      maxBudgetUsd: 0.1 * TELL_BUDGET,
      tools: [],
      settingSources: [],
      persistSession: false,
    });
    const allow = async (name: string) =>
      (await options.canUseTool?.(name, {}, {} as never))?.behavior;
    for (const name of ["list_areas", "list_chores", "list_plans", "list_note_titles"]) {
      expect(await allow(`mcp__cody__${name}`), name).toBe("allow");
    }
    for (const name of ["mcp__cody__add_chore", "mcp__cody__list_notes", "Bash", "WebSearch"]) {
      expect(await allow(name), name).toBe("deny");
    }
  });

  it("gives the model no sensitive note, and no way to ask for one", async () => {
    const note = { body: "Invented.", aboutUserId: null };
    createNote(t.db, me, { ...note, title: "Bin day", sensitive: false });
    createNote(t.db, me, { ...note, title: "Private thing", sensitive: true });
    const tool = tellTools({
      db: t.db,
      timezone: TZ,
      notifier: t.notifier,
      calendar,
      user: t.alex,
    }).find((x) => x.name === "list_note_titles");
    expect(Object.keys(tool?.inputSchema ?? { x: 1 })).toEqual([]);
    // biome-ignore lint/suspicious/noExplicitAny: it takes no input
    const result = JSON.stringify(await tool?.handler({} as any, undefined));
    expect(result).toContain("Bin day");
    expect(result).not.toContain("Private thing");
  });

  it("keeps what people said out of the database and the log", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = (() => {
      throw new Error(`Bad prompt: ${SECRET_TALK}`);
    }) as unknown as QueryFn;
    await events(appWith(fakeQuery({ chores: [chore("Mop")] }))("/tell/step", "POST", say));
    await events(appWith(broken)("/tell/step", "POST", say));
    const tables = t.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as [
      { name: string },
    ];
    for (const { name } of tables) {
      const rows = JSON.stringify(t.db.prepare(`SELECT * FROM "${name}"`).all());
      expect(rows, name).not.toContain("walrus");
    }
    expect(logged).toHaveBeenCalled();
    expect(JSON.stringify(logged.mock.calls)).not.toContain("walrus");
    expect(
      t.db
        .prepare("SELECT kind, outcome FROM agent_runs ORDER BY id")
        .all()
        .map((r) => ({ ...r })),
    ).toEqual([
      { kind: "tell", outcome: "success" },
      { kind: "tell", outcome: "error" },
    ]);
    logged.mockRestore();
  });

  it("neither sends nor saves words that hold a secret", async () => {
    const calls: Call[] = [];
    const talk = "the card is 4111 1111 1111 1111";
    const res = await appWith(fakeQuery({}, calls))("/tell/step", "POST", { ...say, talk });
    expect(res.status).toBe(422);
    expect(calls).toHaveLength(0);
  });

  it("asks once at most, and a few things", async () => {
    const questions = Array.from({ length: 9 }, (_, i) => ({ question: `Q${i}?`, options: [] }));
    const first = await stepOf({ heard: ["A list"], questions });
    expect(first).toMatchObject({ kind: "questions", heard: ["A list"] });
    expect(first.kind === "questions" && first.questions).toHaveLength(TELL_QUESTIONS);
    expect((await stepOf({ questions, chores: [chore("Mop")] }, 1)).kind).toBe("found");
  });

  it("says so when there is no answer to use, or no key", async () => {
    const [bad] = (await events(
      appWith(fakeQuery("Sorry, no."))("/tell/step", "POST", say),
    )) as TellEvent[];
    expect(bad).toMatchObject({ type: "error" });
    const off = appWith(fakeQuery({}), { anthropicApiKey: null });
    expect((await t.json<TellState>(off("/tell"))).enabled).toBe(false);
    expect((await events(off("/tell/step", "POST", say)))[0]).toMatchObject({ type: "error" });
  });
});

describe("what Cody found", () => {
  it("reads areas, chores, tasks, plans and notes", async () => {
    const found = await foundIn({
      areas: [{ name: "Garage", owner_id: t.sam.id, covers: "The car and the tools" }],
      chores: [
        chore("Sweep the garage", { new_area: "garage", guessed: ["often", "nonsense"] }),
        chore("Wipe the counters", { area_id: kitchen.id, cadence: "daily" }),
        { title: "Fix the tap", cadence: "once", due_on: "2026-12-11", assignee_id: 999 },
      ],
      plans: [
        {
          title: "Robin's birthday",
          kind: "birthday",
          event_on: "2027-01-16",
          tasks: [{ title: "Order the cake", days_before: 7, person_id: t.sam.id }],
        },
      ],
      notes: [{ title: "Furnace filter", body: "16 by 25 by 1", about_id: 999 }],
    });
    expect(found.areas).toEqual([
      { name: "Garage", ownerId: t.sam.id, description: "The car and the tools" },
    ]);
    expect(found.chores).toMatchObject([
      { title: "Sweep the garage", newArea: "Garage", areaId: null, guessed: ["often"] },
      { title: "Wipe the counters", areaId: kitchen.id, newArea: null, guessed: [] },
      { title: "Fix the tap", cadence: "once", dueOn: "2026-12-11", assigneeId: null },
    ]);
    expect(found.plans).toMatchObject([{ title: "Robin's birthday", eventOn: "2027-01-16" }]);
    expect(found.notes).toEqual([
      { title: "Furnace filter", body: "16 by 25 by 1", aboutUserId: null, sensitive: false },
    ]);
  });

  it("never proposes a second copy, whether the model saw it or not", async () => {
    const plan = { title: "Lake trip", kind: "trip" as const, eventOn: "2027-06-12" };
    const lake = createPlan(t.db, me, TZ, plan).plan;
    const note = createNote(t.db, me, {
      title: "Bin day",
      body: "Tuesday",
      aboutUserId: null,
      sensitive: false,
    });
    const found = await foundIn({
      areas: [{ name: "the kitchen" }],
      chores: [
        chore("Take the bins out"),
        chore("Water the plants"),
        chore("Water plants"),
        chore("Water the plants", { area_id: kitchen.id }),
      ],
      plans: [{ ...plan, event_on: plan.eventOn, tasks: [{ title: "Book the cabin" }] }],
      notes: [{ title: "Bin day", body: "Wednesday" }],
      known: [
        { kind: "chore", id: bins.id, differs: "You said every day. Cody has it once a week." },
        { kind: "chore", id: 999 },
      ],
    });
    expect(found.areas).toEqual([]);
    // Once with no place, and once in the kitchen.
    expect(found.chores.map((c) => [c.title, c.areaId])).toEqual([
      ["Water the plants", null],
      ["Water the plants", kitchen.id],
    ]);
    expect(found.plans).toEqual([]);
    expect(found.notes).toEqual([]);
    expect(found.known).toEqual([
      {
        kind: "chore",
        id: bins.id,
        title: "Take out the bins",
        differs: "You said every day. Cody has it once a week.",
      },
      { kind: "area", id: kitchen.id, title: "Kitchen", differs: null },
      { kind: "plan", id: lake.id, title: "Lake trip", differs: null },
      { kind: "note", id: note.id, title: "Bin day", differs: "You said: Wednesday" },
    ]);
  });

  it("lets a finished task come up again", async () => {
    const task = repo.createChore(t.db, me, TZ, {
      title: "Buy light bulbs",
      areaId: null,
      assigneeId: null,
      cadence: "once",
    });
    repo.completeChore(t.db, me, TZ, task.id);
    const found = await foundIn({ chores: [chore("Buy light bulbs", { cadence: "once" })] });
    expect(found.chores).toHaveLength(1);
  });

  it("loses nothing that it can't place", async () => {
    const found = await foundIn({
      chores: [
        // It forgot to add the area.
        chore("Rake the leaves", { new_area: "Back yard" }),
        // A schedule no choice holds, which Cody bends and calls a guess.
        chore("Oil the hinges", { cadence: "every", every_days: 90 }),
        "not a chore",
        { cadence: "daily" },
      ],
      plans: [{ title: "Sam's party", kind: "birthday", tasks: [{ title: "Invite people" }] }],
      left_out: ["something about the blue thing"],
    });
    expect(found.areas.map((a) => a.name)).toEqual(["Back yard"]);
    expect(found.chores).toMatchObject([
      { title: "Rake the leaves", newArea: "Back yard" },
      { title: "Oil the hinges", cadence: "weekly", guessed: ["often"] },
      { title: "Pick the day for Sam's party", cadence: "once" },
    ]);
    expect(found.leftOut).toEqual(["something about the blue thing"]);
  });

  it("drops anything that looks like a secret, and says it did without repeating it", async () => {
    const found = await foundIn({
      chores: [
        chore("Pay with 4111 1111 1111 1111", { cadence: "once" }),
        chore("Change the wifi password", { cadence: "once" }),
      ],
      notes: [
        { title: "Wifi", body: "The wifi password is sunflower" },
        { title: "Alarm", body: "The alarm code for the door is 4 4 9 1" },
        { title: "Keys", body: "The safe combination is in the blue folder" },
      ],
    });
    expect(found.chores.map((c) => c.title)).toEqual(["Change the wifi password"]);
    expect(found.notes.map((n) => n.title)).toEqual(["Keys"]);
    expect(found.leftOut.join()).toMatch(/password or an account number/);
    expect(JSON.stringify(found)).not.toMatch(/4111|sunflower|4 9 1/);
  });

  it("ignores a due day that has passed", async () => {
    const found = await foundIn({
      chores: [{ title: "Post the parcel", cadence: "once", due_on: "2026-12-01" }],
    });
    expect(found.chores[0]).toMatchObject({ dueOn: null, note: null });
  });

  it("takes 100 things in one go", async () => {
    const many = Array.from({ length: 100 }, (_, i) => chore(`Job number ${i}`));
    expect((await foundIn({ chores: many })).chores).toHaveLength(100);
  });
});

/** Everything Cody found, saved the way the page does it. */
async function save(answer: unknown, session = "a-random-session-id", user = t.alex) {
  const found = await foundIn(answer);
  const body = tellBody({ session } as TellSession, found, "2026-12-08");
  return appWith(fakeQuery({}))("/tell/finish", "POST", body, user);
}

const HOUSE = () => ({
  areas: [{ name: "Garage" }],
  chores: [
    chore("Sweep the garage", { new_area: "Garage", guessed: ["often"] }),
    chore("Wipe the counters", { area_id: kitchen.id, cadence: "daily" }),
    chore("Clean the oven", { cadence: "every", every_days: 30 }),
    { title: "Fix the tap", cadence: "once" },
  ],
  plans: [
    {
      title: "Robin's birthday",
      kind: "birthday",
      event_on: "2027-01-16",
      tasks: [{ title: "Order the cake", days_before: 7, person_id: 2 }],
    },
  ],
  notes: [{ title: "Furnace filter", body: "16 by 25 by 1" }],
});

describe("saving it", () => {
  it("keeps everything in one go, as Cody working for the person", async () => {
    const saved = await t.json<TellSaved>(save(HOUSE()));
    expect(saved).toMatchObject({
      areas: 1,
      chores: 3,
      tasks: 1,
      plans: 1,
      notes: 1,
      skipped: 0,
    });
    const garage = repo.listAreas(t.db).find((a) => a.name === "Garage");
    const sweep = chores().find((c) => c.title === "Sweep the garage");
    expect(sweep).toMatchObject({
      areaId: garage?.id,
      made: { from: "tell", byId: t.alex.id, guessed: ["often"], checkedAt: null },
    });
    expect(chores().find((c) => c.title === "Order the cake")).toMatchObject({
      assigneeId: t.sam.id,
      made: { from: "tell", checkedAt: null },
    });
    const [line] = await history();
    expect(line).toMatchObject({
      id: saved.undoId,
      via: "cody",
      summary: "Told Cody about the house, which made 1 area, 3 chores, 1 task, 1 plan and 1 note",
      undoable: true,
      // The birthday's task goes with its plan, so it isn't counted.
      removesTell: { going: 7, staying: 0 },
    });
  });

  it("sends nobody a notification, then or at the evening nudge", async () => {
    for (const user of [t.alex, t.sam]) {
      t.db
        .prepare(
          "INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, 'k', 'a', 'x')",
        )
        .run(user.id, `https://push.example.com/${user.name}`);
    }
    await save({ chores: [chore("Mop the hall", { assignee_id: t.sam.id })] });
    await t.settle();
    expect(t.notifier.sent).toEqual([]);
  });

  it("saves the same session once, and what is there by now not at all", async () => {
    const first = await t.json<TellSaved>(save(HOUSE()));
    const count = chores().length;
    expect(await t.json<TellSaved>(save({ chores: [chore("Dust")] }))).toEqual(first);
    // Sam said the same things on another phone, before Alex saved.
    const body = tellBody(
      { session: "another-session-id" } as TellSession,
      {
        areas: [{ name: "Garage", ownerId: null, description: "" }],
        chores: [
          { ...FIELDS, title: "Sweep garage", newArea: "Garage", guessed: [], note: null },
          { ...FIELDS, title: "Take the bins out", newArea: null, guessed: [], note: null },
        ],
        plans: [],
        notes: [{ title: "furnace filter", body: "x", aboutUserId: null, sensitive: false }],
        known: [],
        leftOut: [],
      },
      "2026-12-08",
    );
    const again = await t.json<TellSaved>(
      appWith(fakeQuery({}))("/tell/finish", "POST", body, t.sam),
    );
    expect(again).toMatchObject({ skipped: 4, undoId: null });
    expect(chores()).toHaveLength(count);
  });

  it("saves nothing when one of them can't be saved", async () => {
    const before = { areas: repo.listAreas(t.db).length, chores: chores().length };
    const res = await appWith(fakeQuery({}))("/tell/finish", "POST", {
      session: "a-random-session-id",
      areas: [{ name: "Garage", ownerId: null, description: "" }],
      chores: [{ ...FIELDS, title: "Pay with 4111 1111 1111 1111", newArea: null, guessed: [] }],
    });
    expect(res.status).toBe(422);
    const { error } = (await res.json()) as { error: string };
    expect(error).toMatch(/^Nothing was saved. Chore 1:/);
    expect(error).not.toContain("4111");
    expect({ areas: repo.listAreas(t.db).length, chores: chores().length }).toEqual(before);
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM tell_sessions").get()).toMatchObject({ n: 0 });
  });
});

const FIELDS: ResetFields = {
  title: "Mop",
  areaId: null,
  assigneeId: null,
  cadence: "weekly",
  everyDays: null,
  weekday: null,
  flexible: false,
  ...ALWAYS,
};

describe("the first day of each chore", () => {
  it("spreads the ones that repeat, so they don't all land tonight", () => {
    const weekly = Array.from({ length: 14 }, () => FIELDS);
    const days = spreadStarts(weekly, "2026-12-08");
    expect(days.slice(0, 5)).toEqual([null, null, "2026-12-09", "2026-12-09", "2026-12-10"]);
    expect(days.at(-1)).toBe("2026-12-14");
    const monthly = { ...FIELDS, cadence: "every" as const, everyDays: 30 };
    expect(spreadStarts([monthly, monthly, monthly], "2026-12-08")).toEqual([
      null,
      "2026-12-18",
      "2026-12-28",
    ]);
  });

  it("leaves alone what has a day, dates or no repeat", () => {
    const alone: ResetFields[] = [
      { ...FIELDS, cadence: "daily" },
      { ...FIELDS, weekday: 2 },
      { ...FIELDS, cadence: "once" },
      { ...FIELDS, seasonFrom: "04-01", seasonTo: "10-31" },
      { ...FIELDS, startsOn: "2027-01-05" },
    ];
    expect(spreadStarts([...alone, ...alone], "2026-12-08")).toEqual(Array(10).fill(null));
  });
});

describe("undoing all of it", () => {
  const undoIt = (id: number | null) => appWith(fakeQuery({}))(`/history/${id}/undo`, "POST");

  it("takes everything back, and undoing that brings it all back", async () => {
    const before = chores().length;
    const { undoId } = await t.json<TellSaved>(save(HOUSE()));
    expect((await undoIt(undoId)).status).toBe(200);
    expect(chores()).toHaveLength(before);
    expect(repo.listAreas(t.db).map((a) => a.name)).toEqual(["Kitchen"]);
    expect(await t.json<Plan[]>(appWith(fakeQuery({}))("/plans"))).toEqual([]);
    expect(await t.json<Note[]>(appWith(fakeQuery({}))("/notes"))).toEqual([]);

    const [undone] = await history();
    expect(undone).toMatchObject({ undoable: true });
    expect(undone?.summary).toMatch(/^Undid: Told Cody about the house/);
    expect((await undoIt(undone?.id ?? 0)).status).toBe(200);
    expect(chores()).toHaveLength(before + 5);
    const sweep = chores().find((c) => c.title === "Sweep the garage");
    expect(repo.listAreas(t.db).find((a) => a.id === sweep?.areaId)?.name).toBe("Garage");
    expect((await t.json<Plan[]>(appWith(fakeQuery({}))("/plans")))[0]).toMatchObject({ tasks: 1 });
  });

  it("leaves what someone has checked, changed or done", async () => {
    const { undoId } = await t.json<TellSaved>(save(HOUSE()));
    const id = (title: string) => chores().find((c) => c.title === title)?.id ?? 0;
    const ask = appWith(fakeQuery({}));
    await ask("/check/keep", "POST", { items: [{ kind: "chore", id: id("Sweep the garage") }] });
    await ask(`/chores/${id("Clean the oven")}`, "PATCH", { cadence: "weekly" });
    await ask(`/chores/${id("Fix the tap")}/done`, "POST");

    const entry = (await history()).find((h) => h.id === undoId);
    // The garage stays too, because something that stays is in it.
    expect(entry).toMatchObject({ undoable: true, removesTell: { going: 3, staying: 4 } });
    expect((await undoIt(undoId)).status).toBe(200);
    const left = chores().map((c) => c.title);
    expect(left).toEqual(expect.arrayContaining(["Sweep the garage", "Clean the oven"]));
    expect(left).not.toContain("Wipe the counters");
    expect(repo.listAreas(t.db).map((a) => a.name)).toContain("Garage");
  });

  it("has nothing left to offer once everything is checked", async () => {
    const { undoId } = await t.json<TellSaved>(save({ chores: [chore("Dust the shelves")] }));
    const { chores: list } = await toCheck();
    await appWith(fakeQuery({}))("/check/keep", "POST", {
      items: list.map(({ id }) => ({ kind: "chore", id })),
    });
    expect((await history()).find((h) => h.id === undoId)).toMatchObject({
      undoable: false,
      removesTell: null,
    });
  });
});

describe("the look before saving", () => {
  it("counts by area, with the new ones marked and the loose ones last", async () => {
    const found = await foundIn({
      areas: [{ name: "Garage" }],
      chores: [
        chore("Call the bank", { cadence: "once" }),
        chore("Sweep the garage", { new_area: "Garage" }),
        chore("Wipe the counters", { area_id: kitchen.id }),
      ],
    });
    expect(tellGroups(found, [kitchen]).map((g) => [g.title, g.isNew, g.chores.length])).toEqual([
      ["Garage", true, 1],
      ["Kitchen", false, 1],
      ["No area", false, 1],
    ]);
    const none = { areas: 0, chores: 0, tasks: 0, plans: 0, notes: 0 };
    expect(tellCount(none)).toBe("nothing");
    expect(tellCount({ ...none, chores: 2, notes: 1 })).toBe("2 chores and 1 note");
    expect(tellCount({ areas: 1, chores: 2, tasks: 1, plans: 1, notes: 3 })).toBe(
      "1 area, 2 chores, 1 task, 1 plan and 3 notes",
    );
  });
});

describe("things to buy", () => {
  const list = () => openGroceries(t.db).map((i) => [i.amount, i.name].filter(Boolean).join(" "));

  it("go on the grocery list, once, and undo takes the new ones off", async () => {
    addGroceries(t.db, { userId: t.sam.id, via: "app" }, testConfig.timezone, [{ name: "Milk" }]);
    const saved = await t.json<TellSaved>(
      save({
        groceries: [
          { name: "milk" },
          { name: "diapers", amount: "1 case" },
          { name: "Diapers" },
          { name: "tea" },
        ],
      }),
    );
    expect(saved).toMatchObject({ groceries: 2, chores: 0, skipped: 1 });
    expect(list()).toEqual(["Milk", "1 case Diapers", "Tea"]);
    const [line] = await history();
    expect(line).toMatchObject({
      summary: "Told Cody about the house, which made 2 groceries",
      removesTell: { going: 2, staying: 0 },
    });
    await t.request(t.alex, `/api/history/${saved.undoId}/undo`, "POST");
    expect(list()).toEqual(["Milk"]);
    const [undone] = await history();
    await t.request(t.alex, `/api/history/${undone?.id}/undo`, "POST");
    expect(list()).toEqual(["Milk", "1 case Diapers", "Tea"]);
  });
});
