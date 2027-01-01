// A person's own notes. Nobody else may see one, or a trace of it, until its owner shares it.
// Invented people only.

import { beforeEach, describe, expect, it } from "vitest";
import { codyTools } from "../server/agent/tools.ts";
import { calendarFor } from "../server/calendar.ts";
import { googleFor } from "../server/google.ts";
import { listNotes, notesForAgent, seesNote } from "../server/notes.ts";
import * as repo from "../server/repo.ts";
import { restOf, titleFrom } from "../shared/notes.ts";
import type { HistoryEntry, Note, User } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

const add = (user: User, body: string, more: Record<string, unknown> = {}) =>
  t.json<Note>(t.request(user, "/api/notes", "POST", { own: true, body, ...more }));
const patch = (user: User, id: number, change: Record<string, unknown>) =>
  t.request(user, `/api/notes/${id}`, "PATCH", change);
const notes = (user: User) => t.json<Note[]>(t.request(user, "/api/notes"));
const history = (user: User) => t.json<HistoryEntry[]>(t.request(user, "/api/history"));
const undo = (user: User, id: number) => t.request(user, `/api/history/${id}/undo`, "POST");

function tools(user: User) {
  const list = codyTools({
    db: t.db,
    timezone: testConfig.timezone,
    notifier: t.notifier,
    calendar: calendarFor(googleFor(null, "unused"), testConfig.timezone),
    user,
  });
  return async (name: string, args: Record<string, unknown> = {}) => {
    const found = list.find((x) => x.name === name);
    if (!found) throw new Error(`no tool ${name}`);
    // biome-ignore lint/suspicious/noExplicitAny: each tool checks its own input
    const result: any = await found.handler(args as any, undefined);
    const text = result.content[0].text as string;
    return { error: result.isError === true, text };
  };
}

describe("a private note", () => {
  it("is private when it is made, and named after its first line", async () => {
    const note = await add(t.alex, "- Build a shed\n- Ask about wood");
    expect(note).toMatchObject({
      title: "Build a shed",
      ownerId: t.alex.id,
      shared: false,
      label: null,
      made: null,
    });
    expect((await notes(t.alex)).map((n) => n.id)).toEqual([note.id]);
  });

  it("isn't there for anybody else, on any route", async () => {
    const { id } = await add(t.alex, "A surprise party");
    await patch(t.alex, id, { title: "The party" });
    expect(await notes(t.sam)).toEqual([]);
    expect((await patch(t.sam, id, { body: "x" })).status).toBe(404);
    expect((await t.request(t.sam, `/api/notes/${id}`, "DELETE")).status).toBe(404);
    for (const path of [
      "/api/history",
      "/api/history?entity=note",
      `/api/history?entity=note&entityId=${id}`,
      "/api/history?q=party",
      "/api/check",
      "/api/summary",
      "/api/briefs",
    ]) {
      const res = await t.request(t.sam, path);
      expect(await res.text(), path).not.toMatch(/party/i);
    }
    const [line] = await history(t.alex);
    expect(line?.summary).toContain("The party");
    expect((await undo(t.sam, line?.id as number)).status).toBe(404);
    expect((await notes(t.alex))[0]?.title).toBe("The party");
  });

  it("isn't in anything Cody reads for everybody or for somebody else", async () => {
    const { id } = await add(t.alex, "A surprise party");
    expect(listNotes(t.db)).toEqual([]);
    expect(notesForAgent(t.db, { includeSensitive: true })).toEqual([]);
    expect(repo.listHistory(t.db, 50).map((h) => h.entity)).not.toContain("note");
    expect(seesNote(t.db, id, null)).toBe(false);
    const call = tools(t.sam);
    for (const [name, args] of [
      ["list_notes", { include_sensitive: true }],
      ["find_my_notes", { include_sensitive: true }],
      ["find_my_notes", { note_id: id, include_sensitive: true }],
      ["recent_history", {}],
      ["edit_note", { note_id: id, body: "x" }],
      ["delete_note", { note_id: id }],
    ] as const) {
      expect((await call(name, args)).text, name).not.toMatch(/party/i);
    }
    expect((await notes(t.alex))[0]?.body).toBe("A surprise party");
  });
});

describe("a shared note", () => {
  it("can be read and changed by the others, and only its owner unshares or removes it", async () => {
    const { id } = await add(t.alex, "Paint colors");
    await patch(t.alex, id, { shared: true });
    expect((await notes(t.sam)).map((n) => n.id)).toEqual([id]);
    expect((await patch(t.sam, id, { body: "Paint colors\nBlue" })).status).toBe(200);
    expect((await patch(t.sam, id, { shared: false })).status).toBe(403);
    expect((await t.request(t.sam, `/api/notes/${id}`, "DELETE")).status).toBe(403);
    await patch(t.alex, id, { shared: false });
    expect(await notes(t.sam)).toEqual([]);
  });

  it("doesn't say what it was called while it was private", async () => {
    const { id } = await add(t.alex, "Gift for Sam: a kayak");
    await patch(t.alex, id, { title: "Lake ideas", body: "Rent a boat" });
    await patch(t.alex, id, { shared: true });
    const seen = (await history(t.sam)).map((h) => h.summary);
    expect(seen[0]).toBe('Shared the note "Lake ideas"');
    expect(seen.join(" ")).not.toMatch(/kayak|Gift/);
  });

  it("can't be unshared by somebody else's undo", async () => {
    const { id } = await add(t.alex, "Paint colors");
    await patch(t.alex, id, { shared: true });
    const [line] = await history(t.sam);
    expect((await undo(t.sam, line?.id as number)).status).toBe(403);
    expect((await notes(t.sam)).map((n) => n.id)).toEqual([id]);
  });
});

describe("an edit", () => {
  it("that saves itself many times is one line with one undo", async () => {
    const { id } = await add(t.alex, "One");
    for (const body of ["One two", "One two three", "One two three four"]) {
      await patch(t.alex, id, { body });
    }
    const lines = await history(t.alex);
    expect(lines.filter((l) => l.entity === "note")).toHaveLength(2);
    expect(lines[0]?.summary).toBe('Edited the note "One two three four"');
    await undo(t.alex, lines[0]?.id as number);
    expect((await notes(t.alex))[0]).toMatchObject({ body: "One", title: "One" });
  });

  it("keeps a name somebody typed, and follows the first line otherwise", async () => {
    const { id } = await add(t.alex, "First");
    await patch(t.alex, id, { body: "Second" });
    expect((await notes(t.alex))[0]?.title).toBe("Second");
    await patch(t.alex, id, { title: "My name" });
    await patch(t.alex, id, { body: "Third" });
    expect((await notes(t.alex))[0]?.title).toBe("My name");
  });

  it("of a label or a pin leaves it where it was, and undo takes it back", async () => {
    const { id, updatedAt } = await add(t.alex, "Shed");
    await patch(t.alex, id, { label: "idea", pinned: true });
    expect((await notes(t.alex))[0]).toMatchObject({ label: "idea", pinned: true, updatedAt });
    await undo(t.alex, (await history(t.alex))[0]?.id as number);
    expect((await notes(t.alex))[0]).toMatchObject({ label: null, pinned: false });
  });

  it("refuses a secret, an empty note and a label that isn't one", async () => {
    const post = (body: unknown) => t.request(t.alex, "/api/notes", "POST", body);
    expect((await post({ own: true, body: "password: hunter2" })).status).toBe(422);
    expect((await post({ own: true, body: "   " })).status).toBe(400);
    expect((await post({ own: true, body: "x", label: "nope" })).status).toBe(400);
    expect(await notes(t.alex)).toEqual([]);
  });

  it("comes back whole after it was removed", async () => {
    const { id } = await add(t.alex, "Shed", { label: "idea" });
    await t.request(t.alex, `/api/notes/${id}`, "DELETE");
    expect(await notes(t.alex)).toEqual([]);
    await undo(t.alex, (await history(t.alex))[0]?.id as number);
    expect((await notes(t.alex))[0]).toMatchObject({ id, label: "idea", shared: false });
  });
});

describe("in the chat", () => {
  it("does everything the page does", async () => {
    const call = tools(t.alex);
    const made = JSON.parse(
      (await call("add_note", { whose: "mine", body: "Filter is 16x25", label: "where" })).text,
    );
    expect(made).toMatchObject({ private: true, label: "where", title: "Filter is 16x25" });
    await call("edit_note", { note_id: made.id, add: "Buy two", pinned: true, shared: true });
    const [found] = JSON.parse((await call("find_my_notes", { words: "FILTER two" })).text);
    expect(found).toMatchObject({
      body: "Filter is 16x25\nBuy two",
      pinned: true,
      private: false,
      cut: false,
    });
    expect(JSON.parse((await call("find_my_notes", { label: "idea" })).text)).toEqual([]);
    expect((await call("delete_note", { note_id: made.id })).text).toContain("Filter is 16x25");
    expect(await notes(t.alex)).toEqual([]);
  });

  it("leaves a sensitive one out until somebody asks about it", async () => {
    await add(t.alex, "Therapist on Thursdays", { sensitive: true });
    const call = tools(t.alex);
    expect(JSON.parse((await call("find_my_notes")).text)).toEqual([]);
    const asked = await call("find_my_notes", { words: "therapist", include_sensitive: true });
    expect(JSON.parse(asked.text)).toHaveLength(1);
  });

  it("keeps what Cody knows apart, with no label on it", async () => {
    const call = tools(t.alex);
    const { text } = await call("add_note", { whose: "cody", body: "Bin day is Tuesday" });
    expect(JSON.parse(text)).toMatchObject({ ownerId: null, title: "Bin day is Tuesday" });
    expect(JSON.parse((await call("find_my_notes")).text)).toEqual([]);
    const { id } = JSON.parse(text);
    expect((await call("edit_note", { note_id: id, pinned: true })).error).toBe(true);
    expect((await notes(t.sam)).map((n) => n.title)).toEqual(["Bin day is Tuesday"]);
  });
});

describe("the name of a note", () => {
  it("is its first line, without marks and not too long", () => {
    expect(titleFrom("\n\n# Shed plans\nmore")).toBe("Shed plans");
    expect(titleFrom("1. First thing")).toBe("First thing");
    const long = titleFrom("word ".repeat(40));
    expect(long.length).toBeLessThanOrEqual(80);
    expect(long).toMatch(/word\.\.\.$/);
  });

  it("isn't said twice in the list", () => {
    expect(restOf({ title: "Shed", body: "Shed\nwith a window" })).toBe("with a window");
    expect(restOf({ title: "Mine", body: "Shed\nwith a window" })).toBe("Shed\nwith a window");
    expect(restOf({ title: "Shed", body: "Shed" })).toBe("");
  });
});
