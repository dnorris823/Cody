// Who made a thing, and checking what Cody made (issue 109): the stored mark in every
// place Cody creates, the list, keeping, editing and removing, and the marks for what
// was there before. Invented people and chores only.

import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { codyTools } from "../server/agent/tools.ts";
import { briefPrompt } from "../server/briefs.ts";
import type { Calendar } from "../server/calendar.ts";
import { MIGRATIONS, migrate } from "../server/db.ts";
import { nudgeJobs } from "../server/evening.ts";
import { createNote, listNotes } from "../server/notes.ts";
import { listPlans, savePlan } from "../server/plans.ts";
import * as repo from "../server/repo.ts";
import { finishReset } from "../server/reset.ts";
import { tick } from "../server/scheduler.ts";
import { ALWAYS } from "../shared/choreDates.ts";
import {
  type CheckItem,
  checkSections,
  countToCheck,
  guessLine,
  type MadeFrom,
  type ToCheck,
} from "../shared/made.ts";
import type { Area, Chore, HistoryEntry } from "../shared/types.ts";
import { DEFAULT_VIEW, viewChores } from "../src/lib/choreList.ts";
import { makeApp, testConfig } from "./helpers.ts";

const TZ = testConfig.timezone;
let t: ReturnType<typeof makeApp>;
let app: repo.Actor;
const cody = (from: MadeFrom): repo.Actor => ({ userId: t.alex.id, via: "cody", from });

beforeEach(() => {
  t = makeApp();
  app = { userId: t.alex.id, via: "app" };
});

const make = (title: string, actor = cody("tell"), areaId: number | null = null) =>
  repo.createChore(t.db, actor, TZ, { title, areaId, assigneeId: null, cadence: "daily" });
const list = () => t.json<ToCheck>(t.request(t.sam, "/api/check"));
const get = (id: number) => repo.getChore(t.db, id, TZ, null);
const keep = (items: CheckItem[]) =>
  t.json<{ undoId: number | null }>(t.request(t.sam, "/api/check/keep", "POST", { items }));
const remove = (item: CheckItem) =>
  t.json<{ undoId: number | null }>(t.request(t.sam, "/api/check/remove", "POST", item));
const undo = (id: number | null) => t.request(t.sam, `/api/history/${id}/undo`, "POST");
const history = () => t.json<HistoryEntry[]>(t.request(t.sam, "/api/history"));

describe("who made it", () => {
  it("is stored in every place Cody creates things, and never for a person", async () => {
    expect(make("By hand", app).made).toBeNull();

    // The chat.
    const tool = codyTools({
      db: t.db,
      timezone: TZ,
      notifier: t.notifier,
      calendar: {} as Calendar,
      user: t.sam,
    }).find((x) => x.name === "add_chore");
    // biome-ignore lint/suspicious/noExplicitAny: the tool checks its own input
    await tool?.handler({ title: "Dust the lamps", cadence: "weekly" } as any, undefined);
    const lamps = repo.listChores(t.db, TZ, null).find((c) => c.title === "Dust the lamps");
    expect(lamps?.made).toMatchObject({ from: "chat", byId: t.sam.id, checkedAt: null });

    // A plan someone looked over. A person approved it, so it is checked.
    const body = {
      title: "Lake trip",
      kind: "trip",
      eventOn: "2030-06-12",
      tasks: [{ title: "Book the cabin", dueOffset: -30 }],
    };
    await t.request(t.alex, "/api/plans", "POST", { ...body, fromCody: true });
    const mine = await t.request(t.alex, "/api/plans", "POST", { ...body, title: "Hill trip" });
    expect(mine.status).toBe(201);
    const plans = listPlans(t.db);
    const seen = { checkedById: t.alex.id, checkedAt: expect.any(String) };
    expect(plans.find((p) => p.title === "Lake trip")?.made).toMatchObject({
      from: "plan",
      ...seen,
    });
    expect(plans.find((p) => p.title === "Hill trip")?.made).toBeNull();
    const cabins = repo.listChores(t.db, TZ, null).filter((c) => c.title === "Book the cabin");
    expect(cabins.map((c) => c.made?.from ?? null).sort()).toEqual(["plan", null].sort());

    // The Sunday reset, and the note it leaves.
    finishReset(t.db, t.alex, TZ, {
      session: "a-random-session",
      summary: "- A calm week",
      changes: [
        {
          kind: "add",
          planId: null,
          to: {
            title: "Call the plumber",
            areaId: null,
            assigneeId: null,
            cadence: "once",
            everyDays: null,
            weekday: null,
            flexible: false,
            ...ALWAYS,
          },
        },
      ],
    });
    const plumber = repo.listChores(t.db, TZ, null).find((c) => c.title === "Call the plumber");
    expect(plumber?.made).toMatchObject({ from: "reset", ...seen });
    expect(listNotes(t.db)[0]?.made).toMatchObject({ from: "reset", ...seen });

    // So only the chat's is left to check.
    const { chores } = await list();
    expect(chores.map((c) => c.title)).toEqual(["Dust the lamps"]);
  });

  it("says what it guessed", () => {
    expect(guessLine([])).toBeNull();
    expect(guessLine(["who"])).toBe("Cody guessed who does it.");
    expect(guessLine(["area", "often", "who"])).toBe(
      "Cody guessed how often, who does it and the area.",
    );
  });
});

describe("checking", () => {
  it("is done by keeping it, and one undo takes that back", async () => {
    const [mop, dust] = [make("Mop"), make("Dust")];
    const { undoId } = await keep([
      { kind: "chore", id: mop.id },
      { kind: "chore", id: dust.id },
    ]);
    expect(get(mop.id).made).toMatchObject({ checkedById: t.sam.id });
    expect(countToCheck(await list())).toBe(0);
    expect((await history())[0]).toMatchObject({
      id: undoId,
      summary: "Kept 2 things Cody made",
      undoable: true,
    });
    expect((await undo(undoId)).status).toBe(200);
    expect(countToCheck(await list())).toBe(2);
    // It still says who made it.
    expect(get(mop.id).made).toMatchObject({ from: "tell", checkedAt: null });
  });

  it("is done by a person's own change, and not by one Cody makes", async () => {
    const mop = make("Mop");
    repo.updateChore(t.db, cody("chat"), TZ, mop.id, { title: "Mop the hall" });
    expect(get(mop.id).made?.checkedAt).toBeNull();
    await t.request(t.sam, `/api/chores/${mop.id}`, "PATCH", { cadence: "weekly" });
    expect(get(mop.id).made).toMatchObject({ checkedById: t.sam.id });
  });

  it("isn't done by a move that some other change brought about", () => {
    const { plan, tasks } = savePlan(t.db, cody("tell"), TZ, {
      title: "Lake trip",
      kind: "trip",
      eventOn: "2030-06-12",
      tasks: [{ title: "Book the cabin", dueOffset: -30 }],
    });
    const task = tasks[0] as Chore;
    // Finishing something else late moves a waiting task. Moving a plan does too.
    repo.updateChore(t.db, app, TZ, task.id, { dueOffset: -20 }, { lateDays: "keep" });
    expect(get(task.id).made?.checkedAt).toBeNull();
    expect(listPlans(t.db)[0]?.id).toBe(plan.id);
  });

  it("takes a plan's tasks along, and lists them with the plan", async () => {
    const { plan, tasks } = savePlan(t.db, cody("tell"), TZ, {
      title: "Lake trip",
      kind: "trip",
      eventOn: "2030-06-12",
      tasks: [{ title: "Book the cabin", dueOffset: -30 }],
    });
    const all = await list();
    expect(all.plans.map((p) => p.title)).toEqual(["Lake trip"]);
    expect(all.chores).toEqual([]);
    const { undoId } = await keep([{ kind: "plan", id: plan.id }]);
    const task = tasks[0] as Chore;
    expect(get(task.id).made).toMatchObject({ checkedById: t.sam.id });
    await undo(undoId);
    expect(get(task.id).made?.checkedAt).toBeNull();
  });

  it("can remove any of it, and bring it back", async () => {
    const garage = repo.createArea(t.db, cody("tell"), { name: "Garage", ownerId: null });
    const sweep = make("Sweep", cody("tell"), garage.id);
    const note = createNote(t.db, cody("tell"), {
      title: "Bin day",
      body: "Tuesday",
      aboutUserId: null,
      sensitive: false,
    });
    await undo((await remove({ kind: "note", id: note.id })).undoId);
    expect(listNotes(t.db)).toHaveLength(1);

    const { undoId } = await remove({ kind: "area", id: garage.id });
    expect(repo.listAreas(t.db)).toEqual([]);
    expect(get(sweep.id)).toMatchObject({ areaId: null, made: { checkedAt: null } });
    expect((await history())[0]?.summary).toBe(
      "Removed the Garage area. Its chores and tasks stay, with no area",
    );
    expect((await undo(undoId)).status).toBe(200);
    expect(repo.listAreas(t.db)).toMatchObject([{ name: "Garage", made: { from: "tell" } }]);
    expect(get(sweep.id).areaId).toBe(garage.id);
  });

  it("gives a removed area's name to a new one", async () => {
    const old = repo.createArea(t.db, cody("tell"), { name: "Garage", ownerId: null });
    const { undoId } = await remove({ kind: "area", id: old.id });
    const fresh = repo.createArea(t.db, app, { name: "Garage", ownerId: t.sam.id });
    expect(repo.listAreas(t.db).map((a) => a.id)).toEqual([fresh.id]);
    expect((await undo(undoId)).status).toBe(200);
    expect(repo.listAreas(t.db).map((a) => a.name)).toEqual([
      "Garage",
      `Garage (removed ${old.id})`,
    ]);
  });

  it("answers 404 for something that is gone", async () => {
    const mop = make("Mop");
    repo.archiveChore(t.db, app, TZ, mop.id);
    const items = [{ kind: "chore", id: mop.id }];
    expect((await t.request(t.sam, "/api/check/keep", "POST", { items })).status).toBe(404);
  });
});

describe("the list to check", () => {
  it("goes by area, with a new area first in its own section", async () => {
    const garage = repo.createArea(t.db, cody("tell"), { name: "Garage", ownerId: null });
    const attic = repo.createArea(t.db, app, { name: "Attic", ownerId: null });
    make("Sweep", cody("tell"), garage.id);
    make("Air it out", cody("tell"), attic.id);
    make("Call the bank");
    const sections = checkSections(await list(), repo.listAreas(t.db));
    expect(sections.map((s) => [s.title, s.rows.map((r) => r.kind)])).toEqual([
      ["Attic", ["chore"]],
      ["Garage", ["area", "chore"]],
      ["No area", ["chore"]],
    ]);
  });

  it("can be filtered on the Chores page", () => {
    const mine = make("By hand", app);
    const [checked, open] = [make("Kept"), make("Open")];
    repo.updateChore(t.db, app, TZ, checked.id, { title: "Kept" });
    const all = [mine, get(checked.id), open];
    const shown = (made: "all" | "cody" | "unchecked") =>
      viewChores(all, { ...DEFAULT_VIEW, made }, t.alex.id, () => undefined).map((c) => c.title);
    expect(shown("all")).toHaveLength(3);
    expect(shown("cody")).toEqual(["Kept", "Open"]);
    expect(shown("unchecked")).toEqual(["Open"]);
  });
});

describe("notifications about something nobody has checked", () => {
  /** What the nudge says, one evening after another. */
  let evening = 0;
  const nudge = async () => {
    const jobs = () => nudgeJobs(t.db, t.notifier, TZ);
    const at = (utc: string) => ({ db: t.db, now: new Date(utc), timezone: TZ });
    const day = String(10 + ++evening);
    // Noon registers the job, and 8:15 p.m. in Los Angeles runs it.
    await tick(jobs(), at(`2031-01-${day}T20:00:00Z`));
    t.notifier.sent.length = 0;
    await tick(jobs(), at(`2031-01-${Number(day) + 1}T04:15:00Z`));
    return t.notifier.sent.map((s) => s.message.body).join(" ");
  };
  beforeEach(() => {
    t.db
      .prepare(
        "INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at) VALUES (?, 'https://push.example.com/a', 'k', 'a', 'x')",
      )
      .run(t.alex.id);
  });
  const mine = (title: string, from: MadeFrom) =>
    repo.createChore(t.db, cody(from), TZ, {
      title,
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "daily",
    });

  it("wait for the check after a long talk, and not after a chat", async () => {
    const mop = mine("Mop the hall", "tell");
    mine("Feed the cat", "chat");
    const first = await nudge();
    expect(first).toMatch(/Feed the cat/);
    expect(first).not.toMatch(/Mop the hall/);
    await keep([{ kind: "chore", id: mop.id }]);
    expect(await nudge()).toMatch(/Mop the hall/);
  });

  it("covers the brief, which is a notification too", () => {
    mine("Mop the hall", "tell");
    mine("Feed the cat", "chat");
    const facts = { user: t.alex, people: [t.alex, t.sam], today: "2030-01-01", days: [] };
    const prompt = briefPrompt(t.db, TZ, "morning", facts as never, new Date());
    expect(prompt).toContain("Feed the cat");
    expect(prompt).not.toContain("Mop the hall");
  });
});

describe("what was here before", () => {
  const index = MIGRATIONS.findIndex((m) => typeof m === "string" && m.includes("tell_sessions"));

  it("gets its mark from the history, and counts as checked", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, index);
    db.exec(`
      INSERT INTO users (id, name, created_at) VALUES (1, 'Alex', 'x');
      INSERT INTO areas (id, name, created_at) VALUES (1, 'Kitchen', 'x'), (2, 'Garage', 'x');
      INSERT INTO plans (id, title, kind, event_on, ends_on, created_at)
        VALUES (1, 'Lake trip', 'trip', '2027-06-12', '2027-06-12', 'x');
      INSERT INTO notes (id, title, created_at, updated_at) VALUES (1, 'Bin day', 'x', 'x');
      INSERT INTO chores (id, title, cadence, created_at) VALUES
        (1, 'By hand', 'daily', 'x'), (2, 'From a chat', 'daily', 'x'),
        (3, 'From Tell Cody', 'daily', 'x'), (4, 'From a reset', 'daily', 'x'),
        (5, 'In the plan', 'once', 'x');
      INSERT INTO agent_runs (user_id, kind, model, started_at, duration_ms, turns, input_tokens,
          output_tokens, cost_usd, outcome)
        VALUES (1, 'chat', 'm', '2026-12-01T10:00:00.000Z', 9000, 1, 1, 1, 0, 'success');
      INSERT INTO history (id, at, actor_id, via, entity, entity_id, action, summary, batch_id) VALUES
        (1, '2026-12-01T09:00:00.000Z', 1, 'app', 'chore', 1, 'create', 's', NULL),
        (2, '2026-12-01T10:00:05.000Z', 1, 'cody', 'chore', 2, 'create', 's', NULL),
        (3, '2026-12-01T11:00:00.000Z', 1, 'cody', 'area', 2, 'create', 's', NULL),
        (4, '2026-12-01T11:00:00.010Z', 1, 'cody', 'chore', 3, 'create', 's', NULL),
        (5, '2026-12-06T18:00:00.000Z', 1, 'cody', 'chore', 4, 'create', 's', NULL),
        (6, '2026-12-06T18:00:00.030Z', 1, 'cody', 'reset', 1, 'finish', 's', NULL),
        (7, '2026-12-07T18:00:00.000Z', 1, 'cody', 'plan', 1, 'create', 's', NULL),
        (8, '2026-12-07T18:00:00.010Z', 1, 'cody', 'chore', 5, 'create', 's', 7),
        (9, '2026-12-07T19:00:00.000Z', 1, 'cody', 'note', 1, 'create', 's', NULL);
    `);
    migrate(db);
    const from = (table: string) =>
      (
        db.prepare(`SELECT made_from, checked_by, checked_at FROM ${table} ORDER BY id`).all() as [
          { made_from: string | null; checked_by: number | null; checked_at: string | null },
        ]
      ).map((r) => {
        // Made by Cody goes with checked, and a person's own with neither.
        expect(r.checked_by).toBe(r.made_from === null ? null : 1);
        expect(r.checked_at !== null).toBe(r.made_from !== null);
        return r.made_from;
      });
    expect(from("chores")).toEqual([null, "chat", "tell", "reset", "plan"]);
    expect(from("areas")).toEqual([null, "tell"]);
    expect(from("plans")).toEqual(["plan"]);
    expect(from("notes")).toEqual(["chat"]);
    db.close();
  });

  it("leaves data that the version before the redesign can still write", () => {
    // The statements that version runs, which name none of the new columns.
    const db = t.db;
    db.exec(`
      INSERT INTO areas (name, owner_id, description, created_at) VALUES ('Shed', NULL, '', 'x');
      INSERT INTO notes (title, body, about_user_id, sensitive, created_at, updated_at, updated_by)
        VALUES ('Old', '', NULL, 0, 'x', 'x', NULL);
      INSERT INTO chores (title, area_id, assignee_id, cadence, flexible, energy, created_at)
        VALUES ('Old one', NULL, NULL, 'daily', 0, 'medium', '2026-12-01T00:00:00.000Z');
      INSERT INTO plans (title, kind, event_on, ends_on, created_at)
        VALUES ('Old plan', 'trip', '2030-01-01', '2030-01-01', 'x');
    `);
    expect(repo.listAreas(db).find((a: Area) => a.name === "Shed")?.made).toBeNull();
    expect(repo.listChores(db, TZ, null)[0]?.made).toBeNull();
  });
});
