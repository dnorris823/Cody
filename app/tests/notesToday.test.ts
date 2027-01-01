// Notes that come back, what somebody was in the middle of, and the ideas to look through on a
// weekend. Invented people only.

import { beforeEach, describe, expect, it } from "vitest";
import { briefPrompt } from "../server/briefFacts.ts";
import { calendarFor } from "../server/calendar.ts";
import { googleFor } from "../server/google.ts";
import { notesToday } from "../server/notes.ts";
import { finishReset, resetAgenda } from "../server/reset.ts";
import { addDays, weekday } from "../shared/calendarDates.ts";
import { isOld, nextWeekend, surpriseDay } from "../shared/notes.ts";
import type { HistoryEntry, Note, User } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

const TZ = testConfig.timezone;
let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

const add = (user: User, body: string, more: Record<string, unknown> = {}) =>
  t.json<Note>(t.request(user, "/api/notes", "POST", { own: true, body, ...more }));
const patch = (user: User, id: number, change: Record<string, unknown>) =>
  t.request(user, `/api/notes/${id}`, "PATCH", change);
const touched = (id: number, day: string) =>
  t.db.prepare("UPDATE notes SET updated_at = ? WHERE id = ?").run(`${day}T12:00:00.000Z`, id);
const titles = (notes: readonly Note[]) => notes.map((n) => n.title);

// Thursday, and the Saturday after it.
const THURSDAY = "2026-04-16";
const SATURDAY = "2026-04-18";

describe("the days", () => {
  it("finds the next Saturday, and never today", () => {
    expect(nextWeekend(THURSDAY)).toBe(SATURDAY);
    expect(nextWeekend(SATURDAY)).toBe("2026-04-25");
    expect(nextWeekend("2026-04-19")).toBe("2026-04-25");
    expect(weekday(nextWeekend(THURSDAY))).toBe(6);
  });

  it("picks a surprise within a month", () => {
    expect(surpriseDay(THURSDAY, 0)).toBe(addDays(THURSDAY, 4));
    expect(surpriseDay(THURSDAY, 0.9999)).toBe(addDays(THURSDAY, 30));
  });
});

describe("a note that comes back", () => {
  it("is on Today from its day on, until it is answered", async () => {
    const note = await add(t.alex, "Try the bread recipe", { backOn: SATURDAY });
    expect(notesToday(t.db, t.alex.id, THURSDAY).back).toEqual([]);
    expect(titles(notesToday(t.db, t.alex.id, SATURDAY).back)).toEqual(["Try the bread recipe"]);
    expect(titles(notesToday(t.db, t.alex.id, "2026-04-20").back)).toHaveLength(1);
    await patch(t.alex, note.id, { backOn: null });
    expect(notesToday(t.db, t.alex.id, SATURDAY).back).toEqual([]);
  });

  it("is never on anybody else's Today, shared or not", async () => {
    const { id } = await add(t.alex, "Try the bread recipe", { backOn: THURSDAY, shared: true });
    const sams = await t.json(t.request(t.sam, "/api/notes/today"));
    expect(sams).toEqual({ leftOff: [], back: [], review: [] });
    expect((await patch(t.sam, id, { backOn: SATURDAY })).status).toBe(403);
    expect((await t.request(t.sam, "/api/notes/keep", "POST", { ids: [id] })).status).toBe(403);
  });

  it("takes a surprise, and refuses what is no day", async () => {
    const note = await add(t.alex, "Learn a knot", { backOn: "surprise" });
    expect(note.backOn).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect((await patch(t.alex, note.id, { backOn: "soon" })).status).toBe(400);
  });

  it("gets its day back with Undo", async () => {
    const { id } = await add(t.alex, "Learn a knot", { backOn: SATURDAY });
    await t.request(t.alex, `/api/notes/${id}`, "DELETE");
    const [removed] = await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
    await t.request(t.alex, `/api/history/${removed?.id}/undo`, "POST");
    expect(titles(notesToday(t.db, t.alex.id, SATURDAY).back)).toEqual(["Learn a knot"]);
  });

  it("is in its owner's morning brief on the day, and never a sensitive one", async () => {
    await add(t.alex, "Try the bread recipe", { backOn: THURSDAY });
    await add(t.alex, "A secret worry", { backOn: THURSDAY, sensitive: true });
    const noon = new Date(`${THURSDAY}T19:00:00Z`);
    const facts = (user: User) =>
      briefPrompt(
        t.db,
        TZ,
        "morning",
        { user, people: [t.alex, t.sam], today: THURSDAY, days: [] },
        noon,
      );
    expect(facts(t.alex)).toContain("Try the bread recipe");
    expect(facts(t.alex)).not.toContain("secret worry");
    expect(facts(t.sam)).not.toContain("bread recipe");
  });
});

describe("where was I", () => {
  it("waits on Today until it is over, and only for who wrote it", async () => {
    const { id } = await add(t.alex, "The tax form. Next: page 3.", { leftOff: true });
    expect(notesToday(t.db, t.alex.id, THURSDAY).leftOff.map((n) => n.id)).toEqual([id]);
    expect(notesToday(t.db, t.sam.id, THURSDAY).leftOff).toEqual([]);
    await t.request(t.alex, `/api/notes/${id}`, "DELETE");
    expect(notesToday(t.db, t.alex.id, THURSDAY).leftOff).toEqual([]);
  });
});

describe("the weekend", () => {
  it("brings parked ideas that waited a week, the oldest first", async () => {
    const kite = await add(t.alex, "Build a kite", { label: "idea" });
    const map = await add(t.alex, "Draw a map", { label: "idea" });
    const fresh = await add(t.alex, "Paint the door", { label: "idea" });
    touched(kite.id, "2026-04-10");
    touched(map.id, "2026-04-02");
    touched(fresh.id, "2026-04-17");
    expect(notesToday(t.db, t.alex.id, THURSDAY).review).toEqual([]);
    expect(titles(notesToday(t.db, t.alex.id, SATURDAY).review)).toEqual([
      "Draw a map",
      "Build a kite",
    ]);
  });

  it("leaves one alone that was kept", async () => {
    const { id } = await add(t.alex, "Build a kite", { label: "idea" });
    touched(id, "2020-04-10");
    const today = new Date().toISOString().slice(0, 10);
    const saturday = weekday(today) === 6 ? today : nextWeekend(today);
    expect(notesToday(t.db, t.alex.id, saturday).review).toHaveLength(1);
    await t.request(t.alex, "/api/notes/keep", "POST", { ids: [id] });
    // Kept today, so at most a week ago on that Saturday.
    expect(notesToday(t.db, t.alex.id, saturday).review).toHaveLength(
      (Date.parse(saturday) - Date.parse(today)) / 86_400_000 >= 6 ? 1 : 0,
    );
  });

  it("asks about old notes only for who picked that", async () => {
    const { id } = await add(t.alex, "The blue paint is called Harbor");
    touched(id, "2026-01-02");
    expect(notesToday(t.db, t.alex.id, SATURDAY).review).toEqual([]);
    await t.request(t.alex, "/api/settings/noteFading", "PUT", { scope: "mine", value: "ask" });
    expect(titles(notesToday(t.db, t.alex.id, SATURDAY).review)).toHaveLength(1);
  });

  it("never calls a pinned note old, or one that comes back", async () => {
    const note = await add(t.alex, "The blue paint is called Harbor");
    const old = { ...note, updatedAt: "2026-01-02T12:00:00.000Z" };
    expect(isOld(old, SATURDAY)).toBe(true);
    expect(isOld({ ...old, pinned: true }, SATURDAY)).toBe(false);
    expect(isOld({ ...old, backOn: "2026-06-01" }, SATURDAY)).toBe(false);
    expect(isOld({ ...old, keptAt: "2026-04-01T12:00:00.000Z" }, SATURDAY)).toBe(false);
  });
});

describe("an idea for the Sunday reset", () => {
  const agenda = () =>
    resetAgenda(
      { db: t.db, timezone: TZ, calendar: calendarFor(googleFor(null, "unused"), TZ) },
      t.sam,
    );

  it("goes by name only, and once", async () => {
    const { id } = await add(t.alex, "Build a kite\nWith the red cloth from the attic");
    await patch(t.alex, id, { forReset: true });
    const now = await agenda();
    expect(now.ideas).toEqual([{ id, title: "Build a kite", ownerId: t.alex.id }]);
    expect(JSON.stringify(now)).not.toContain("red cloth");
    finishReset(t.db, t.alex, TZ, { session: "a-session", summary: "- Calm", changes: [] });
    expect((await agenda()).ideas).toEqual([]);
  });

  it("is never a sensitive note, and only its owner brings it", async () => {
    const secret = await add(t.alex, "A worry", { sensitive: true });
    expect((await patch(t.alex, secret.id, { forReset: true })).status).toBe(403);
    const open = await add(t.alex, "Build a kite", { shared: true });
    expect((await patch(t.sam, open.id, { forReset: true })).status).toBe(403);
    // Made sensitive later. It stays out.
    await patch(t.alex, open.id, { forReset: true });
    await patch(t.alex, open.id, { sensitive: true });
    expect((await agenda()).ideas).toEqual([]);
  });
});
