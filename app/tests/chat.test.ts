// Chat with Cody, with a fake Agent SDK. CI never calls the API.
// Invented people and chores. No real family data in this repository.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  answer,
  buildPrompt,
  chatOptions,
  MAX_BUDGET_USD,
  MAX_TURNS,
  type QueryFn,
} from "../server/agent/chat.ts";
import { codyTools } from "../server/agent/tools.ts";
import { createApp } from "../server/app.ts";
import type { Calendar } from "../server/calendar.ts";
import { listChat } from "../server/chat.ts";
import type { Config } from "../server/config.ts";
import { type Db, openDb } from "../server/db.ts";
import { createNote } from "../server/notes.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import type { CalendarEvent, ChatEvent, ChatState, User } from "../shared/types.ts";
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

beforeEach(() => {
  db = openDb(":memory:");
  alex = repo.createUser(db, system, { name: "Alex", tailscaleLogin: "alex@example.com" });
  sam = repo.createUser(db, system, { name: "Sam", tailscaleLogin: "sam@example.com" });
});

function tools(user = alex, cal = calendar) {
  const list = codyTools({ db, timezone: TZ, notifier: memoryNotifier(), calendar: cal, user });
  return async (name: string, args: Record<string, unknown> = {}) => {
    const found = list.find((t) => t.name === name);
    if (!found) throw new Error(`no tool ${name}`);
    // biome-ignore lint/suspicious/noExplicitAny: each tool checks its own input
    const result = await found.handler(args as any, undefined);
    const text = (result.content[0] as { text: string }).text;
    return {
      error: result.isError === true,
      text,
      value: result.isError ? null : JSON.parse(text),
    };
  };
}

describe("Cody's tools", () => {
  it("record changes in history as Cody, working for the person asking", async () => {
    const call = tools();
    const { value } = await call("add_chore", { title: "Water the plants", cadence: "weekly" });
    expect(value.title).toBe("Water the plants");
    const [latest] = repo.listHistory(db, 1);
    expect(latest).toMatchObject({ via: "cody", actorId: alex.id, entity: "chore" });
  });

  it("list what each chore pays the person asking", async () => {
    const created = repo.createChore(db, { userId: alex.id, via: "app" }, TZ, {
      title: "Sweep the porch",
      areaId: null,
      assigneeId: alex.id,
      cadence: "daily",
    });
    // Three days overdue: Alex, the owner, gets effort only. Sam gets the rescue too.
    const createdAt = new Date(Date.now() - 3 * 86_400_000).toISOString();
    db.prepare("UPDATE chores SET created_at = ? WHERE id = ?").run(createdAt, created.id);
    const forAlex = (await tools(alex)("list_chores")).value;
    const forSam = (await tools(sam)("list_chores")).value;
    expect(forAlex[0].points).toBe(2);
    expect(forSam[0].points).toBe(5);
  });

  it("refuse to store a card number, and say why", async () => {
    const call = tools();
    const result = await call("add_chore", {
      title: "Pay with 4111 1111 1111 1111",
      cadence: "once",
    });
    expect(result.error).toBe(true);
    expect(result.text).toMatch(/can't store that/);
    expect(repo.listChores(db, TZ, null)).toHaveLength(0);
  });

  it("assign a chore and mark it done", async () => {
    const call = tools();
    const chore = repo.createChore(db, system, TZ, {
      title: "Take out the bins",
      areaId: null,
      assigneeId: alex.id,
      cadence: "weekly",
    });
    const moved = await call("assign_chore", { chore_id: chore.id, assignee_id: sam.id });
    expect(moved.value.effectiveAssigneeId).toBe(sam.id);
    const done = await call("complete_chore", { chore_id: chore.id });
    expect(done.value.due).toBe(false);
  });

  it("report a missing chore as an error the model can read", async () => {
    const result = await tools()("complete_chore", { chore_id: 999 });
    expect(result.error).toBe(true);
  });

  it("leave sensitive notes out unless asked directly", async () => {
    createNote(db, system, {
      title: "Allergies",
      body: "Invented",
      aboutUserId: null,
      sensitive: true,
    });
    createNote(db, system, {
      title: "Bin day",
      body: "Tuesday",
      aboutUserId: null,
      sensitive: false,
    });
    const call = tools();
    const titles = async (args = {}) =>
      (await call("list_notes", args)).value.map((n: { title: string }) => n.title);
    expect(await titles()).toEqual(["Bin day"]);
    expect(await titles({ include_sensitive: true })).toContain("Allergies");
  });

  // Location, description and attendees must not reach Anthropic without a
  // separate decision (issue 77). This pins every field read_calendar sends.
  it("send the model only the calendar fields chosen for it", async () => {
    const event: CalendarEvent = {
      key: "home@example.com/abc",
      calendarIds: ["home@example.com"],
      calendar: "Home",
      color: "#4a90d9",
      title: "Dentist",
      allDay: false,
      start: "2026-12-07T09:00:00-08:00",
      end: "2026-12-07T10:00:00-08:00",
      time: "9:00 AM to 10:00 AM",
      free: false,
      private: true,
      busyOnly: false,
      holiday: false,
      overlapsWith: ["home@example.com/def"],
    };
    const withEvents: Calendar = {
      ...calendar,
      range: async () => ({
        status: "ok",
        calendars: [],
        days: [{ date: "2026-12-07", events: [event] }],
      }),
    };
    const { value } = await tools(alex, withEvents)("read_calendar");
    expect(value).toEqual([
      {
        date: "2026-12-07",
        events: [
          {
            title: "Dentist",
            time: "9:00 AM to 10:00 AM",
            calendar: "Home",
            overlaps: true,
            holiday: false,
          },
        ],
      },
    ]);
    expect(Object.keys(value[0])).toEqual(["date", "events"]);
    expect(Object.keys(value[0].events[0])).toEqual([
      "title",
      "time",
      "calendar",
      "holiday",
      "overlaps",
    ]);
  });
});

describe("the agent's options", () => {
  const options = () =>
    chatOptions(
      { db, config, notifier: memoryNotifier(), calendar },
      alex,
      "Chores",
      () => {},
      new AbortController(),
    );

  it("turn off every built-in tool and load no settings files", () => {
    const o = options();
    expect(o.tools).toEqual([]);
    expect(o.settingSources).toEqual([]);
    expect(o.persistSession).toBe(false);
    expect(o.allowedTools).toBeUndefined();
  });

  it("bound every run", () => {
    const o = options();
    expect(o.maxTurns).toBe(MAX_TURNS);
    expect(o.maxBudgetUsd).toBe(MAX_BUDGET_USD);
    expect(o.model).toBe("claude-sonnet-5-5");
  });

  it("refuse any tool that isn't Cody's", async () => {
    const o = options();
    const signal = new AbortController().signal;
    const check = (name: string) => o.canUseTool?.(name, {}, { signal, toolUseID: "t" } as never);
    expect(await check("Bash")).toMatchObject({ behavior: "deny" });
    expect(await check("WebFetch")).toMatchObject({ behavior: "deny" });
    expect(await check("mcp__cody__list_chores")).toMatchObject({ behavior: "allow" });
  });

  describe("environment", () => {
    const saved = process.env.RESTIC_PASSWORD;
    afterEach(() => {
      if (saved === undefined) delete process.env.RESTIC_PASSWORD;
      else process.env.RESTIC_PASSWORD = saved;
    });

    it("hands the subprocess the key and none of the server's other secrets", () => {
      process.env.RESTIC_PASSWORD = "invented-backup-password";
      const env = options().env ?? {};
      expect(env.ANTHROPIC_API_KEY).toBe("test-key");
      expect(env.RESTIC_PASSWORD).toBeUndefined();
      expect(Object.values(env)).not.toContain("invented-backup-password");
    });
  });

  it("tell Cody who is asking and where they are", () => {
    const prompt = String(options().systemPrompt);
    expect(prompt).toContain("talking with Alex");
    expect(prompt).toContain("Sam (id 2)");
    expect(prompt).toContain("Chores page");
  });
});

describe("buildPrompt", () => {
  it("is just the message when the conversation is new", () => {
    expect(buildPrompt([], alex, "Hello")).toBe("Hello");
  });

  it("puts earlier messages first", () => {
    const at = new Date().toISOString();
    const prompt = buildPrompt(
      [
        { id: 1, role: "user", text: "Who has the bins?", createdAt: at },
        { id: 2, role: "assistant", text: "Sam does.", createdAt: at },
      ],
      alex,
      "Give them to me",
    );
    expect(prompt).toMatch(
      /Alex: Who has the bins\?[\s\S]*Cody: Sam does\.[\s\S]*Give them to me$/,
    );
  });
});

/** A fake Agent SDK run: some streamed text, then a result. */
function fakeQuery(
  script: { text?: string[]; subtype?: string; cost?: number; fail?: boolean } = {},
  calls: string[] = [],
): QueryFn {
  return ((params: { prompt: string }) => {
    calls.push(params.prompt);
    const text = script.text ?? ["Sam has ", "the bins."];
    return (async function* () {
      if (script.fail) throw new Error("network down");
      yield { type: "stream_event", event: { type: "message_start" } };
      for (const t of text) {
        yield {
          type: "stream_event",
          event: { type: "content_block_delta", delta: { type: "text_delta", text: t } },
        };
      }
      yield { type: "assistant", message: { content: [{ type: "text", text: text.join("") }] } };
      yield {
        type: "result",
        subtype: script.subtype ?? "success",
        num_turns: 2,
        total_cost_usd: script.cost ?? 0.004,
        usage: {
          input_tokens: 900,
          output_tokens: 40,
          cache_read_input_tokens: 100,
          cache_creation_input_tokens: 0,
        },
      };
    })();
  }) as unknown as QueryFn;
}

async function collect(events: AsyncGenerator<ChatEvent>): Promise<ChatEvent[]> {
  const out: ChatEvent[] = [];
  for await (const e of events) out.push(e);
  return out;
}

const deps = (queryFn: QueryFn, overrides: Partial<Config> = {}) => ({
  db,
  config: { ...config, ...overrides },
  notifier: memoryNotifier(),
  calendar,
  queryFn,
});

describe("answer", () => {
  it("streams the reply, saves both messages and records the cost", async () => {
    const events = await collect(answer(deps(fakeQuery()), alex, "Who has the bins?", null));
    expect(
      events.filter((e) => e.type === "text").map((e) => (e as { text: string }).text),
    ).toEqual(["Sam has ", "the bins."]);
    expect(events.at(-1)).toMatchObject({ type: "done", message: { text: "Sam has the bins." } });
    expect(listChat(db, alex.id).map((m) => m.role)).toEqual(["user", "assistant"]);
    const run = db.prepare("SELECT * FROM agent_runs").get() as Record<string, unknown>;
    expect(run).toMatchObject({
      kind: "chat",
      turns: 2,
      input_tokens: 1000,
      output_tokens: 40,
      outcome: "success",
    });
  });

  it("neither sends nor saves a message holding a password", async () => {
    const calls: string[] = [];
    const events = await collect(
      answer(deps(fakeQuery({}, calls)), alex, "password: hunter22", null),
    );
    expect(events).toEqual([
      { type: "error", error: expect.stringMatching(/didn't send or save/) },
    ]);
    expect(calls).toEqual([]);
    expect(listChat(db, alex.id)).toEqual([]);
  });

  it("says chat isn't set up when there is no key", async () => {
    const events = await collect(
      answer(deps(fakeQuery(), { anthropicApiKey: null }), alex, "Hi", null),
    );
    expect(events[0]).toMatchObject({
      type: "error",
      error: expect.stringMatching(/isn't set up/),
    });
  });

  it("explains a run that hit the turn limit, and still records it", async () => {
    const events = await collect(
      answer(
        deps(fakeQuery({ text: ["Looking."], subtype: "error_max_turns" })),
        alex,
        "Do everything",
        null,
      ),
    );
    expect(events.at(-1)).toMatchObject({
      type: "done",
      message: { text: expect.stringMatching(/more steps/) },
    });
    const run = db.prepare("SELECT outcome FROM agent_runs").get() as { outcome: string };
    expect(run.outcome).toBe("error_max_turns");
  });

  it("survives the API being unreachable", async () => {
    const events = await collect(answer(deps(fakeQuery({ fail: true })), alex, "Hi", null));
    expect(events.at(-1)).toMatchObject({
      type: "done",
      message: { text: expect.stringMatching(/couldn't reach/) },
    });
  });

  it("rereads the earlier conversation with each new question", async () => {
    const calls: string[] = [];
    await collect(answer(deps(fakeQuery({}, calls)), alex, "Who has the bins?", null));
    await collect(answer(deps(fakeQuery({}, calls)), alex, "Give them to me", null));
    expect(calls[1]).toContain("Alex: Who has the bins?");
    expect(calls[1]).toContain("Cody: Sam has the bins.");
  });

  it("keeps each person's conversation to themselves", async () => {
    await collect(answer(deps(fakeQuery()), alex, "Who has the bins?", null));
    expect(listChat(db, sam.id)).toEqual([]);
  });
});

describe("the chat routes", () => {
  function app(queryFn: QueryFn, overrides: Partial<Config> = {}) {
    const a = createApp(db, { ...config, ...overrides }, memoryNotifier(), calendar, queryFn);
    return (path: string, method = "GET", body?: unknown) =>
      a.request(path, {
        method,
        headers: { "tailscale-user-login": "alex@example.com", "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
  }

  it("streams server-sent events", async () => {
    const res = await app(fakeQuery())("/api/chat", "POST", {
      text: "Who has the bins?",
      page: "Chores",
    });
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const body = await res.text();
    const events = body
      .split("\n\n")
      .filter((f) => f.startsWith("data:"))
      .map((f) => JSON.parse(f.slice(5)) as ChatEvent);
    expect(events.at(-1)?.type).toBe("done");
  });

  it("reports whether chat is set up", async () => {
    const off = (await (
      await app(fakeQuery(), { anthropicApiKey: null })("/api/chat")
    ).json()) as ChatState;
    expect(off.enabled).toBe(false);
    const on = (await (await app(fakeQuery())("/api/chat")).json()) as ChatState;
    expect(on.enabled).toBe(true);
  });

  it("starts a new conversation without deleting the old one", async () => {
    const call = app(fakeQuery());
    await (await call("/api/chat", "POST", { text: "Who has the bins?" })).text();
    await new Promise((r) => setTimeout(r, 5));
    expect((await call("/api/chat", "DELETE")).status).toBe(204);
    const state = (await (await call("/api/chat")).json()) as ChatState;
    expect(state.messages).toEqual([]);
    const kept = db.prepare("SELECT COUNT(*) AS n FROM chat_messages").get() as { n: number };
    expect(kept.n).toBe(2);
  });

  it("refuses an empty message", async () => {
    expect((await app(fakeQuery())("/api/chat", "POST", { text: "  " })).status).toBe(400);
  });
});
