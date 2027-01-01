// Photos in a note, and notes for a chore. Invented people, and a fake model.

import { beforeEach, describe, expect, it } from "vitest";
import type { QueryFn } from "../server/agent/chat.ts";
import { codyTools } from "../server/agent/tools.ts";
import { createApp } from "../server/app.ts";
import { saveAttachment } from "../server/attachments.ts";
import { calendarFor } from "../server/calendar.ts";
import { googleFor } from "../server/google.ts";
import { dropPhotos, type PhotoRead } from "../server/notePhotos.ts";
import * as repo from "../server/repo.ts";
import type { HistoryEntry, Note, User } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

const tz = testConfig.timezone;
const calendar = calendarFor(googleFor(null, "unused"), tz);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

const upload = (user: User, name = "a.png", bytes: Buffer = png) =>
  saveAttachment(t.db, user.id, name, bytes).id;
const add = (body: string, more: Record<string, unknown> = {}) =>
  t.json<Note>(t.request(t.alex, "/api/notes", "POST", { own: true, body, ...more }));
const notes = (user: User) => t.json<Note[]>(t.request(user, "/api/notes"));
const history = (user: User) => t.json<HistoryEntry[]>(t.request(user, "/api/history"));
const undoLast = async (user: User) =>
  t.request(user, `/api/history/${(await history(user))[0]?.id}/undo`, "POST");
const photo = (user: User, note: Note, n = 0) =>
  t.request(user, `/api/notes/${note.id}/photos/${note.photos[n]?.id}`);

let asked: unknown[] = [];
function reading(answer: unknown) {
  asked = [];
  const q = ((call: { prompt: AsyncIterable<unknown> }) =>
    (async function* () {
      for await (const m of call.prompt) asked.push(m);
      yield {
        type: "assistant",
        message: { content: [{ type: "text", text: JSON.stringify(answer) }] },
      };
      const usage = {
        input_tokens: 1,
        output_tokens: 1,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
      };
      yield { type: "result", subtype: "success", num_turns: 1, total_cost_usd: 0.01, usage };
    })()) as unknown as QueryFn;
  const app = createApp(
    t.db,
    { ...testConfig, anthropicApiKey: "invented" },
    t.notifier,
    calendar,
    q,
  );
  return (user: User, note: Note) =>
    app.request(`/api/notes/${note.id}/photos/${note.photos[0]?.id}/read`, {
      method: "POST",
      headers: { "tailscale-user-login": user.tailscaleLogin ?? "" },
    });
}

function tools(user: User) {
  const list = codyTools({ db: t.db, timezone: tz, notifier: t.notifier, calendar, user });
  return async (name: string, args: Record<string, unknown> = {}) => {
    const found = list.find((x) => x.name === name);
    if (!found) throw new Error(`no tool ${name}`);
    // biome-ignore lint/suspicious/noExplicitAny: each tool checks its own input
    return (await found.handler(args as any, undefined)) as any;
  };
}

describe("a photo in a note", () => {
  it("can be the whole note, and only its owner sees it", async () => {
    const note = await add("", { pictureIds: [upload(t.alex)] });
    expect(note).toMatchObject({ title: "A photo", body: "", photos: [{ words: null }] });
    const res = await photo(t.alex, note);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(Buffer.from(await res.arrayBuffer())).toEqual(png);
    expect((await photo(t.sam, note)).status).toBe(404);
    const seen = (await history(t.sam)).filter((h) => h.entity === "note");
    expect(seen).toEqual([]);
  });

  it("follows the note when it is shared, and when that stops", async () => {
    const note = await add("Paint colors", { pictureIds: [upload(t.alex)], shared: true });
    expect((await photo(t.sam, note)).status).toBe(200);
    const sams = t.request(t.sam, `/api/notes/${note.id}/photos/${note.photos[0]?.id}`, "DELETE");
    expect((await sams).status).toBe(403);
    await t.request(t.alex, `/api/notes/${note.id}`, "PATCH", { shared: false });
    expect((await photo(t.sam, note)).status).toBe(404);
  });

  it("takes only the person's own pictures, and six at most", async () => {
    const text = upload(t.alex, "a.txt", Buffer.from("words"));
    const post = (pictureIds: number[]) =>
      t.request(t.alex, "/api/notes", "POST", { own: true, body: "x", pictureIds });
    expect((await post([upload(t.sam)])).status).toBe(404);
    expect((await post([text])).status).toBe(403);
    expect((await post(Array.from({ length: 7 }, () => upload(t.alex)))).status).toBe(400);
    // Nothing is left of the ones that failed.
    expect(await notes(t.alex)).toEqual([]);
    const note = await add("x", { pictureIds: Array.from({ length: 6 }, () => upload(t.alex)) });
    const more = t.request(t.alex, `/api/notes/${note.id}/photos`, "POST", {
      pictureIds: [upload(t.alex)],
    });
    expect((await more).status).toBe(403);
    expect((await post([])).status).toBe(201);
    const empty = t.request(t.alex, "/api/notes", "POST", { own: true, body: " " });
    expect((await empty).status).toBe(400);
  });

  it("comes back with Undo, until the daily job deletes it", async () => {
    const note = await add("Shelf", { pictureIds: [upload(t.alex)] });
    const gone = `/api/notes/${note.id}/photos/${note.photos[0]?.id}`;
    await t.request(t.alex, gone, "DELETE");
    expect((await notes(t.alex))[0]?.photos).toEqual([]);
    expect((await history(t.alex))[0]?.summary).toBe('Removed a photo from the note "Shelf"');
    expect((await undoLast(t.alex)).status).toBe(200);
    expect((await notes(t.alex))[0]?.photos).toHaveLength(1);
    const later = new Date(Date.now() + 31 * 86_400_000);
    expect(dropPhotos(t.db, later)).toBe(0);
    await t.request(t.alex, gone, "DELETE");
    expect(dropPhotos(t.db)).toBe(0);
    expect(dropPhotos(t.db, later)).toBe(1);
  });

  it("goes with a removed note, a month later", async () => {
    const note = await add("Shelf", { pictureIds: [upload(t.alex)] });
    await t.request(t.alex, `/api/notes/${note.id}`, "DELETE");
    expect((await photo(t.alex, note)).status).toBe(404);
    expect(dropPhotos(t.db)).toBe(0);
    expect(dropPhotos(t.db, new Date(Date.now() + 31 * 86_400_000))).toBe(1);
  });
});

describe("Read it", () => {
  const answer = {
    words: "Swim class\nMonday at 4",
    label: "info",
    title: "Swim class times",
    finds: [{ kind: "task", text: "Sign up for swim class", private: false }],
  };

  it("keeps the words with the photo, and suggests what is to do", async () => {
    const note = await add("", { pictureIds: [upload(t.alex)] });
    const read = await t.json<PhotoRead>(reading(answer)(t.alex, note));
    expect(read.problem).toBeNull();
    expect(read.note).toMatchObject({
      title: "Swim class times",
      label: "info",
      photos: [{ words: answer.words }],
      finds: [{ kind: "task", text: "Sign up for swim class" }],
    });
    expect(JSON.stringify(asked)).toContain(png.toString("base64"));
    // Nothing is made until somebody taps.
    expect(repo.listChores(t.db, tz, null)).toEqual([]);
  });

  it("is for the owner, also when the note is shared", async () => {
    const note = await add("Times", { pictureIds: [upload(t.alex)], shared: true });
    expect((await reading(answer)(t.sam, note)).status).toBe(403);
    expect(asked).toEqual([]);
  });

  it("keeps no words that Cody never stores", async () => {
    const note = await add("", { pictureIds: [upload(t.alex)] });
    const card = { ...answer, words: "Card 4111 1111 1111 1111" };
    const read = await t.json<PhotoRead>(reading(card)(t.alex, note));
    expect(read.problem).toContain("doesn't keep");
    expect(read.note.photos[0]?.words).toBeNull();
    expect(read.note.finds).toEqual([]);
  });
});

describe("a note for a chore", () => {
  const chore = () =>
    repo.createChore(t.db, { userId: t.alex.id, via: "app" }, tz, {
      title: "Change the filter",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "once",
    });

  it("names the chore, and Undo takes that back", async () => {
    const { id } = chore();
    const note = await add("It is the 16 inch one");
    await t.request(t.alex, `/api/notes/${note.id}`, "PATCH", { choreId: id });
    expect((await notes(t.alex))[0]?.chore).toEqual({ id, title: "Change the filter" });
    await undoLast(t.alex);
    expect((await notes(t.alex))[0]?.chore).toBeNull();
    expect(
      (await t.request(t.alex, "/api/notes", "POST", { own: true, body: "x", choreId: 999 }))
        .status,
    ).toBe(404);
  });

  it("keeps the link when the chore is removed and comes back", async () => {
    const { id } = chore();
    await add("It is the 16 inch one", { choreId: id });
    await t.request(t.alex, `/api/chores/${id}`, "DELETE");
    expect((await notes(t.alex))[0]?.chore).toBeNull();
    await undoLast(t.alex);
    expect((await notes(t.alex))[0]?.chore?.id).toBe(id);
  });
});

describe("the chat", () => {
  /** A message of Alex's with a picture, as the chat saves it. */
  function sendPicture() {
    const picture = upload(t.alex);
    const at = new Date().toISOString();
    const chat = t.db
      .prepare(
        "INSERT INTO chat_conversations (user_id, title, created_at, updated_at) VALUES (?, 'x', ?, ?)",
      )
      .run(t.alex.id, at, at).lastInsertRowid;
    const message = t.db
      .prepare(
        "INSERT INTO chat_messages (user_id, conversation_id, role, text, created_at) VALUES (?, ?, 'user', 'x', ?)",
      )
      .run(t.alex.id, chat, at).lastInsertRowid;
    t.db.prepare("UPDATE chat_attachments SET message_id = ? WHERE id = ?").run(message, picture);
  }

  it("puts a sent picture into a note, looks at it and takes it out", async () => {
    sendPicture();
    const use = tools(t.alex);
    await use("add_note", { whose: "mine", body: "", with_pictures: true });
    const [note] = await notes(t.alex);
    expect(note?.photos).toHaveLength(1);
    const seen = await use("read_note_photo", { note_id: note?.id, photo_id: note?.photos[0]?.id });
    expect(seen.content[0]).toEqual({
      type: "image",
      data: png.toString("base64"),
      mimeType: "image/png",
    });
    const sams = await tools(t.sam)("read_note_photo", {
      note_id: note?.id,
      photo_id: note?.photos[0]?.id,
    });
    expect(sams.isError).toBe(true);
    await use("edit_note", { note_id: note?.id, add_pictures: true });
    expect((await notes(t.alex))[0]?.photos).toHaveLength(2);
    await use("edit_note", { note_id: note?.id, remove_photo_ids: [note?.photos[0]?.id] });
    expect((await notes(t.alex))[0]?.photos).toHaveLength(1);
  });

  it("says so when there is no picture", async () => {
    const said = await tools(t.alex)("add_note", { whose: "mine", body: "x", with_pictures: true });
    expect(said.isError).toBe(true);
    expect(await notes(t.alex)).toEqual([]);
  });

  it("finds the notes for a chore", async () => {
    const { id } = repo.createChore(t.db, { userId: t.alex.id, via: "app" }, tz, {
      title: "Change the filter",
      areaId: null,
      assigneeId: null,
      cadence: "once",
    });
    await tools(t.alex)("add_note", { whose: "mine", body: "The 16 inch one", chore_id: id });
    await add("Something else");
    const found = await tools(t.alex)("find_my_notes", { chore_id: id });
    const list = JSON.parse(found.content[0].text);
    expect(list).toHaveLength(1);
    expect(list[0].chore.title).toBe("Change the filter");
  });
});
