import { beforeEach, describe, expect, it } from "vitest";
import { notesForAgent } from "../server/notes.ts";
import * as repo from "../server/repo.ts";
import type { Note } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

const add = (body: Partial<Note> & { title: string }) =>
  t.json<Note>(
    t.request(t.alex, "/api/notes", "POST", {
      body: "",
      aboutUserId: null,
      sensitive: false,
      ...body,
    }),
  );

describe("notes", () => {
  it("creates, edits and removes a note, recording each step", async () => {
    const note = await add({
      title: "Morning routine",
      body: "- Brief before 7",
      aboutUserId: t.sam.id,
    });
    expect(note).toMatchObject({ aboutUserId: t.sam.id, sensitive: false, updatedBy: t.alex.id });

    const edited = await t.json<Note>(
      t.request(t.sam, `/api/notes/${note.id}`, "PATCH", { body: "- Brief before 6:30" }),
    );
    expect(edited).toMatchObject({ body: "- Brief before 6:30", updatedBy: t.sam.id });

    await t.request(t.alex, `/api/notes/${note.id}`, "DELETE");
    expect(await t.json<Note[]>(t.request(t.alex, "/api/notes"))).toEqual([]);
    expect(repo.listHistory(t.db, 3).map((h) => h.summary)).toEqual([
      'Removed the note "Morning routine"',
      'Edited the note "Morning routine"',
      'Added the note "Morning routine"',
    ]);
  });

  it("refuses a secret in the body and stores nothing", async () => {
    const res = await t.request(t.alex, "/api/notes", "POST", {
      title: "Wifi",
      body: "password: hunter2",
      aboutUserId: null,
      sensitive: false,
    });
    expect(res.status).toBe(422);
    expect(await t.json<Note[]>(t.request(t.alex, "/api/notes"))).toEqual([]);
  });
});

describe("sensitive notes", () => {
  it("are left out of the agent's context unless asked for", async () => {
    await add({ title: "Groceries", body: "Oat milk" });
    await add({ title: "Allergist", body: "Follow-up in March", sensitive: true });
    expect(notesForAgent(t.db).map((n) => n.title)).toEqual(["Groceries"]);
    expect(notesForAgent(t.db, { includeSensitive: true }).map((n) => n.title)).toEqual([
      "Allergist",
      "Groceries",
    ]);
  });

  it("keep their title out of the history page", async () => {
    const note = await add({ title: "Allergist", body: "Follow-up", sensitive: true });
    await t.request(t.alex, `/api/notes/${note.id}`, "PATCH", { body: "Follow-up moved" });
    const summaries = repo.listHistory(t.db, 2).map((h) => h.summary);
    expect(summaries).toEqual(["Edited a sensitive note", "Added a sensitive note"]);
    expect(summaries.join(" ")).not.toContain("Allergist");
  });

  it("scrub the title from older history once marked sensitive", async () => {
    const note = await add({ title: "Therapist", body: "Thursdays" });
    await t.request(t.alex, `/api/notes/${note.id}`, "PATCH", { sensitive: true });
    const summaries = repo
      .listHistory(t.db, 10)
      .filter((h) => h.entity === "note")
      .map((h) => h.summary);
    expect(summaries).toEqual(["Marked a note as sensitive", "Added a sensitive note"]);
  });
});
