// Sorting a note and asking them a question. Invented people, and a fake model.

import { beforeEach, describe, expect, it } from "vitest";
import type { QueryFn } from "../server/agent/chat.ts";
import { notesFor } from "../server/agent/noteRuns.ts";
import { codyTools } from "../server/agent/tools.ts";
import { createApp } from "../server/app.ts";
import { calendarFor } from "../server/calendar.ts";
import { googleFor } from "../server/google.ts";
import { openGroceries } from "../server/groceries.ts";
import { ownNotes } from "../server/notes.ts";
import * as repo from "../server/repo.ts";
import type { NoteAnswer, NoteFind } from "../shared/notes.ts";
import type { HistoryEntry, Note, User } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

const tz = testConfig.timezone;
const calendar = calendarFor(googleFor(null, "unused"), tz);
let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

const seen: { prompts: string[]; system: string } = { prompts: [], system: "" };
function fakeModel(answer: unknown): QueryFn {
  seen.prompts = [];
  return ((call: { prompt: string; options: { systemPrompt: string } }) => {
    seen.prompts.push(call.prompt);
    seen.system = call.options.systemPrompt;
    return (async function* () {
      const text = typeof answer === "string" ? answer : JSON.stringify(answer);
      yield { type: "assistant", message: { content: [{ type: "text", text }] } };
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
}

function call(answer: unknown, key: string | null = "invented") {
  const config = { ...testConfig, anthropicApiKey: key };
  const app = createApp(t.db, config, t.notifier, calendar, fakeModel(answer));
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
const add = (body: string, more: Record<string, unknown> = {}) =>
  t.json<Note>(t.request(t.alex, "/api/notes", "POST", { own: true, body, ...more }));
const choose = (value: string) =>
  t.request(t.alex, "/api/settings/noteSorting", "PUT", { scope: "mine", value });
const chores = () => repo.listChores(t.db, tz, null);
const mine = () => ownNotes(t.db, t.alex.id);
const toBuy = () => openGroceries(t.db).map((i) => i.name);

const found = (kind: string, text: string, more = {}) => ({
  kind,
  text,
  due_on: null,
  minutes: null,
  amount: null,
  label: null,
  private: false,
  ...more,
});
const RAMBLE = {
  label: "idea",
  title: "Camping and the fence",
  finds: [
    found("task", "Call about the fence", { due_on: "2099-01-05", minutes: 10 }),
    found("grocery", "Marshmallows", { amount: "2 bags" }),
    found("task", "Order the kayak", { private: true }),
    found("task", "Ask Sam about Friday"),
    found("note", "Try the north campsite", { label: "idea" }),
    { kind: "nonsense" },
  ],
};
const long = `So I was thinking about camping and the fence and all of it and ${"more ".repeat(20)}`;

interface SortResult {
  note: Note;
  worked: boolean;
  made: { count: number; undoId: number } | null;
}
const sort = async (answer: unknown, id: number, asked = false, user = t.alex) =>
  t.json<SortResult>(call(answer)(user, `/notes/${id}/sort`, { asked }));

describe("sorting, as it starts", () => {
  it("names it, labels it and suggests, and makes nothing", async () => {
    const note = await add(long);
    const { note: now, made } = await sort(RAMBLE, note.id);
    expect(now).toMatchObject({
      label: "idea",
      title: "Camping and the fence",
      body: long.trim(),
      updatedAt: note.updatedAt,
    });
    expect(now.finds.map((f) => [f.kind, f.text, f.private])).toEqual([
      ["task", "Call about the fence", false],
      ["grocery", "Marshmallows", false],
      ["task", "Order the kayak", true],
      // The model missed it. A name of somebody here is private anyway.
      ["task", "Ask Sam about Friday", true],
      ["note", "Try the north campsite", false],
    ]);
    expect(made).toBeNull();
    expect(chores()).toEqual([]);
  });

  it("leaves a name and a label that somebody gave it", async () => {
    const note = await add(long, { title: "Mine", label: "info" });
    expect((await sort(RAMBLE, note.id)).note).toMatchObject({ title: "Mine", label: "info" });
  });

  it("keeps the note when Cody can't", async () => {
    const note = await add("Fence");
    const { note: now, worked } = await sort("sorry", note.id);
    expect(worked).toBe(false);
    expect(now.body).toBe("Fence");
    const res = await call(RAMBLE, null)(t.alex, `/notes/${note.id}/sort`, { asked: true });
    expect(await t.json<SortResult>(res)).toMatchObject({ worked: false });
  });

  it("doesn't send a sensitive note unless somebody taps Sort", async () => {
    const note = await add("The clinic called", { sensitive: true });
    await sort(RAMBLE, note.id);
    expect(seen.prompts).toEqual([]);
    await sort(RAMBLE, note.id, true);
    expect(seen.prompts).toHaveLength(1);
  });

  it("is only for the person whose note it is", async () => {
    const note = await add("Fence");
    const post = call(RAMBLE);
    expect((await post(t.sam, `/notes/${note.id}/sort`, { asked: true })).status).toBe(404);
    await t.request(t.alex, `/api/notes/${note.id}`, "PATCH", { shared: true });
    expect((await post(t.sam, `/notes/${note.id}/sort`, { asked: true })).status).toBe(403);
    await post(t.alex, `/notes/${note.id}/sort`, { asked: true });
    const [theirs] = await t.json<Note[]>(t.request(t.sam, "/api/notes"));
    expect(theirs?.finds).toEqual([]);
  });
});

describe("taking what Cody found", () => {
  const take = (id: number, finds: NoteFind[], user = t.alex) =>
    t.request(user, `/api/notes/${id}/finds`, "POST", { take: finds });

  it("makes what was ticked, as it reads then, with one undo", async () => {
    const note = await add(long);
    const { finds } = (await sort(RAMBLE, note.id)).note;
    const [fence, food, , , idea] = finds as [NoteFind, NoteFind, NoteFind, NoteFind, NoteFind];
    await take(note.id, [idea, { ...fence, text: "Call the fence people" }, food]);
    expect(chores()[0]).toMatchObject({
      title: "Call the fence people",
      assigneeId: t.alex.id,
      dueOn: "2099-01-05",
      typedEstimateMinutes: 10,
    });
    expect(toBuy()).toEqual(["Marshmallows"]);
    expect(mine().map((n) => n.title)).toContain("Try the north campsite");
    expect(mine().find((n) => n.id === note.id)?.finds).toEqual([]);
    const [line] = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    // Everybody can read this line, so it isn't the one about the note.
    expect(line?.summary).toContain("Call the fence people");
    await t.request(t.alex, `/api/history/${line?.id}/undo`, "POST");
    expect(chores()).toEqual([]);
    expect(toBuy()).toEqual([]);
    expect(mine().map((n) => n.id)).toEqual([note.id]);
  });

  it("can take none, and nobody else can take any", async () => {
    const note = await add(long);
    const { finds } = (await sort(RAMBLE, note.id)).note;
    expect((await take(note.id, finds, t.sam)).status).toBe(404);
    await take(note.id, []);
    expect(mine()[0]?.finds).toEqual([]);
    expect(chores()).toEqual([]);
  });

  it("works from the chat too", async () => {
    const note = await add(long);
    await sort(RAMBLE, note.id);
    const tool = codyTools({
      db: t.db,
      timezone: tz,
      notifier: t.notifier,
      calendar,
      user: t.alex,
    }).find((x) => x.name === "take_suggestions");
    await tool?.handler({ note_id: note.id, take: [0] } as never, undefined);
    expect(chores().map((c) => c.title)).toEqual(["Call about the fence"]);
    expect(mine()[0]?.finds).toEqual([]);
  });
});

describe("the other two choices", () => {
  it("makes it all at once, but never what looks private", async () => {
    await choose("auto");
    const note = await add(long);
    const { note: now, made } = await sort(RAMBLE, note.id);
    expect(chores().map((c) => c.title)).toEqual(["Call about the fence"]);
    expect(made?.count).toBe(3);
    expect(now.finds.map((f) => f.text)).toEqual(["Order the kayak", "Ask Sam about Friday"]);
    await t.request(t.alex, `/api/history/${made?.undoId}/undo`, "POST");
    expect(chores()).toEqual([]);
    expect(mine()[0]).toMatchObject({ id: note.id, label: "idea" });
  });

  it("does nothing until somebody taps Sort, and then only suggests", async () => {
    await choose("tap");
    const note = await add(long);
    await sort(RAMBLE, note.id);
    expect(seen.prompts).toEqual([]);
    expect((await sort(RAMBLE, note.id, true)).note.finds).toHaveLength(5);
    expect(chores()).toEqual([]);
  });
});

describe("a question to the notes", () => {
  const ask = (answer: unknown, body: Record<string, unknown>, user = t.alex) =>
    call(answer)(user, "/notes/ask", body);

  it("is answered from the person's own notes and what Cody knows", async () => {
    const filter = await add("Furnace filter is 16x25x1");
    await add("Therapist on Thursdays", { sensitive: true });
    await t.request(t.sam, "/api/notes", "POST", { own: true, body: "A surprise for Alex" });
    await t.request(t.sam, "/api/notes", "POST", {
      title: "Bin day",
      body: "Tuesday",
      aboutUserId: null,
      sensitive: false,
    });
    const reply = { answer: "It is 16x25x1.", used: [filter.id, 999] };
    const res = await ask(reply, { question: "What size was the filter?" });
    expect(await t.json<NoteAnswer>(res)).toEqual({
      answer: "It is 16x25x1.",
      notes: [{ id: filter.id, title: "Furnace filter is 16x25x1" }],
      leftOut: 1,
    });
    expect(seen.prompts[0]).toContain("Bin day");
    expect(seen.prompts[0]).not.toMatch(/surprise|Therapist/);
    await ask(reply, { question: "When is the therapist?", includeSensitive: true });
    expect(seen.prompts[0]).toContain("Therapist");
  });

  it("says so when Cody can't, and never sends a secret", async () => {
    await add("Fence");
    expect((await ask("sorry", { question: "What about the fence?" })).status).toBe(503);
    expect((await ask({}, { question: "password: hunter2 where" })).status).toBe(422);
    expect(seen.prompts).toEqual([]);
  });

  it("puts the notes that fit first", () => {
    const note = (id: number, body: string) =>
      ({ id, title: body, body, photos: [] }) as unknown as Note;
    const notes = [note(1, "Buy soil"), note(2, "The filters are in the garage")];
    expect(notesFor("Where are the filters?", notes).map((n) => n.id)).toEqual([2, 1]);
  });
});
