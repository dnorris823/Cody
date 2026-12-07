import { beforeEach, describe, expect, it } from "vitest";
import { notesForAgent } from "../server/notes.ts";
import * as repo from "../server/repo.ts";
import { QUESTIONS, questionnaireNote } from "../shared/questionnaire.ts";
import type { Note } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

const status = (user = t.alex) => t.json<{ done: boolean }>(t.request(user, "/api/questionnaire"));

describe("questionnaire", () => {
  it("shows to each new person until they answer", async () => {
    expect(await status(t.alex)).toEqual({ done: false });
    expect(await status(t.sam)).toEqual({ done: false });

    const res = await t.request(t.alex, "/api/questionnaire", "POST", {
      answers: { callMe: "Al", energy: "Morning", dreads: "  " },
    });
    expect(res.status).toBe(201);
    const note = (await res.json()) as Note;
    expect(note).toMatchObject({
      title: "Getting to know Alex",
      aboutUserId: t.alex.id,
      sensitive: false,
      body: "**What should Cody call you?**\nAl\n\n**When do you have the most energy?**\nMorning",
    });

    expect(await status(t.alex)).toEqual({ done: true });
    expect(await status(t.sam)).toEqual({ done: false });
    expect(repo.listHistory(t.db, 1)[0]?.summary).toBe('Added the note "Getting to know Alex"');
    // Cody reads it like any other note.
    expect(notesForAgent(t.db).map((n) => n.id)).toEqual([note.id]);
  });

  it("asks only once", async () => {
    await t.request(t.alex, "/api/questionnaire", "POST", { answers: { callMe: "Al" } });
    const again = await t.request(t.alex, "/api/questionnaire", "POST", {
      answers: { callMe: "Alexander" },
    });
    expect(again.status).toBe(409);
    expect(await t.json<Note[]>(t.request(t.alex, "/api/notes"))).toHaveLength(1);
  });

  it("needs at least one answer and stays open without one", async () => {
    const res = await t.request(t.alex, "/api/questionnaire", "POST", {
      answers: { callMe: "", energy: "Whenever I feel like it" },
    });
    expect(res.status).toBe(409);
    expect(await status()).toEqual({ done: false });
  });

  it("can be skipped, which saves nothing about the person", async () => {
    const res = await t.request(t.sam, "/api/questionnaire/skip", "POST");
    expect(res.status).toBe(204);
    expect(await status(t.sam)).toEqual({ done: true });
    expect(await t.json<Note[]>(t.request(t.sam, "/api/notes"))).toEqual([]);
    expect(repo.listHistory(t.db, 1)[0]?.summary).toBe("Sam skipped Cody's questions");
  });

  it("refuses a secret, saves nothing and keeps asking", async () => {
    const res = await t.request(t.alex, "/api/questionnaire", "POST", {
      answers: { anythingElse: "password: hunter2" },
    });
    expect(res.status).toBe(422);
    expect(await status()).toEqual({ done: false });
    expect(await t.json<Note[]>(t.request(t.alex, "/api/notes"))).toEqual([]);
  });
});

describe("questionnaireNote", () => {
  it("keeps question order and drops unknown questions", () => {
    const [first, last] = [QUESTIONS[0], QUESTIONS.at(-1)];
    if (!first || !last) throw new Error("No questions");
    const { body } = questionnaireNote("Sam", {
      [last.id]: "second",
      [first.id]: "first",
      madeUp: "dropped",
    });
    expect(body).toBe(`**${first.ask}**\nfirst\n\n**${last.ask}**\nsecond`);
  });
});
