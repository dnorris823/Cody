// Dinners: the plan, the tired evening, and what Cody may suggest. The model is a fake, and
// every dinner, event and food here is invented.

import type { Options } from "@anthropic-ai/claude-agent-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QueryFn } from "../server/agent/chat.ts";
import { codyTools } from "../server/agent/tools.ts";
import { createApp } from "../server/app.ts";
import type { Calendar } from "../server/calendar.ts";
import type { Config } from "../server/config.ts";
import { busyEvenings, dinnerLine, dinnerOn, listMeals, roomByDay } from "../server/meals.ts";
import * as repo from "../server/repo.ts";
import { setUsualEvenings } from "../server/tonight.ts";
import {
  cleanCareful,
  cleanWhy,
  type DinnerIdeas,
  type DinnerWeek,
  easyOnes,
  type Meal,
  type MealFields,
  type MealsState,
  namesAvoided,
  needsOf,
  readIngredients,
  realLink,
} from "../shared/meals.ts";
import type { ResetEvent, ResetSaved, ResetState } from "../shared/reset.ts";
import type { HistoryEntry, User } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

const TZ = "America/Los_Angeles";
// Sunday, January 10, 2027, 5 p.m. in Los Angeles.
const SUNDAY = new Date("2027-01-11T01:00:00Z");
const [SUN, MON, TUE, WED, THU] = [
  "2027-01-10",
  "2027-01-11",
  "2027-01-12",
  "2027-01-13",
  "2027-01-14",
] as const;
const SAID = "the purple elephant eats noodles";
const config: Config = { ...testConfig, anthropicApiKey: "test-key" };

const fields = (name: string, over: Partial<MealFields> = {}): MealFields => ({
  name,
  ingredients: [],
  minutes: 30,
  effort: "some",
  link: null,
  careful: null,
  ...over,
});

let t: ReturnType<typeof makeApp>;
const calendar: Calendar = {
  eventsBetween: async () => [],
  range: async (from, days) => ({
    status: "ok",
    calendars: [],
    days: [
      {
        date: from ?? SUN,
        events: [{ title: "Budget meeting", time: "5:30 PM to 7:00 PM" }],
      },
    ].slice(0, days) as never,
  }),
  yearAhead: async () => ({ from: SUN, to: "2028-01-10", events: [] }),
  details: async () => ({ status: "not-found" }),
};

interface Call {
  prompt: string;
  options: Options;
}
function fakeQuery(answer: unknown, calls: Call[] = [], subtype = "success"): QueryFn {
  const text = typeof answer === "string" ? answer : JSON.stringify(answer);
  return ((params: Call) => {
    calls.push(params);
    return (async function* () {
      yield { type: "assistant", message: { content: [{ type: "text", text }] } };
      yield {
        type: "result",
        subtype,
        num_turns: 1,
        total_cost_usd: 0.01,
        usage: {
          input_tokens: 900,
          output_tokens: 200,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      };
    })();
  }) as unknown as QueryFn;
}
const withCody = (answer: unknown, calls: Call[] = [], subtype = "success") => {
  const app = createApp(t.db, config, t.notifier, calendar, fakeQuery(answer, calls, subtype));
  return (path: string, method = "GET", body?: unknown, user: User = t.alex) =>
    app.request(`/api${path}`, {
      method,
      headers: {
        "tailscale-user-login": user.tailscaleLogin ?? "",
        "content-type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
};

const post = (path: string, body: unknown, user: User = t.alex) =>
  t.request(user, `/api${path}`, "POST", body);
const put = (day: string, pick: unknown) =>
  t.request(t.alex, `/api/dinners/${day}`, "PUT", { pick });
const make = (name: string, over: Partial<MealFields> = {}) =>
  t.json<Meal>(post("/meals", fields(name, over)));
const on = (day: string) => dinnerOn(t.db, day)?.name ?? null;
const history = () => t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
const undo = async (n = 0) => {
  const line = (await history())[n];
  return t.request(t.alex, `/api/history/${line?.id}/undo`, "POST");
};

beforeEach(() => {
  vi.useFakeTimers({ now: SUNDAY, toFake: ["Date"] });
  t = makeApp();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the usual dinners", () => {
  it("keep what somebody typed, and undo each change", async () => {
    const tacos = await make("Tacos", { ingredients: readIngredients("1 lb beef, tortillas") });
    expect(tacos.ingredients).toEqual([
      { name: "beef", amount: "1 lb" },
      { name: "tortillas", amount: "" },
    ]);
    await t.request(t.alex, `/api/meals/${tacos.id}`, "PATCH", { effort: "easy" });
    await undo();
    expect(listMeals(t.db, SUN)[0]?.effort).toBe("some");
    await t.request(t.alex, `/api/meals/${tacos.id}`, "DELETE");
    expect(listMeals(t.db, SUN)).toEqual([]);
    await undo();
    expect(listMeals(t.db, SUN)[0]?.name).toBe("Tacos");
  });

  it("say when each was last planned, up to today", async () => {
    const tacos = await make("Tacos");
    await put(SUN, { kind: "meal", mealId: tacos.id });
    await put(WED, { kind: "meal", mealId: tacos.id });
    // One dinner is on one evening of the plan, so it moved.
    expect([on(SUN), on(WED)]).toEqual([null, "Tacos"]);
    vi.setSystemTime(new Date("2027-01-16T20:00:00Z"));
    const state = await t.json<MealsState>(t.request(t.alex, "/api/meals"));
    expect(state.meals[0]?.lastOn).toBe(WED);
  });

  it("take only a web address as a link, and never a secret", async () => {
    expect(realLink("recipes.example.com/tacos")).toBe("https://recipes.example.com/tacos");
    for (const bad of [
      "javascript:alert(1)",
      "data:text/html,x",
      "https://me:pw@example.com",
      "x",
    ]) {
      expect(realLink(bad), bad).toBeNull();
    }
    const link = await post("/meals", fields("Tacos", { link: "javascript:alert(1)" }));
    expect(link.status).toBe(400);
    const secret = await post(
      "/meals",
      fields("Tacos", { ingredients: [{ name: "password: hunter2hunter2", amount: "" }] }),
    );
    expect(secret.status).toBe(422);
  });

  it("keep the foods to avoid out of the history's words", async () => {
    await t.request(t.alex, "/api/meals/avoid", "PUT", { avoid: "No purple beans" });
    const [line] = await history();
    expect(line?.summary).toBe("Changed the foods to avoid");
    await undo();
    expect((await t.json<MealsState>(t.request(t.alex, "/api/meals"))).avoid).toBe("");
  });
});

describe("the tired evening", () => {
  let chili: Meal;
  let eggs: Meal;
  let toast: Meal;
  const tired = async (pick: unknown) =>
    t.json<{ movedTo: string | null; dropped: string | null }>(post("/dinners/tonight", pick));

  beforeEach(async () => {
    chili = await make("Chili");
    eggs = await make("Eggs", { effort: "easy", minutes: 10 });
    toast = await make("Toast", { effort: "easy", minutes: 5 });
    await put(SUN, { kind: "meal", mealId: chili.id });
  });

  it("moves what was planned to the next open evening, with one undo", async () => {
    await put(MON, { kind: "takeout" });
    expect(await tired({ kind: "leftovers" })).toEqual({ movedTo: TUE, dropped: null });
    expect([on(SUN), on(MON), on(TUE)]).toEqual(["Leftovers", "Takeout", "Chili"]);
    const [line] = await history();
    expect(line?.summary).toBe(
      "Went easy tonight with Leftovers, and moved Chili to Tuesday, January 12",
    );
    await undo();
    expect([on(SUN), on(TUE)]).toEqual(["Chili", null]);
  });

  it("passes over an evening that is full, while there is another", async () => {
    repo.createChore(t.db, { userId: t.alex.id, via: "app" }, TZ, {
      title: "Paint the fence",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "once",
      dueOn: MON,
      typedEstimateMinutes: 240,
    });
    expect((await tired({ kind: "takeout" })).movedTo).toBe(TUE);
  });

  it("knows an evening with something on the calendar around dinner", async () => {
    const at = (day: string, from: string, to: string) => ({
      date: day,
      events: [{ allDay: false, start: `${day}T${from}:00-08:00`, end: `${day}T${to}:00-08:00` }],
    });
    const range = async () => ({
      status: "ok",
      calendars: [],
      days: [at(MON, "17:30", "19:00"), at(TUE, "09:00", "10:00"), at(WED, "21:00", "22:00")],
    });
    expect([...(await busyEvenings({ range } as never, TZ))]).toEqual([MON]);
  });

  it("swaps with an easy one from later in the week", async () => {
    await put(WED, { kind: "meal", mealId: eggs.id });
    expect((await tired({ kind: "meal", mealId: eggs.id })).movedTo).toBe(WED);
    expect([on(SUN), on(WED)]).toEqual(["Eggs", "Chili"]);
  });

  it("says so when every evening is taken", async () => {
    for (let n = 11; n <= 16; n++) await put(`2027-01-${n}`, { kind: "takeout" });
    expect(await tired({ kind: "leftovers" })).toEqual({ movedTo: null, dropped: "Chili" });
  });

  it("offers their own easy ones, and the ones not planned this week first", async () => {
    await put(MON, { kind: "meal", mealId: eggs.id });
    const easy = await t.json<Meal[]>(t.request(t.alex, "/api/dinners/easy"));
    expect(easy.map((m) => m.name)).toEqual(["Toast", "Eggs"]);
    const week = await t.json<DinnerWeek>(t.request(t.alex, "/api/dinners"));
    expect(easyOnes([chili, toast], week.days, SUN).map((m) => m.name)).toEqual(["Toast"]);
  });

  it("is on the plan and in the brief in one line, and never late", async () => {
    expect(dinnerLine(t.db, SUN)).toBe("Dinner tonight: Chili, 30 min.");
    expect(dinnerLine(t.db, MON)).toBeNull();
    vi.setSystemTime(new Date("2027-01-12T20:00:00Z"));
    const text = JSON.stringify(await t.json(t.request(t.alex, "/api/dinners")));
    expect(text).not.toContain(SUN);
    expect(text).not.toMatch(/late|missed|overdue/i);
  });
});

describe("what Cody may say", () => {
  const quick = { minutes: 15, effort: "easy" as const };
  it("keeps a reason about the evening and drops one about a person", () => {
    const why = (said: string) => cleanWhy(said, quick, ["Alex", "Sam"]);
    expect(why("Late meeting, so this one takes 15 minutes")).toBe(
      "Late meeting, so this one takes 15 minutes",
    );
    expect(why("Not had for three weeks")).toBe("Not had for three weeks");
    for (const said of [
      "Sam has a full evening",
      "Alex cooks more than Sam",
      "Her evening is full",
      "Lots of chores that night",
      "Safe for a nut allergy",
      "This one is gluten-free",
      "",
    ]) {
      expect(why(said), said).toBe("Takes about 15 minutes");
    }
  });

  it("keeps a warning and drops a promise", () => {
    expect(cleanCareful("Cut the grapes lengthwise for small children.")).toContain("grapes");
    expect(cleanCareful("Popcorn is not safe for a toddler.")).toContain("not safe");
    expect(cleanCareful("Safe for the baby.")).toBeNull();
    expect(cleanCareful("Nut-free.")).toBeNull();
  });

  it("knows a food from what the family avoids", () => {
    const has = (food: string, avoid: string) =>
      namesAvoided({ name: "Dinner", ingredients: [{ name: food, amount: "" }] }, avoid);
    expect(has("Mushrooms", "No mushrooms. Nothing very spicy.")).toBe(true);
    expect(has("Peanut butter", "peanuts, shrimp")).toBe(true);
    expect(has("Rice", "No mushrooms. Nothing very spicy.")).toBe(false);
    expect(has("Rice", "")).toBe(false);
  });

  it("adds up what several dinners need", () => {
    const needs = needsOf([
      { name: "Tacos", ingredients: readIngredients("2 onions, cheddar") },
      { name: "Chili", ingredients: readIngredients("1 onion, beans") },
    ]);
    expect(needs).toContainEqual({ name: "onions", amount: "3", meals: ["Tacos", "Chili"] });
    expect(needs).toHaveLength(3);
  });
});

describe("Cody's suggestions", () => {
  const idea = (day: string, over: Record<string, unknown> = {}) => ({
    day,
    why: "Late meeting, so this one is quick",
    ...over,
  });

  it("knows the calendar, the plan and the food to avoid, and nobody's own evening", async () => {
    const tacos = await make("Tacos", { effort: "easy" });
    await t.request(t.alex, "/api/meals/avoid", "PUT", { avoid: "No mushrooms" });
    const calls: Call[] = [];
    const cody = withCody({ dinners: [idea(MON, { meal_id: tacos.id })] }, calls);
    const res = await cody("/dinners/suggest", "POST", { asked: SAID });
    expect(await t.json<DinnerIdeas>(res)).toEqual({
      ideas: [
        expect.objectContaining({
          day: MON,
          mealId: tacos.id,
          why: "Late meeting, so this one is quick",
        }),
      ],
    });
    const [call] = calls;
    const sent = JSON.parse(call?.prompt ?? "{}");
    expect(sent.evenings[0]).toEqual({
      day: SUN,
      weekday: "Sunday",
      events: ["5:30 PM to 7:00 PM Budget meeting"],
      room: expect.stringMatching(/^(little|some|plenty)$/),
      planned: null,
    });
    expect(sent).toMatchObject({ avoid: "No mushrooms", asked: SAID });
    expect(call?.prompt).not.toMatch(/Alex|Sam\b|minutes_free/);
    expect(call?.options).toMatchObject({ tools: [], maxTurns: 1 });
    // The cost is on the costs page under its own name, and the words are nowhere.
    const runs = t.db.prepare("SELECT kind, cost_usd FROM agent_runs").all();
    expect(runs).toEqual([{ kind: "dinners", cost_usd: 0.01 }]);
    const tables = t.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
    for (const { name } of tables as Array<{ name: string }>) {
      expect(JSON.stringify(t.db.prepare(`SELECT * FROM ${name}`).all()), name).not.toContain(SAID);
    }
    expect(on(MON)).toBeNull();
  });

  it("drops what doesn't fit", async () => {
    const tacos = await make("Tacos");
    await put(TUE, { kind: "takeout" });
    await t.request(t.alex, "/api/meals/avoid", "PUT", { avoid: "mushrooms" });
    const cody = withCody({
      dinners: [
        idea(MON, { meal_id: tacos.id }),
        idea(MON, { name: "Second for Monday" }),
        idea(TUE, { name: "Taken evening" }),
        idea("2026-01-01", { name: "Long ago" }),
        idea(WED, { name: "tacos" }),
        idea(WED, { name: "Risotto", ingredients: ["rice", "1 lb mushrooms"] }),
        idea(THU, {
          name: "soup",
          ingredients: ["2 leeks"],
          minutes: 40,
          careful: "Allergy-safe.",
        }),
      ],
    });
    const { ideas } = await t.json<DinnerIdeas>(cody("/dinners/suggest", "POST", {}));
    expect(ideas.map((i) => [i.day, i.meal.name])).toEqual([
      [MON, "Tacos"],
      [THU, "Soup"],
    ]);
    expect(ideas[1]?.meal.careful).toBeNull();
  });

  it("gives an answer nobody can use as a sentence", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const [answer, subtype] of [
      ["no json", "success"],
      [{ dinners: [] }, "success"],
      [{ dinners: [] }, "error_max_turns"],
    ] as const) {
      const res = await withCody(answer, [], subtype)("/dinners/suggest", "POST", {});
      expect(res.status).toBe(424);
      expect(((await res.json()) as { error: string }).error).toMatch(/^Cody /);
    }
  });

  it("saves what somebody approved as one change, and keeps an evening that is taken", async () => {
    const tacos = await make("Tacos");
    await put(TUE, { kind: "takeout" });
    const saved = await t.json<{ meals: Meal[]; skipped: string[] }>(
      post("/dinners", {
        dinners: [
          { day: MON, mealId: tacos.id },
          { day: TUE, mealId: null, meal: fields("Stew") },
          {
            day: WED,
            mealId: null,
            meal: fields("Soup", { ingredients: readIngredients("leeks") }),
          },
        ],
      }),
    );
    expect(saved.meals.map((m) => m.name)).toEqual(["Tacos", "Soup"]);
    expect(saved.skipped).toEqual(["Stew"]);
    const [line] = await history();
    expect(line).toMatchObject({ via: "cody", summary: "Planned 2 dinners: Tacos and Soup" });
    await undo();
    expect([on(MON), on(TUE), on(WED)]).toEqual([null, "Takeout", null]);
    expect(listMeals(t.db, SUN).map((m) => m.name)).toEqual(["Tacos"]);
  });

  it("fills in the dinners somebody names, and leaves out one that is there", async () => {
    await make("Tacos");
    const calls: Call[] = [];
    const cody = withCody(
      {
        dinners: [
          { name: "tacos", ingredients: ["beef"], minutes: 20, effort: "easy" },
          { name: "noodle soup", ingredients: ["1 lb noodles", "carrots"], minutes: 25 },
        ],
      },
      calls,
    );
    const { meals } = await t.json<{ meals: MealFields[] }>(
      cody("/meals/fill-in", "POST", { said: SAID }),
    );
    expect(meals).toEqual([
      fields("Noodle soup", {
        minutes: 25,
        ingredients: [
          { name: "noodles", amount: "1 lb" },
          { name: "carrots", amount: "" },
        ],
      }),
    ]);
    expect(calls[0]?.prompt).toContain(SAID);
    expect(listMeals(t.db, SUN)).toHaveLength(1);
    const secret = await cody("/meals/fill-in", "POST", { said: "password: hunter2hunter2" });
    expect(secret.status).toBe(422);
    expect(calls).toHaveLength(1);
  });

  it("measures an evening for the whole house", () => {
    const me = { userId: t.alex.id, via: "app" } as const;
    repo.createChore(t.db, me, TZ, {
      title: "Mop",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "once",
      dueOn: TUE,
      typedEstimateMinutes: 60,
    });
    setUsualEvenings(t.db, me, TZ, t.alex.id, [30, 30, 30, 30, 30, 30, 30]);
    setUsualEvenings(t.db, me, TZ, t.sam.id, [30, 30, 30, 30, 30, 30, 30]);
    const room = roomByDay(t.db, TZ, 7);
    expect([room.get(TUE), room.get(WED)]).toEqual(["little", "plenty"]);
  });
});

describe("dinners in the Sunday reset", () => {
  const step = async (answer: unknown) => {
    const res = await withCody(answer)("/reset/step", "POST", {
      talk: SAID,
      answers: [],
      round: 0,
      model: "claude-haiku-5-5",
      effort: "low",
    });
    const events = (await res.text())
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => JSON.parse(line.slice(5)) as ResetEvent);
    const last = events.at(-1);
    if (last?.type !== "step" || last.step.kind !== "changes")
      throw new Error(JSON.stringify(last));
    return last.step.changes;
  };

  it("are on the agenda, and Cody proposes some with the other changes", async () => {
    const tacos = await make("Tacos");
    await put(TUE, { kind: "takeout" });
    const state = await t.json<ResetState>(withCody({})("/reset"));
    expect(state.agenda.dinners.filter((d) => d.dinner).map((d) => d.day)).toEqual([TUE]);
    const changes = await step({
      heard: ["Busy Monday"],
      summary: "- Busy week",
      dinners: [
        { day: MON, meal_id: tacos.id, why: "Sam is out late" },
        { day: TUE, meal_id: tacos.id, why: "x" },
      ],
    });
    expect(changes).toEqual([
      expect.objectContaining({
        kind: "dinner",
        day: MON,
        mealId: tacos.id,
        why: "Takes about 30 minutes",
      }),
    ]);
  });

  it("are saved with the rest, and one undo takes back all of it", async () => {
    const tacos = await make("Tacos", { ingredients: readIngredients("beef") });
    const bins = repo.createChore(t.db, { userId: t.alex.id, via: "app" }, TZ, {
      title: "Bins",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "weekly",
    });
    const body = {
      session: "a-session-of-16-chars",
      summary: "- Busy week",
      changes: [
        { kind: "drop", choreId: bins.id },
        { kind: "dinner", day: MON, mealId: tacos.id },
        { kind: "dinner", day: "2027-01-17", mealId: null, meal: fields("Soup") },
      ],
    };
    const saved = await t.json<ResetSaved>(post("/reset/finish", body));
    expect(saved.changes).toBe(3);
    expect(saved.dinners.map((m) => m.name)).toEqual(["Tacos", "Soup"]);
    // A lost answer, sent again.
    expect(await t.json<ResetSaved>(post("/reset/finish", body))).toEqual(saved);
    // The Sunday after is eight days away, and it still shows.
    const week = await t.json<DinnerWeek>(t.request(t.alex, "/api/dinners"));
    expect(week.days.at(-1)).toMatchObject({ day: "2027-01-17", dinner: { name: "Soup" } });
    const notes = await t.json<Array<{ body: string }>>(t.request(t.alex, "/api/notes"));
    expect(notes[0]?.body).toContain("- Dinner on Monday, January 11: Tacos");

    const chores = () => repo.listChores(t.db, TZ, t.alex.id).map((c) => c.title);
    expect(chores()).toEqual([]);
    const undone = await t.request(t.alex, `/api/history/${saved.undoId}/undo`, "POST");
    expect(undone.status).toBe(200);
    expect([on(MON), on("2027-01-17")]).toEqual([null, null]);
    expect(chores()).toEqual(["Bins"]);
    expect(await t.json(t.request(t.alex, "/api/notes"))).toEqual([]);
    expect((await history())[0]?.summary).toMatch(/^Undid: Planned the week of January 11/);
  });

  it("leaves alone what somebody changed since", async () => {
    const tacos = await make("Tacos");
    const saved = await t.json<ResetSaved>(
      post("/reset/finish", {
        session: "a-session-of-16-chars",
        summary: "- Week",
        changes: [{ kind: "dinner", day: MON, mealId: tacos.id }],
      }),
    );
    await put(MON, { kind: "takeout" });
    await t.request(t.alex, `/api/history/${saved.undoId}/undo`, "POST");
    expect(on(MON)).toBe("Takeout");
    expect(await t.json(t.request(t.alex, "/api/notes"))).toEqual([]);
  });

  it("says so when the evening got a dinner in the meantime", async () => {
    const tacos = await make("Tacos");
    await put(MON, { kind: "takeout" });
    const res = await post("/reset/finish", {
      session: "a-session-of-16-chars",
      summary: "",
      changes: [{ kind: "dinner", day: MON, mealId: tacos.id }],
    });
    expect(res.status).toBe(409);
    expect(on(MON)).toBe("Takeout");
  });
});

describe("dinner in the chat", () => {
  it("reads the plan and sets one evening", async () => {
    const tacos = await make("Tacos");
    const tools = codyTools({
      db: t.db,
      timezone: TZ,
      notifier: t.notifier,
      calendar,
      user: t.alex,
    });
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const tool = tools.find((x) => x.name === name);
      // biome-ignore lint/suspicious/noExplicitAny: each tool checks its own input
      const result = await tool?.handler(args as any, undefined);
      if (!result) throw new Error(`no tool ${name}`);
      return (result.content[0] as { text: string }).text;
    };
    await call("plan_dinner", { day: MON, meal_id: tacos.id });
    expect(on(MON)).toBe("Tacos");
    expect(JSON.parse(await call("list_dinners")).evenings[1]).toMatchObject({
      day: MON,
      planned: "Tacos",
    });
    await call("plan_dinner", { day: MON, what: "open" });
    expect(on(MON)).toBeNull();
  });
});
