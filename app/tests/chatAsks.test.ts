// When Cody asks before a change in the chat, and the Undo after one. Invented people, and a fake
// model that only calls tools.

import { beforeEach, describe, expect, it } from "vitest";
import { CHANGING } from "../server/agent/asking.ts";
import type { QueryFn } from "../server/agent/chat.ts";
import { codyTools } from "../server/agent/tools.ts";
import { createApp } from "../server/app.ts";
import { calendarFor } from "../server/calendar.ts";
import { googleFor } from "../server/google.ts";
import { ownNotes } from "../server/notes.ts";
import * as repo from "../server/repo.ts";
import type { ChatAsks } from "../shared/chatAsks.ts";
import type { ChatEvent, ChatState, User } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

type Call = [name: string, args?: Record<string, unknown>];
let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

/** What each tool answered, and the prompt of the run. */
const seen: { answers: string[]; prompt: string } = { answers: [], prompt: "" };
const model = (calls: Call[]): QueryFn =>
  ((params: { options: { systemPrompt: string; mcpServers: Record<string, unknown> } }) => {
    // The run that names a new chat comes after, and has no say here.
    const naming = params.options.systemPrompt.startsWith("You name chats");
    if (!naming) Object.assign(seen, { answers: [], prompt: params.options.systemPrompt });
    const { instance } = params.options.mcpServers.cody as {
      instance: {
        _registeredTools: Record<
          string,
          { handler: (a: unknown, b: unknown) => Promise<{ content: Array<{ text: string }> }> }
        >;
      };
    };
    return (async function* () {
      for (const [name, args] of naming ? [] : calls) {
        const answer = await instance._registeredTools[name]?.handler(args ?? {}, {});
        seen.answers.push(answer?.content[0]?.text ?? "no such tool");
      }
      yield { type: "assistant", message: { content: [{ type: "text", text: "All right." }] } };
      yield {
        type: "result",
        subtype: "success",
        num_turns: 1,
        total_cost_usd: 0.01,
        usage: {
          input_tokens: 1,
          output_tokens: 1,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      };
    })();
  }) as unknown as QueryFn;

const calendar = calendarFor(googleFor(null, "unused"), testConfig.timezone);
function appWith(calls: Call[]) {
  const config = { ...testConfig, anthropicApiKey: "invented" };
  const app = createApp(t.db, config, t.notifier, calendar, model(calls));
  return (user: User, path: string, body: unknown) =>
    app.request(`/api${path}`, {
      method: "POST",
      headers: {
        "tailscale-user-login": user.tailscaleLogin ?? "",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
}

/** Sends one message, and gives back what the chat showed. */
async function chat(calls: Call[], user = t.alex) {
  const res = await appWith(calls)(user, "/chat", { text: "please" });
  const events = (await res.text())
    .split("\n")
    .filter((l) => l.startsWith("data: "))
    .map((l) => JSON.parse(l.slice(6)) as ChatEvent);
  const of = <K extends ChatEvent["type"]>(type: K) =>
    events.filter((e): e is Extract<ChatEvent, { type: K }> => e.type === type);
  const conversationId = of("conversation")[0]?.conversation.id as number;
  return { did: of("did"), asks: of("ask"), conversationId };
}
const choose = (value: ChatAsks) =>
  t.request(t.alex, "/api/settings/chatAsks", "PUT", { scope: "mine", value });
const settle = (ids: string[], conversationId: number, yes = true, user = t.alex) =>
  appWith([])(user, "/chat/changes", { ids, conversationId, yes });
const lastWords = async (id: number) =>
  (await t.json<ChatState>(t.request(t.alex, `/api/chat/conversations/${id}`))).messages.at(-1)
    ?.text;
const titles = () => repo.listChores(t.db, testConfig.timezone, null).map((c) => c.title);
const task = (title: string): Call => ["add_chore", { title, cadence: "once" }];
const note = (body: string): Call => ["add_note", { whose: "mine", body }];

describe("as it starts", () => {
  it("makes a clear change at once, and the chat can undo it", async () => {
    const { did, asks } = await chat([task("Call the vet")]);
    expect(asks).toEqual([]);
    expect(did.map((d) => d.says)).toEqual(['Added "Call the vet" for nobody']);
    await t.request(t.alex, `/api/history/${did[0]?.undoId}/undo`, "POST");
    expect(titles()).toEqual([]);
  });

  it("asks before it removes something, and says so to the model", async () => {
    await chat([note("Shed plans")]);
    const [mine] = ownNotes(t.db, t.alex.id);
    const { did, asks, conversationId } = await chat([["delete_note", { note_id: mine?.id }]]);
    expect(did).toEqual([]);
    expect(asks.map((a) => a.says)).toEqual(['Remove the note "Shed plans"']);
    expect(seen.answers[0]).toContain("It hasn't happened");
    expect(ownNotes(t.db, t.alex.id)).toHaveLength(1);
    await settle([asks[0]?.id as string], conversationId);
    expect(ownNotes(t.db, t.alex.id)).toEqual([]);
    expect(await lastWords(conversationId)).toContain('Removed the note "Shed plans"');
  });

  it("asks before it shares a private note", async () => {
    await chat([note("Gift ideas")]);
    const id = ownNotes(t.db, t.alex.id)[0]?.id;
    const { asks } = await chat([["edit_note", { note_id: id, shared: true }]]);
    expect(asks).toHaveLength(1);
    expect(ownNotes(t.db, t.sam.id)).toEqual([]);
  });

  it("lets three changes through and asks for the rest", async () => {
    const { did, asks } = await chat(["A", "B", "C", "D", "E"].map(task));
    expect(did).toHaveLength(3);
    expect(asks.map((a) => a.says)).toEqual(['Add the task "D"', 'Add the task "E"']);
    expect(titles()).toEqual(["A", "B", "C"]);
  });

  it("can put a big change on one card from the start", async () => {
    const calls: Call[] = [["hold_changes"], ...["A", "B", "C", "D"].map(task)];
    const { did, asks, conversationId } = await chat(calls);
    expect(did).toEqual([]);
    expect(asks).toHaveLength(4);
    const res = await settle(
      asks.map((a) => a.id),
      conversationId,
    );
    const { did: done } = await t.json<{ did: Array<{ undoId: number }> }>(res);
    expect(done).toHaveLength(4);
    expect(titles()).toEqual(["A", "B", "C", "D"]);
  });

  it("never asks to look something up", async () => {
    const { asks, did } = await chat([["list_chores"], ["find_my_notes"], ["tonight"]]);
    expect([asks, did]).toEqual([[], []]);
  });
});

describe("the other two choices", () => {
  it("asks for everything", async () => {
    await choose("card");
    const { did, asks, conversationId } = await chat([task("Call the vet")]);
    expect(did).toEqual([]);
    expect(titles()).toEqual([]);
    await settle([asks[0]?.id as string], conversationId, false);
    expect(titles()).toEqual([]);
    expect(await lastWords(conversationId)).toContain("I left it as it was");
  });

  it("never asks, not even to remove something", async () => {
    await choose("never");
    await chat([note("Shed plans")]);
    const id = ownNotes(t.db, t.alex.id)[0]?.id;
    const many: Call[] = ["A", "B", "C", "D"].map(task);
    const { asks, did } = await chat([["delete_note", { note_id: id }], ...many]);
    expect(asks).toEqual([]);
    expect(did).toHaveLength(5);
  });

  it("tells the model what was chosen, for each person", async () => {
    await choose("card");
    await chat([]);
    expect(seen.prompt).toContain("Every change waits on a card");
    await chat([], t.sam);
    expect(seen.prompt).toContain("make it right away");
  });
});

describe("what waits", () => {
  it("is for the person who asked, and only once", async () => {
    await choose("card");
    const { asks, conversationId } = await chat([task("Call the vet")]);
    const ids = asks.map((a) => a.id);
    const sams = await chat([], t.sam);
    expect((await settle(ids, conversationId, true, t.sam)).status).toBe(404);
    await settle(ids, sams.conversationId, true, t.sam);
    expect(titles()).toEqual([]);
    await settle(ids, conversationId);
    await settle(ids, conversationId);
    expect(titles()).toEqual(["Call the vet"]);
    expect(await lastWords(conversationId)).toContain("waited too long");
  });

  it("says why when it can't be done any more", async () => {
    await chat([note("Shed plans")]);
    const id = ownNotes(t.db, t.alex.id)[0]?.id;
    const { asks, conversationId } = await chat([["delete_note", { note_id: id }]]);
    await t.request(t.alex, `/api/notes/${id}`, "DELETE");
    await settle([asks[0]?.id as string], conversationId);
    expect(await lastWords(conversationId)).toContain("This didn't work");
  });
});

describe("every tool that changes something", () => {
  it("is known to asking.ts, so a new one can't skip the question", () => {
    // With points on, so the tools for perks are there too.
    const me = { userId: t.alex.id, via: "app" as const };
    repo.setSetting(t.db, me, { userId: t.alex.id }, "showPoints", true);
    const list = codyTools({
      db: t.db,
      timezone: testConfig.timezone,
      notifier: t.notifier,
      calendar,
      user: t.alex,
    });
    // These read, or show a draft that a person saves.
    const harmless =
      /^(list|find|read)_|^(recent_history|tonight|notes_today|points_pace|break_down_chore|draft_plan|draft_feedback|reset_agenda)$/;
    const changing = list.map((x) => x.name).filter((name) => !harmless.test(name));
    expect(changing.sort()).toEqual([...CHANGING].sort());
  });
});
