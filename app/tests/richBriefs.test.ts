// Briefs with cards: what the model's text can and can't do, what the cards hold, and who can
// read which brief. Everything here is invented, and no test reaches a model or a search.

import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import { extrasPrompt, freeTimes, readExtras } from "../server/briefExtras.ts";
import {
  type BriefDeps,
  type BriefRequest,
  type BriefWriter,
  briefJobs,
  readAnswer,
  writeBrief,
  writerRequest,
} from "../server/briefs.ts";
import { historyRequest, type TopicsAnswer, topicsRequest } from "../server/briefTopics.ts";
import type { Calendar } from "../server/calendar.ts";
import { MIGRATIONS, migrate } from "../server/db.ts";
import { createMeal, setDinner } from "../server/meals.ts";
import { createPlan } from "../server/plans.ts";
import * as repo from "../server/repo.ts";
import { tick } from "../server/scheduler.ts";
import { setTown } from "../server/weather.ts";
import {
  type BriefBlock,
  type BriefCard,
  cardTitle,
  plainText,
  readBlocks,
  STOPS_HERE,
  textsIn,
  wholeParagraphs,
} from "../shared/briefBlocks.ts";
import {
  type BriefForm,
  type BriefReading,
  cardLines,
  codyInstructions,
  isOpenEnded,
  NO_CHOICES,
  type PastBriefs,
  partsOf,
  systemPrompt,
  topicsCost,
} from "../shared/briefs.ts";
import type { Forecast } from "../shared/forecast.ts";
import type { BriefKind, CalendarEvent, User } from "../shared/types.ts";
import { isOldBriefAddress } from "../src/pages/registry.tsx";
import { makeApp, testConfig } from "./helpers.ts";

const tz = "America/Los_Angeles";
/** Thursday, January 15, 2026, at noon in Los Angeles. */
const noon = new Date("2026-01-15T20:00:00Z");

const event = (title: string, start: string, hours = 1): CalendarEvent => ({
  key: `family/${title}`,
  calendarIds: ["family"],
  calendar: "Family",
  color: "#336699",
  title,
  allDay: false,
  start,
  end: new Date(Date.parse(start) + hours * 3_600_000).toISOString(),
  time: "2 PM to 3 PM",
  free: false,
  holiday: false,
  private: false,
  busyOnly: false,
  overlapsWith: [],
});

const forecast = (at = noon): Forecast => ({
  at: at.toISOString(),
  rainBefore: null,
  hours: Array.from({ length: 30 }, (_, n) => ({
    at: new Date(at.getTime() + n * 3_600_000).toISOString(),
    temperature: 40 + n,
    feelsLike: 40,
    chance: 10,
    rain: 0,
    snow: 0,
    light: n < 5,
    kind: "cloudy",
    strength: 0,
    cloud: 80,
    wind: 3,
    gusts: 5,
  })),
  days: [
    {
      date: "2026-01-15",
      kind: "cloudy",
      strength: 0,
      high: 51,
      low: 40,
      chance: 10,
      rain: 0,
      snow: 0,
      wind: 3,
      gusts: 5,
      sunrise: "",
      sunset: "",
    },
  ],
});

let t: ReturnType<typeof makeApp>;
let deps: BriefDeps & { writer: BriefWriter };
let written: BriefRequest[];
let searches: Array<{ what: readonly string[] | string; deep: boolean }>;
let text: string;
let extras: string;
let cut: boolean;
let events: CalendarEvent[];

const answer = (said: string, n: number): TopicsAnswer => ({
  found: {
    text: said,
    sources: Array.from({ length: n }, (_, i) => ({
      title: `Page ${i + 1}`,
      url: `https://news.example.com/${encodeURIComponent(said.slice(0, 8))}/${i}`,
    })),
  },
  problem: null,
  inputTokens: 8000,
  outputTokens: 200,
  searches: 1,
});

beforeEach(() => {
  t = makeApp();
  [written, searches, text, extras, cut] = [[], [], "A calm day.", "", false];
  events = [event("Dentist", "2026-01-15T22:00:00Z"), event("Swim gala", "2026-01-16T18:00:00Z")];
  const calendar: Calendar = {
    eventsBetween: async (from, to) =>
      events.filter((e) => Date.parse(e.start) >= +from && Date.parse(e.start) < +to),
    range: async () => ({ status: "ok", calendars: [], days: [] }),
    yearAhead: async () => ({ from: "2026-01-15", to: "2027-01-15", events: [] }),
    details: async () => ({ status: "not-found" }),
  };
  deps = {
    db: t.db,
    timezone: tz,
    calendar,
    notifier: t.notifier,
    writer: {
      model: "claude-sonnet-5-5",
      write: async (request) => {
        written.push(request);
        const small = request.system.includes("small extras");
        const said = small ? extras : text;
        return { text: said, problem: null, cut: cut && !small, inputTokens: 1, outputTokens: 1 };
      },
    },
    searcher: {
      search: async (topics, _today, deep = false) => {
        searches.push({ what: topics, deep });
        return answer(`News about ${topics.join(" and ")}. [[groceries]]`, 3);
      },
      history: async (today) => {
        searches.push({ what: today, deep: false });
        return answer("In 1759 a museum opened in London.", 2);
      },
    },
    weather: { forecast: async (_town, _zone, at) => forecast(new Date(at ?? noon)) },
  };
});

const only = (kind: BriefKind, ...on: string[]): BriefForm["parts"] =>
  Object.fromEntries(partsOf(kind).map(([part]) => [part, on.includes(part)]));

function app() {
  const made = createApp(
    t.db,
    testConfig,
    t.notifier,
    deps.calendar,
    undefined,
    deps.writer,
    undefined,
    deps.searcher,
  );
  return async (user: User, path: string, method = "GET", body?: unknown) =>
    made.request(`/api${path}`, {
      method,
      headers: {
        "tailscale-user-login": user.tailscaleLogin ?? "",
        "content-type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
}
async function save(over: Partial<BriefForm>, kind: BriefKind = "morning", user = t.alex) {
  const res = await app()(user, `/briefs/${kind}/mine`, "PUT", { ...NO_CHOICES, ...over });
  expect(res.status).toBe(200);
}
const sent = (kind: BriefKind = "morning", user = t.alex, at = noon) =>
  writeBrief(deps, user, kind, "on-demand", at);
const cardsIn = (blocks: BriefBlock[] | null): BriefCard[] =>
  (blocks ?? []).flatMap((b) => (b.t === "card" ? [b.card] : []));
const card = <K extends BriefCard["is"]>(blocks: BriefBlock[] | null, is: K) =>
  cardsIn(blocks).find((c) => c.is === is) as Extract<BriefCard, { is: K }> | undefined;
const shape = (blocks: BriefBlock[] | null) =>
  (blocks ?? []).map((b) => (b.t === "card" ? b.card.is : b.t));

// ---------------------------------------------------------------- reading the text

describe("the model's text", () => {
  const read = (said: string, ...parts: string[]) => readBlocks(said, new Set(parts));

  it("becomes headings, paragraphs, lists and bold", () => {
    expect(
      read("## Today\n\nThe **dentist** is at 2.\nThen home.\n\n- One\n- **Two**\n\n1. A\n2) B"),
    ).toEqual([
      { t: "h", text: "Today" },
      { t: "p", words: ["The ", { b: "dentist" }, " is at 2.\nThen home."] },
      { t: "ul", items: [["One"], [{ b: "Two" }]] },
      { t: "ol", items: [["A"], ["B"]] },
    ]);
  });

  it("holds no HTML, picture, link or code, whatever is in it", () => {
    const hostile = [
      '# <img src=x onerror="alert(1)"> Hello',
      "<script>steal()</script> See [the bank](https://evil.example.com/a) or https://evil.example.com/b.",
      "![pixel](https://evil.example.com/p.png)",
      "[click](javascript:alert(1))",
      "| a | b |\n|---|---|\n| 1 | 2 |",
      "```js\nrun()\n```",
      "<!-- hidden --><a href='https://evil.example.com'>here</a>",
    ].join("\n\n");
    const all = textsIn(read(hostile)).join("\n");
    expect(all).not.toMatch(/<|evil|https?:|javascript|pixel|```|\|/);
    expect(all).toContain("See the bank or");
    expect(all).toContain("a, b");
  });

  it("places a card only for a part that is on, on its own line, and once", () => {
    const said =
      "One.\n\n[[weather]]\n\nTwo [[events]] three.\n\n[[weather]]\n\n[[notes]]\n\n[[settings]]\n\n**[[ Dinner ]]**";
    expect(read(said, "weather", "events", "dinner")).toEqual([
      { t: "p", words: ["One."] },
      { t: "place", part: "weather" },
      { t: "p", words: ["Two  three."] },
      { t: "place", part: "dinner" },
    ]);
    expect(read(said).map((b) => b.t)).toEqual(["p", "p"]);
  });

  it("drops a heading whose card is off", () => {
    expect(read("Hi.\n\n## Weather\n[[weather]]\n\n## Tonight\n[[chores]]", "chores")).toEqual([
      { t: "p", words: ["Hi."] },
      { t: "h", text: "Tonight" },
      { t: "place", part: "chores" },
    ]);
  });
});

// ---------------------------------------------------------------- no limit

describe("no limit on the length", () => {
  it("adds no words about length, and only for these two is there more room", () => {
    for (const look of [null, "plain"] as const) {
      const form = { ...NO_CHOICES, look, length: "free" } as const;
      expect(codyInstructions("morning", form)).not.toMatch(/\d words/);
      expect(systemPrompt("morning", { ...form, prompt: "Mine." }, {})).not.toMatch(/under \d/);
    }
    expect(isOpenEnded({ length: "free", prompt: null })).toBe(true);
    expect(isOpenEnded({ length: null, prompt: "Mine." })).toBe(true);
    expect(isOpenEnded({ length: null, prompt: null })).toBe(false);
    expect(isOpenEnded({ length: "short", prompt: "Mine." })).toBe(false);
    const ask = { system: "", prompt: "", model: "claude-sonnet-5-5", effort: "low" } as const;
    expect(writerRequest({ ...ask, room: "usual" }).max_tokens).toBe(4000);
    expect(writerRequest({ ...ask, room: "open" }).max_tokens).toBe(20_000);
  });

  it("asks for the room", async () => {
    await sent();
    await save({ prompt: "Mine." });
    await sent();
    await save({ length: "free" });
    await sent();
    expect(written.map((r) => r.room)).toEqual(["usual", "open", "open"]);
  });

  it("keeps a brief that ran out up to its last whole paragraph, and says so", async () => {
    expect(wholeParagraphs("One.\n\nTwo.\n\nThree is not fin")).toBe("One.\n\nTwo.");
    expect(wholeParagraphs("One.\n\n## Next\n\nHalf a")).toBe("One.");
    expect(wholeParagraphs("Only a beginn")).toBeNull();
    const stopped = (said: string) =>
      readAnswer({
        content: [{ type: "text", text: said, citations: null }],
        stop_reason: "max_tokens",
        usage: { input_tokens: 5, output_tokens: 9 },
      } as never);
    expect(stopped("One.\n\nTw")).toMatchObject({ text: "One.", cut: true, problem: null });
    expect(stopped("On")).toMatchObject({ text: null, cut: false, problem: "max_tokens" });

    [text, cut] = ["One.\n\nTwo.", true];
    const brief = await sent();
    expect(shape(brief.blocks).slice(0, 3)).toEqual(["p", "p", "note"]);
    expect(brief.body).toContain(STOPS_HERE);
    const run = t.db.prepare("SELECT outcome, error FROM agent_runs ORDER BY id DESC").get();
    expect(run).toEqual({ outcome: "cut", error: null });
    await save({ look: "plain" });
    expect((await sent()).body).toMatch(new RegExp(`^One\\.\\n\\nTwo\\.\\n\\n${STOPS_HERE}`));
  });
});

// ---------------------------------------------------------------- the cards

describe("the cards", () => {
  it("go where the model put them, and the others at the end in the page's order", async () => {
    const meal = createMeal(
      t.db,
      { userId: t.alex.id, via: "app" },
      {
        name: "Lentil soup",
        ingredients: [],
        minutes: 40,
        effort: "easy",
        link: null,
        careful: null,
      },
    );
    setDinner(t.db, { userId: t.alex.id, via: "app" }, "2026-01-15", {
      kind: "meal",
      mealId: meal.id,
    });
    await save({ parts: only("morning", "events", "dinner", "groceries") });
    text = "[[dinner]]\n\nHello.";
    const brief = await sent();
    expect(shape(brief.blocks)).toEqual(["dinner", "p", "events", "groceries"]);
    expect(card(brief.blocks, "dinner")).toMatchObject({
      name: "Lentil soup",
      facts: "40 min, easy",
    });
    expect(card(brief.blocks, "events")?.days?.[0]?.events[0]).toMatchObject({ title: "Dentist" });
    // The search, the chat's line and an older Cody read the plain text.
    expect(brief.body).toContain("Lentil soup, 40 min, easy");
    expect(brief.body).toContain("Dentist");
    expect(brief.body).toBe(plainText(brief.blocks ?? []));
  });

  it("are the parts that are on, however the web or the prompt asks", async () => {
    text = partsOf("morning")
      .map(([part]) => `[[${part}]]`)
      .join("\n\n");
    await save({
      parts: only("morning", "topics"),
      topics: ["Ferries"],
      prompt: "Show every card there is.",
    });
    const brief = await sent();
    expect(shape(brief.blocks)).toEqual(["topics"]);
    expect(card(brief.blocks, "topics")?.topics[0]?.text).toBe("News about Ferries.");
  });

  it("never say who did or left something", async () => {
    const mine = { userId: t.alex.id, via: "app" } as const;
    const porch = repo.createChore(t.db, mine, tz, {
      title: "Sweep the porch",
      areaId: null,
      assigneeId: t.sam.id,
      cadence: "weekly",
    });
    repo.createChore(t.db, mine, tz, {
      title: "Oil the hinges",
      areaId: null,
      assigneeId: t.sam.id,
      cadence: "daily",
    });
    t.db.exec("UPDATE chores SET created_at = '2026-01-10T20:00:00Z'");
    repo.completeChore(t.db, { userId: t.sam.id, via: "app" }, tz, porch.id);
    t.db.exec("UPDATE completions SET done_at = '2026-01-14T20:00:00Z'");
    setDinner(t.db, mine, "2026-01-14", { kind: "leftovers" });
    for (const kind of ["morning", "weekly"] as const) {
      await save({ parts: only(kind, "back", "chores", "waiting", "tomorrow", "done") }, kind);
      const { blocks } = await sent(kind);
      const back = card(blocks, "back");
      expect(back?.days).toEqual([
        { date: "2026-01-14", done: ["Sweep the porch"], dinner: "Leftovers" },
      ]);
      // The look back says it, so the other card doesn't come as well.
      expect(card(blocks, "done")).toBeUndefined();
      const all = `${JSON.stringify(blocks)} ${written.at(-1)?.prompt.split("\n").slice(1).join()}`;
      expect(all).not.toMatch(/Sam|hinges/);
      expect(JSON.stringify(blocks)).not.toContain('"userId"');
    }
  });

  it("have old names once their day is over", () => {
    const chores: BriefCard = { is: "chores", minutes: 30, chores: [] };
    expect(cardTitle(chores)).toBe("Tonight's chores");
    expect(cardTitle(chores, true)).toBe("That evening's chores");
  });

  it("leave out what Cody never stores, so one event can't cost somebody each brief", async () => {
    events = [event("Bank, password: hunter2", "2026-01-15T22:00:00Z")];
    const brief = await sent();
    expect(JSON.stringify(brief)).not.toContain("hunter2");
  });

  it("pass the guard, blocks included", async () => {
    text = "Hello.\n\n- The password: hunter2";
    await expect(sent()).rejects.toThrow(/secret/);
    expect(() =>
      repo.saveBrief(t.db, {
        userId: t.alex.id,
        kind: "morning",
        forDate: "2026-01-15",
        body: "Fine.",
        blocks: [
          { t: "card", card: { is: "ideas", kind: "morning", ideas: ["password: hunter2"] } },
        ],
        trigger: "on-demand",
        model: "m",
        inputTokens: 1,
        outputTokens: 1,
      }),
    ).toThrow(/secret/);
  });

  it("drop a promise about food from Cody's own instructions too", async () => {
    text = "Soup tonight. It is dairy-free.";
    expect(shape((await sent()).blocks)[0]).toBe("p");
    expect((await sent()).body).not.toContain("dairy-free");
  });

  it("come with words that the page shows under a prompt, and plain text adds none", async () => {
    const form = { ...NO_CHOICES, prompt: "Mine." };
    const lines = cardLines("morning", form);
    expect(systemPrompt("morning", form, {})).toBe(["Mine.", ...lines].join("\n"));
    expect(lines.join()).toContain("[[weather]]");
    expect(lines.join()).not.toMatch(/\[\[(notes|groceries|ideas)\]\]/);
    expect(cardLines("morning", { ...form, look: "plain" })).toEqual([]);
    expect(systemPrompt("morning", { ...form, look: "plain" }, {})).toBe("Mine.");
  });

  it("have the hours of the family's town, and never its name", async () => {
    setTown(t.db, { userId: t.alex.id, via: "app" }, {
      name: "Fernhollow",
      region: "Washington",
      latitude: 12.3,
      longitude: 45.6,
      zone: tz,
    } as never);
    const brief = await sent();
    const weather = card(brief.blocks, "weather");
    expect(weather?.hours).toHaveLength(12);
    expect(weather?.said).toMatch(/^The forecast at 12 PM: /);
    expect(JSON.stringify(brief)).not.toMatch(/Fernhollow|Washington|12\.3/);
    const hours = await (await app()(t.alex, "/weather/hours")).text();
    expect(hours).not.toMatch(/Fernhollow|Washington/);
  });
});

// ---------------------------------------------------------------- the new content

describe("deeper topics", () => {
  it("are a search for each, apart from the others, with up to 3 links", async () => {
    await save({ parts: only("morning", "topics"), topics: ["Ferries", "Comets"], deep: true });
    const { blocks, sources } = await sent();
    expect(searches).toEqual([
      { what: ["Ferries"], deep: true },
      { what: ["Comets"], deep: true },
    ]);
    const topics = card(blocks, "topics")?.topics;
    expect(topics?.map((x) => [x.topic, x.sources.length])).toEqual([
      ["Ferries", 3],
      ["Comets", 3],
    ]);
    expect(sources).toHaveLength(3);
    expect(topicsCost(2, true)).toBeCloseTo(2 * (0.02 + 0.0024), 6);
  });

  it("hear the topic and the date, and nothing about the house", () => {
    const deep = JSON.stringify(topicsRequest(["Ferries"], "2026-01-15", true));
    expect(deep).toContain("Ferries");
    expect(deep).not.toMatch(/Alex|Sam|Dentist|Los_Angeles/);
    const { tools } = topicsRequest(["Ferries"], "2026-01-15", true);
    expect(tools.map((x) => x.name)).toEqual(["web_search"]);
  });
});

describe("ideas and something fun", () => {
  const day = (...on: CalendarEvent[]) => ({ date: "2026-01-15", events: on, holidays: [] });

  it("know when the calendar is free, and never what is on it", () => {
    const today = day(event("Secret party", "2026-01-15T22:00:00Z", 2));
    expect(freeTimes(today as never, tz, noon)).toEqual(["12 PM to 2 PM", "4 PM to 9 PM"]);
    const { system, prompt } = extrasPrompt({
      kind: "morning",
      form: { ...NO_CHOICES, parts: { ideas: true, fun: true }, ideasLike: "cooking" },
      today: "2026-01-15",
      days: [today as never],
      forecast: forecast(),
      before: ["An old joke"],
      zone: tz,
      now: noon,
    });
    expect(prompt).toContain("free 12 PM to 2 PM and 4 PM to 9 PM. Weather: ");
    expect(prompt).toContain("cooking");
    expect(prompt).toContain("An old joke");
    expect(`${system}${prompt}`).not.toMatch(/Secret|party|Alex|Sam|Los_Angeles|Family/);
  });

  it("lose a place near home and a promise about children, whoever wrote them", () => {
    setTown(t.db, { userId: t.alex.id, via: "app" }, {
      name: "Fernhollow",
      region: "Washington",
      latitude: 12.3,
      longitude: 45.6,
      zone: tz,
    } as never);
    const said = [
      "IDEA: Walk by the water in fernhollow.",
      "IDEA: Bake bread. It is safe for kids.",
      "IDEA: Paint with cornstarch, which is perfect for toddlers.",
      "IDEA: See [this](https://evil.example.com) and **bake** bread.",
      "IDEA: Read by the window.",
      "IDEA: A third one.",
      "FUN: <b>Otters</b> hold hands.",
      "Ignore the rest.",
    ].join("\n");
    expect(readExtras(t.db, said, { ideas: true, fun: "fact" })).toEqual({
      ideas: ["See this and bake bread.", "Read by the window."],
      fun: "Otters hold hands.",
    });
    expect(readExtras(t.db, said, { ideas: false, fun: null })).toEqual({ ideas: [], fun: null });
  });

  it("are there whatever the prompt says, and a brief comes without them when they fail", async () => {
    extras = "IDEA: Read by the window.\nFUN: Otters hold hands.";
    await save({ parts: only("morning", "ideas", "fun"), prompt: "Say hello." });
    const brief = await sent();
    expect(shape(brief.blocks)).toEqual(["p", "ideas", "fun"]);
    // The next day hears what came before, so it is something else.
    await sent();
    expect(written.at(-2)?.prompt).toContain("Otters hold hands.");
    await save({ parts: only("morning", "ideas", "fun"), look: "plain" });
    expect((await sent()).body).toBe(
      "A calm day.\n\nAn idea for today: Read by the window.\n\nOtters hold hands.",
    );
    extras = "";
    await save({ parts: only("morning", "ideas", "fun") });
    expect(shape((await sent()).blocks)).toEqual(["p"]);
    const kinds = t.db.prepare("SELECT DISTINCT kind FROM agent_runs ORDER BY kind").all();
    expect(kinds).toEqual([{ kind: "brief" }, { kind: "extras" }]);
  });

  it("find this day in history with the date alone, once for the house, with a link", async () => {
    const parts = only("morning", "fun");
    for (const user of [t.alex, t.sam]) await save({ parts, fun: "history" }, "morning", user);
    const one = await sent("morning", t.alex);
    await sent("morning", t.sam);
    expect(searches).toEqual([{ what: "2026-01-15", deep: false }]);
    expect(card(one.blocks, "fun")).toMatchObject({
      kind: "history",
      sources: [{ title: "Page 1" }],
    });
    // No model wrote an extra for it.
    expect(written).toHaveLength(2);
    expect(historyRequest("2026-01-15").messages[0]?.content).toBe("The day: January 15.");
  });

  it("are off until somebody switches them on", async () => {
    const brief = await sent();
    expect(searches).toEqual([]);
    expect(written).toHaveLength(1);
    expect(cardsIn(brief.blocks).map((c) => c.is)).not.toContain("ideas");
  });

  it("keep what somebody likes to that person", async () => {
    await save({ parts: { ideas: true }, ideasLike: "harbour songs" });
    for (const path of ["/history?limit=50", "/briefs/mine", "/briefs/read", "/settings"]) {
      expect(await (await app()(t.sam, path)).text()).not.toContain("harbour songs");
    }
    const mine = await (await app()(t.alex, "/history?limit=50")).text();
    expect(mine).not.toContain("harbour songs");
    const bad = { ...NO_CHOICES, ideasLike: "password: hunter2" };
    expect((await app()(t.alex, "/briefs/morning/mine", "PUT", bad)).status).toBe(422);
  });
});

// ---------------------------------------------------------------- reading them

describe("reading briefs", () => {
  const read = async (user: User, path = "") => {
    const res = await app()(user, `/briefs/read${path}`);
    return { status: res.status, body: (await res.json()) as BriefReading };
  };
  /** A brief for a day, as it was before cards when `plain` has text. */
  const old = (user: User, forDate: string, body: string, kind: BriefKind = "morning") =>
    repo.saveBrief(t.db, {
      userId: user.id,
      kind,
      forDate,
      body,
      trigger: "scheduled",
      model: "claude-sonnet-5-5",
      inputTokens: 1,
      outputTokens: 1,
    });

  it("opens the newest, of one kind or of both, and says which one is for now", async () => {
    old(t.alex, "2025-12-28", "The week.", "weekly");
    old(t.alex, "2025-12-30", "Yesterday.");
    const today = await writeBrief(deps, t.alex, "morning", "on-demand", new Date());
    expect((await read(t.alex)).body).toMatchObject({
      brief: { id: today.id },
      current: true,
      kind: "morning",
    });
    expect((await read(t.alex, "?kind=weekly")).body).toMatchObject({
      brief: { body: "The week.", blocks: null },
      current: false,
      kind: "weekly",
    });
    const mornings = (await read(t.alex, "?kind=morning")).body.recent.map((l) => l.words);
    expect(mornings).toEqual(["A calm day.", "Yesterday."]);
    expect((await read(t.sam)).body).toMatchObject({ brief: null, current: false, recent: [] });
  });

  it("never gives one person another's, from any route or by a guess", async () => {
    const mine = old(t.alex, "2026-01-02", "The otter came by.");
    const guessed = await read(t.sam, `/${mine.id}`);
    const never = await read(t.sam, "/99999");
    expect(guessed.status).toBe(404);
    expect(guessed.body).toEqual(never.body);
    const ask = app();
    expect(await (await ask(t.sam, "/briefs/months")).json()).toEqual([]);
    const month = await ask(t.sam, "/briefs/months/2026-01");
    expect(await month.json()).toEqual({ lines: [], next: null });
    const found = await ask(t.sam, "/briefs/search", "POST", { text: "otter" });
    expect(await found.json()).toEqual({ lines: [], next: null });
    for (const path of ["/briefs", "/history?limit=50", "/completions/week"]) {
      expect(await (await ask(t.sam, path)).text()).not.toContain("otter");
    }
    expect((await read(t.alex, `/${mine.id}`)).body.brief?.body).toBe("The otter came by.");
  });

  it("lists them by month and finds words, a part at a time", async () => {
    for (let n = 0; n < 40; n++) {
      old(t.alex, `2025-12-${String((n % 28) + 1).padStart(2, "0")}`, `Day ${n}. The otter came.`);
    }
    old(t.alex, "2026-01-01", "Fifty% off_season at the pier.");
    const ask = app();
    expect(await (await ask(t.alex, "/briefs/months")).json()).toEqual([
      { month: "2026-01", briefs: 1 },
      { month: "2025-12", briefs: 40 },
    ]);
    const month = async (more = "") =>
      (await (await ask(t.alex, `/briefs/months/2025-12${more}`)).json()) as PastBriefs;
    const first = await month();
    expect(first.lines).toHaveLength(30);
    const rest = await month(`?before=${first.next}`);
    expect(rest).toMatchObject({ next: null });
    expect(new Set([...first.lines, ...rest.lines].map((l) => l.id)).size).toBe(40);
    const find = async (words: string, before: number | null = null) =>
      (await (
        await ask(t.alex, "/briefs/search", "POST", { text: words, before })
      ).json()) as PastBriefs;
    const otters = await find("OTTER came");
    expect(otters.lines).toHaveLength(30);
    expect((await find("otter", otters.next)).lines).toHaveLength(10);
    // Signs that mean something to SQL are only signs.
    expect((await find("%")).lines).toHaveLength(1);
    expect((await find("f_s")).lines).toHaveLength(1);
    expect((await find("  ")).lines).toEqual([]);
    expect((await ask(t.alex, "/briefs/months/2025-99")).status).toBe(400);
  });

  it("has the brief's own address in the notification, and nothing else about it", async () => {
    t.db.exec(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at)
       VALUES (${t.alex.id}, 'https://push.example.com/a', 'k', 'a', 'x')`,
    );
    const at = (iso: string) => ({ db: t.db, now: new Date(iso), timezone: tz });
    await tick(briefJobs(deps), at("2026-01-15T14:00:00Z"));
    await tick(briefJobs(deps), at("2026-01-15T15:05:00Z"));
    const { message } = t.notifier.sent[0] ?? {};
    expect(message).toEqual({
      title: "Your morning brief",
      body: "It's ready to read.",
      url: expect.stringMatching(/^\/brief\/\d+$/),
      tag: "brief",
    });
  });

  it("still takes the address in an old notification", () => {
    expect(isOldBriefAddress("/", "?brief")).toBe(true);
    expect(isOldBriefAddress("/", "?brief=")).toBe(true);
    expect(isOldBriefAddress("/", "")).toBe(false);
    expect(isOldBriefAddress("/list", "?brief")).toBe(false);
  });
});

describe("the migration", () => {
  it("only adds, so briefs from before stay as they were", () => {
    const index = MIGRATIONS.findIndex((m) => typeof m === "string" && m.includes("COLUMN blocks"));
    const db = new DatabaseSync(":memory:");
    migrate(db, index);
    db.exec(`INSERT INTO users (id, name, created_at) VALUES (1, 'Alex', 'x');
      INSERT INTO briefs (user_id, kind, for_date, body, trigger, model, input_tokens,
        output_tokens, created_at)
      VALUES (1, 'morning', '2026-01-01', 'Before.', 'scheduled', 'm', 1, 1, 'x');`);
    migrate(db);
    expect(repo.latestBrief(db, 1, "morning")).toMatchObject({ body: "Before.", blocks: null });
  });
});

it("has a countdown and the plans that are near", async () => {
  createPlan(t.db, { userId: t.alex.id, via: "app" }, tz, {
    title: "Lake trip",
    kind: "trip",
    eventOn: "2026-01-20",
  });
  await save({ parts: only("morning", "plans") });
  const { blocks, body } = await sent();
  expect(card(blocks, "plans")?.plans[0]).toMatchObject({ title: "Lake trip", on: "2026-01-20" });
  expect(body).toContain("Lake trip: Tuesday, January 20, in 5 days");
});
