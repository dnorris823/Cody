// The Sunday reset kept in the browser (issue 110). Invented words only.

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResetChange, ResetFields } from "../shared/reset.ts";
import { resetStore, rowsFor, withFields } from "../src/lib/resetSession.ts";
import { backToTalk, hasStarted, TALK_KEEP_MS } from "../src/lib/talkSession.ts";
import { tellStore } from "../src/lib/tellSession.ts";

const RESET_KEY = "cody-reset";
const { fresh: newReset, read: readReset, write: writeReset, clear: clearReset } = resetStore;
const clearOldReset = (now?: number) => readReset(0, now);

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
});

const FIELDS: ResetFields = {
  title: "Mop the floor",
  areaId: null,
  assigneeId: 1,
  cadence: "weekly",
  everyDays: null,
  weekday: null,
  flexible: false,
  startsOn: null,
  endsOn: null,
  seasonFrom: null,
  seasonTo: null,
  dueOn: null,
};

describe("a kept reset", () => {
  it("comes back after a reload, and says it has started", () => {
    const session = { ...newReset(1), talk: "we need milk" };
    writeReset(session);
    expect(readReset(1)?.talk).toBe("we need milk");
    expect(readReset(1)?.session).toBe(session.session);
    expect(hasStarted(readReset(1))).toBe(true);
    expect(hasStarted(newReset(1))).toBe(false);
  });

  it("goes a day after its last change", () => {
    writeReset({ ...newReset(1), talk: "private" }, 1000);
    expect(readReset(1, 1000 + TALK_KEEP_MS - 1)?.talk).toBe("private");
    clearOldReset(1000 + TALK_KEEP_MS);
    expect(store.has(RESET_KEY)).toBe(false);
  });

  it("isn't shown to someone else, and isn't lost either", () => {
    writeReset({ ...newReset(1), talk: "private" });
    expect(readReset(2)).toBeNull();
    clearOldReset();
    expect(readReset(1)?.talk).toBe("private");
  });

  it("goes when it can't be read", () => {
    store.set(RESET_KEY, "{not json");
    expect(readReset(1)).toBeNull();
    expect(store.has(RESET_KEY)).toBe(false);
  });

  it("is gone once cleared", () => {
    writeReset({ ...newReset(1), talk: "private" });
    clearReset();
    expect(store.size).toBe(0);
  });
});

describe("going back to talk", () => {
  const asked = (answers: Array<string | null | undefined>, from: number, round: number) => ({
    ...newReset(1),
    step: "questions" as const,
    from,
    round,
    questions: answers.map((answer, i) => ({
      question: `Q${i}`,
      options: [],
      ...(answer === undefined ? {} : { answer }),
    })),
  });

  it("keeps answers and skips, and drops what nobody got to", () => {
    const back = backToTalk(asked(["Sam", null, undefined], 0, 1));
    expect(back).toMatchObject({ step: "talk", round: 1 });
    expect(back.questions?.map((q) => q.answer)).toEqual(["Sam", null]);
  });

  it("gives the round back when none of its questions got an answer", () => {
    expect(backToTalk(asked([undefined, undefined], 0, 1))).toMatchObject({
      round: 0,
      questions: [],
    });
    expect(backToTalk(asked(["Sam", undefined], 1, 2)).round).toBe(1);
  });

  it("never gives a round back from the changes", () => {
    const session = { ...asked(["Sam"], 1, 1), step: "changes" as const };
    expect(backToTalk(session).round).toBe(1);
  });
});

describe("the changes as rows", () => {
  const add = (looksLike: string | null): ResetChange => ({
    kind: "add",
    to: FIELDS,
    planId: null,
    looksLike,
    note: "why",
  });

  it("start ticked, apart from one that is on the list already", () => {
    const rows = rowsFor([
      add(null),
      add("Mop"),
      { kind: "drop", choreId: 1, title: "A", task: false, note: null },
    ]);
    expect(rows.map((r) => r.keep)).toEqual([true, false, true]);
  });

  it("turn a plan into a review with its people already in", () => {
    const [row] = rowsFor([
      {
        kind: "plan",
        draft: {
          title: "Visit",
          kind: "visitors",
          eventOn: "2027-01-09",
          endsOn: "2027-01-10",
          note: null,
          templateId: null,
          tasks: [],
        },
      },
    ]);
    expect(row?.review).toMatchObject({ title: "Visit", suggest: true, fromCody: true });
  });

  it("take an edit, and drop Cody's reason for the old value", () => {
    const [row] = rowsFor([add(null)]);
    const next = row && withFields(row, { ...FIELDS, title: "Sweep" });
    expect(next?.change).toMatchObject({ to: { title: "Sweep" }, note: null });
  });
});
