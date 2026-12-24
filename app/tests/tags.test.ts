// Tags on chores (issue 199). Invented chores and people only.

import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { codyTools } from "../server/agent/tools.ts";
import { completionPoints, type Pointable, pointsInfo, pointsLines } from "../server/bounty.ts";
import type { Calendar } from "../server/calendar.ts";
import { MIGRATIONS, migrate } from "../server/db.ts";
import { nudgeMessage } from "../server/evening.ts";
import * as repo from "../server/repo.ts";
import { diceWeight } from "../shared/choreDice.ts";
import { byJustOneOrder } from "../shared/pickChore.ts";
import { TAG_COLORS } from "../shared/tags.ts";
import type { Chore, ChoreDone, HistoryEntry, Points, Summary, Tag } from "../shared/types.ts";
import { makeApp, showPoints } from "./helpers.ts";
import { MINIMUM, minimumId, tagOf } from "./tagFixture.ts";

const tz = "America/Los_Angeles";
// Noon on Thursday, March 5, 2026, in Los Angeles.
const now = new Date("2026-03-05T20:00:00Z");

describe("the tags migration", () => {
  const index = MIGRATIONS.findIndex(
    (m) => typeof m === "string" && m.includes("CREATE TABLE tags"),
  );
  type Row = Record<string, unknown>;

  const TABLES = [
    "users",
    "areas",
    "completions",
    "points",
    "chore_sessions",
    "chore_steps",
    "push_later",
    "high_fives",
    "handoffs",
    "history",
  ];
  const all = (db: DatabaseSync, table: string) =>
    db.prepare(`SELECT * FROM ${table} ORDER BY id`).all() as Row[];

  /** A database one version before tags, with a row in every table that points at a chore. */
  function oldDatabase(): DatabaseSync {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, index);
    db.exec(`
      INSERT INTO users (id, name, created_at) VALUES (1, 'Alex', 'x'), (2, 'Sam', 'x');
      INSERT INTO areas (id, name, owner_id, created_at) VALUES (1, 'Kitchen', 1, 'x');
      INSERT INTO chores (id, title, area_id, assignee_id, cadence, every_days, weekday, flexible, archived, created_at, minimum, energy, first_step, estimate_minutes, starts_on, ends_on, season_from, season_to)
        VALUES (1, 'Dishes', 1, NULL, 'daily', NULL, NULL, 0, 0, '2026-02-01T18:00:00.000Z', 1, 'low', 'Open the dishwasher', 10, NULL, NULL, NULL, NULL),
               (2, 'Mop', 1, 2, 'weekly', NULL, 2, 0, 0, '2026-02-01T18:00:00.000Z', 0, 'high', NULL, 30, NULL, NULL, NULL, NULL),
               (3, 'Plants', NULL, NULL, 'every', 3, NULL, 1, 0, '2026-02-01T18:00:00.000Z', 1, 'medium', NULL, NULL, '2026-02-10', '2026-12-31', NULL, NULL),
               (4, 'Fix the shelf', NULL, 1, 'once', NULL, NULL, 0, 0, '2026-03-05T18:00:00.000Z', 0, 'medium', NULL, 45, NULL, NULL, NULL, NULL),
               (5, 'Old chore', 1, NULL, 'weekly', NULL, NULL, 0, 1, '2026-01-01T18:00:00.000Z', 1, 'medium', NULL, NULL, NULL, NULL, NULL, NULL),
               (6, 'Lunches', 1, NULL, 'daily', NULL, NULL, 0, 0, '2026-02-01T18:00:00.000Z', 1, 'high', NULL, NULL, NULL, NULL, NULL, NULL),
               (7, 'Mow', NULL, 1, 'weekly', NULL, NULL, 0, 0, '2026-02-01T18:00:00.000Z', 1, 'high', NULL, NULL, NULL, NULL, '04-01', '10-31');
      INSERT INTO completions (id, chore_id, user_id, done_at)
        VALUES (1, 1, 1, '2026-03-01T20:00:00.000Z'), (2, 2, 2, '2026-02-24T20:00:00.000Z'),
               (3, 6, 1, '2026-03-05T18:00:00.000Z');
      INSERT INTO points (id, user_id, amount, reason, completion_id, created_at)
        VALUES (1, 1, 3, 'bounty', 1, '2026-03-01T20:00:00.000Z'),
               (2, 1, 5, 'bounty', 3, '2026-03-05T18:00:00.000Z');
      INSERT INTO chore_sessions (id, chore_id, user_id, started_at, ended_at, outcome)
        VALUES (1, 1, 1, '2026-03-01T19:50:00.000Z', '2026-03-01T20:00:00.000Z', 'done');
      INSERT INTO chore_steps (id, chore_id, position, text) VALUES (1, 1, 0, 'Open the dishwasher');
      INSERT INTO push_later (id, user_id, chore_id, message, send_at, created_at)
        VALUES (1, 1, 1, '{}', 'x', 'x');
      INSERT INTO high_fives (id, completion_id, from_user_id, created_at) VALUES (1, 1, 2, 'x');
      INSERT INTO handoffs (id, chore_id, from_id, to_id, state, asked_at) VALUES (1, 2, 2, 1, 'asked', 'x');
      INSERT INTO history (id, at, actor_id, via, entity, entity_id, action, summary)
        VALUES (1, 'x', 1, 'app', 'chore', 1, 'create', 'Added "Dishes" for Alex');
    `);
    return db;
  }

  it("keeps every chore and every row that points at one, and drops only the column", () => {
    const db = oldDatabase();
    const chores = all(db, "chores");
    const others = Object.fromEntries(TABLES.map((t) => [t, all(db, t)]));
    // An empty table would pass the check below and prove nothing.
    for (const table of TABLES) expect(others[table]?.length, table).toBeGreaterThan(0);

    migrate(db, index + 1);

    expect(all(db, "chores")).toEqual(chores.map(({ minimum, ...rest }) => rest));
    for (const table of TABLES) expect(all(db, table), table).toEqual(others[table]);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
  });

  it("tags exactly the chores that had minimum on, removed ones too", () => {
    const db = oldDatabase();
    migrate(db, index + 1);
    const tags = db.prepare("SELECT * FROM tags").all() as Row[];
    expect(tags).toEqual([
      {
        id: 1,
        name: "Minimum",
        color: MINIMUM.color,
        points: 1,
        goes_first: 1,
        builtin: 1,
        archived: 0,
      },
    ]);
    expect(db.prepare("SELECT chore_id, tag_id FROM chore_tags ORDER BY chore_id").all()).toEqual(
      [1, 3, 5, 6, 7].map((chore_id) => ({ chore_id, tag_id: 1 })),
    );
  });

  it("pays every chore the same the day after as the day before", () => {
    const db = oldDatabase();
    migrate(db);
    const worth = (viewer: number | null, at: Date) =>
      Object.fromEntries(repo.listChores(db, tz, viewer, at).map((c) => [c.title, c.points.now]));
    const nextDay = new Date(now.getTime() + 86_400_000);
    // These numbers are what main answered for the same rows at commit ec65079,
    // the last one before tags. Never work them out again from the new code.
    expect({
      alex: worth(1, now),
      sam: worth(2, now),
      nobody: worth(null, now),
      alexNextDay: worth(1, nextDay),
      samNextDay: worth(2, nextDay),
    }).toEqual({
      alex: { Dishes: 2, "Fix the shelf": 4, Lunches: 0, Mop: 6, Mow: 5, Plants: 8 },
      sam: { Dishes: 5, "Fix the shelf": 3, Lunches: 0, Mop: 4, Mow: 4, Plants: 8 },
      nobody: { Dishes: 2, "Fix the shelf": 3, Lunches: 0, Mop: 4, Mow: 4, Plants: 3 },
      alexNextDay: { Dishes: 2, "Fix the shelf": 3, Lunches: 5, Mop: 7, Mow: 5, Plants: 8 },
      samNextDay: { Dishes: 6, "Fix the shelf": 4, Lunches: 4, Mop: 4, Mow: 4, Plants: 8 },
    });
  });

  it("changes no balance", () => {
    const db = oldDatabase();
    const balances = repo.pointBalances(db);
    migrate(db);
    expect(repo.pointBalances(db)).toEqual(balances);
  });
});

describe("the points tags add", () => {
  // A medium chore done on its due day by nobody in particular: 2 for effort.
  const chore = (tags: Tag[], more: Partial<Pointable> = {}): Pointable => ({
    cadence: "daily",
    lastDoneAt: "2026-03-05T02:00:00Z",
    createdAt: "2026-02-01T18:00:00Z",
    lastPaid: null,
    energy: "medium",
    estimateMinutes: null,
    estimateSource: null,
    tags,
    effectiveAssigneeId: 1,
    ...more,
  });
  const lines = (tags: Tag[]) =>
    pointsLines(chore(tags), null, now, tz)
      .filter((l) => l.kind === "tag")
      .map((l) => [l.label, l.amount]);

  it("adds nothing with no tags, or with a tag that is just a label", () => {
    expect(lines([])).toEqual([]);
    expect(lines([tagOf("Outside")])).toEqual([]);
    expect(pointsInfo(chore([tagOf("Outside")]), null, now, tz).now).toBe(2);
  });

  it("gives each tag that pays its own line", () => {
    const tags = [MINIMUM, tagOf("Errand", { points: 2 }), tagOf("Outside")];
    expect(lines(tags)).toEqual([
      ["Minimum", 1],
      ["Errand", 2],
    ]);
    expect(pointsInfo(chore(tags), null, now, tz).now).toBe(5);
  });

  it("stops at 3 for all the tags together, and the lines still add up", () => {
    const tags = [
      MINIMUM,
      tagOf("Errand", { points: 3 }),
      tagOf("Outside", { points: 2 }),
      tagOf("Yuck", { points: 1 }),
    ];
    expect(lines(tags)).toEqual([
      ["Minimum", 1],
      ["Errand", 2],
    ]);
    const info = pointsInfo(chore(tags), null, now, tz);
    expect(info.now).toBe(5);
    expect(info.lines.reduce((sum, l) => sum + l.amount, 0)).toBe(5);
  });

  it("keeps the cap of 15 for one completion", () => {
    // High 3, size 4, rescue 5 and tags 3 make 15. Together and welcome back make 18.
    const big = chore([tagOf("Yuck", { points: 3 })], {
      energy: "high",
      estimateMinutes: 90,
      estimateSource: "learned",
      lastDoneAt: "2026-02-20T20:00:00Z",
    });
    expect(pointsInfo(big, 2, now, tz).now).toBe(15);
    const paid = completionPoints(big, 2, now, tz, { together: true, welcomeBack: true });
    expect(paid.lines.reduce((sum, l) => sum + l.amount, 0)).toBe(18);
    expect(paid.total).toBe(15);
  });
});

describe("goes first", () => {
  const made = "2026-03-01T18:00:00Z";
  const chore = (id: number, title: string, tags: Tag[]) =>
    ({
      id,
      title,
      tags,
      cadence: "daily",
      lastDoneAt: null,
      createdAt: made,
      firstStep: null,
    }) as unknown as Chore;
  const pets = tagOf("Pets", { goesFirst: true });

  it("doubles a chore's dice weight once, however many tags say it", () => {
    const at = Date.parse(made);
    expect(diceWeight(chore(1, "Dishes", []), at)).toBe(1);
    expect(diceWeight(chore(1, "Dishes", [tagOf("Outside")]), at)).toBe(1);
    expect(diceWeight(chore(1, "Dishes", [pets]), at)).toBe(2);
    expect(diceWeight(chore(1, "Dishes", [MINIMUM, pets]), at)).toBe(2);
  });

  it("leads the Just one order", () => {
    const due = [chore(1, "Dishes", []), chore(2, "Feed the fish", [pets])];
    expect(due.sort(byJustOneOrder).map((c) => c.id)).toEqual([2, 1]);
  });

  it("gets named in the nudge after the minimum, and only the rest can wait", () => {
    const dishes = chore(1, "Dishes", []);
    const bottles = chore(2, "Wash bottles", [MINIMUM]);
    const fish = chore(3, "Feed the fish", [pets]);
    expect(nudgeMessage([bottles, fish, dishes])).toMatchObject({
      title: "Tonight's minimum",
      body: "Wash bottles. Then feed the fish. The other 1 can wait if tonight is hard.",
    });
    expect(nudgeMessage([bottles, fish])?.body).toBe(
      "Wash bottles. Then feed the fish. That's all tonight.",
    );
    expect(nudgeMessage([fish, dishes])).toMatchObject({
      title: "2 things tonight",
      body: "Feed the fish and Dishes.",
    });
  });
});

describe("tags over the API", () => {
  let t: ReturnType<typeof makeApp>;
  beforeEach(() => {
    t = makeApp();
    showPoints(t.db, t.alex, t.sam);
  });

  const color = TAG_COLORS[2].value;
  const post = (body: Record<string, unknown>) =>
    t.request(t.alex, "/api/tags", "POST", { color, points: 0, goesFirst: false, ...body });
  const addTag = (name: string, more: Record<string, unknown> = {}) =>
    t.json<Tag>(post({ name, ...more }));
  const tags = () => t.json<Tag[]>(t.request(t.alex, "/api/tags"));
  const chores = () => t.json<Chore[]>(t.request(t.alex, "/api/chores"));
  const firstTags = async () => (await chores())[0]?.tags.map((x) => x.name);
  const addChore = (title: string, tagIds: number[] = []) =>
    t.json<Chore>(
      t.request(t.alex, "/api/chores", "POST", {
        title,
        areaId: null,
        assigneeId: t.alex.id,
        cadence: "daily",
        tagIds,
      }),
    );
  const patchChore = (id: number, body: Record<string, unknown>) =>
    t.request(t.alex, `/api/chores/${id}`, "PATCH", body);
  const patchTag = (id: number, body: Record<string, unknown>) =>
    t.request(t.alex, `/api/tags/${id}`, "PATCH", body);
  const history = () => t.json<HistoryEntry[]>(t.request(t.alex, "/api/history"));
  const undoLatest = async () =>
    t.request(t.alex, `/api/history/${(await history())[0]?.id}/undo`, "POST");

  it("starts with Minimum, and adds more", async () => {
    expect(await tags()).toEqual([MINIMUM]);
    const errand = await addTag("Errand", { points: 2, goesFirst: true });
    expect(errand).toMatchObject({
      name: "Errand",
      color,
      points: 2,
      goesFirst: true,
      builtin: false,
    });
    await addTag("animals");
    // Minimum first, then by name whatever the case.
    expect((await tags()).map((x) => x.name)).toEqual(["Minimum", "animals", "Errand"]);
    expect((await history())[0]?.summary).toBe("Added the animals tag");
  });

  it("refuses a name that is taken, out-of-range points, an unknown colour and a secret", async () => {
    await addTag("Errand");
    expect((await post({ name: " errand " })).status).toBe(409);
    expect((await post({ name: "Outside", points: 4 })).status).toBe(400);
    expect((await post({ name: "Outside", points: -1 })).status).toBe(400);
    expect((await post({ name: "Outside", color: "red" })).status).toBe(400);
    expect((await post({ name: "password: hunter2" })).status).toBe(422);
    expect((await patchTag((await tags())[1]?.id ?? 0, { name: "pwd=hunter2" })).status).toBe(422);
    expect((await tags()).map((x) => x.name)).toEqual(["Minimum", "Errand"]);
  });

  it("lets anyone change what Minimum pays and its colour, and nothing else", async () => {
    const id = minimumId(t.db);
    expect(await t.json(patchTag(id, { points: 2, color }))).toMatchObject({ points: 2, color });
    expect((await patchTag(id, { name: "Basics" })).status).toBe(409);
    expect((await patchTag(id, { goesFirst: false })).status).toBe(409);
    expect((await t.request(t.alex, `/api/tags/${id}`, "DELETE")).status).toBe(409);
    expect(await tags()).toEqual([{ ...MINIMUM, points: 2, color }]);
  });

  it("gives a chore any number of tags, and refuses one that isn't there", async () => {
    const errand = await addTag("Errand");
    const both = await addChore("Post the parcel", [errand.id, minimumId(t.db), errand.id]);
    expect(both.tags.map((x) => x.name)).toEqual(["Minimum", "Errand"]);
    expect((await addChore("Dishes")).tags).toEqual([]);
    expect((await patchChore(both.id, { tagIds: [99] })).status).toBe(400);
    // Nothing changed, the tags included.
    expect((await chores()).find((c) => c.id === both.id)?.tags).toHaveLength(2);
    // A change to another field leaves the tags alone.
    const renamed = await t.json<Chore>(patchChore(both.id, { title: "Post it" }));
    expect(renamed.tags).toHaveLength(2);
  });

  it("says in the history which tags came and went", async () => {
    const errand = await addTag("Errand");
    const c = await addChore("Dishes");
    const summary = async () => (await history())[0]?.summary;
    await patchChore(c.id, { tagIds: [minimumId(t.db), errand.id] });
    expect(await summary()).toBe('"Dishes" is now tagged Minimum and Errand');
    await patchChore(c.id, { tagIds: [errand.id] });
    expect(await summary()).toBe('"Dishes" is no longer tagged Minimum');
    await patchChore(c.id, { tagIds: [minimumId(t.db)] });
    expect(await summary()).toBe('"Dishes" is now tagged Minimum, and no longer Errand');
  });

  it("pays the new points from then on, and leaves what was earned", async () => {
    const errand = await addTag("Errand", { points: 1 });
    const one = await addChore("Post the parcel", [errand.id]);
    const two = await addChore("Return the books", [errand.id]);
    // Medium 2, on time 1, Errand 1.
    const first = await t.json<ChoreDone>(t.request(t.alex, `/api/chores/${one.id}/done`, "POST"));
    expect(first.pointsEarned).toBe(4);
    await patchTag(errand.id, { points: 3 });
    expect((await history())[0]?.summary).toBe("The Errand tag now adds 3 points");
    const balance = async () =>
      (await t.json<Points>(t.request(t.alex, "/api/points"))).balances[0]?.points;
    expect(await balance()).toBe(4);
    const second = await t.json<ChoreDone>(t.request(t.alex, `/api/chores/${two.id}/done`, "POST"));
    expect(second.pointsEarned).toBe(6);
    expect(await balance()).toBe(10);
  });

  it("puts goes-first chores on top of Summary, and counts only Minimum ones", async () => {
    const pets = await addTag("Pets", { goesFirst: true });
    await addChore("Air the rooms");
    await addChore("Wash bottles", [minimumId(t.db)]);
    await addChore("Feed the fish", [pets.id]);
    const summary = await t.json<Summary>(t.request(t.alex, "/api/summary"));
    expect(summary.dueForMe.map((c) => c.title)).toEqual([
      "Feed the fish",
      "Wash bottles",
      "Air the rooms",
    ]);
    expect(summary.minimum).toEqual({ total: 1, done: 0 });
  });

  describe("undo", () => {
    it("restores a chore's tags", async () => {
      const errand = await addTag("Errand");
      const c = await addChore("Dishes", [minimumId(t.db)]);
      await patchChore(c.id, { tagIds: [errand.id], title: "Wash up" });
      expect(await firstTags()).toEqual(["Errand"]);
      expect((await undoLatest()).status).toBe(200);
      expect(await firstTags()).toEqual(["Minimum"]);
      expect((await chores())[0]?.title).toBe("Dishes");
      // The undo can be undone.
      await undoLatest();
      expect(await firstTags()).toEqual(["Errand"]);
    });

    /** Rewrite the newest entry the way the app wrote it before tags. */
    function makeOld(was: boolean, became: boolean) {
      t.db
        .prepare(
          `UPDATE history SET before = json_set(json_remove(before, '$.tags'), '$.minimum', json(?)),
                              after = json_set(json_remove(after, '$.tags'), '$.minimum', json(?))
           WHERE id = (SELECT MAX(id) FROM history)`,
        )
        .run(String(was), String(became));
    }

    it("reads minimum from an entry written before tags", async () => {
      const minimum = minimumId(t.db);
      const c = await addChore("Dishes", [minimum]);
      await patchChore(c.id, { tagIds: [] });
      makeOld(true, false);
      expect((await undoLatest()).status).toBe(200);
      expect(await firstTags()).toEqual(["Minimum"]);

      const d = await addChore("Counters");
      await patchChore(d.id, { tagIds: [minimum] });
      makeOld(false, true);
      expect((await undoLatest()).status).toBe(200);
      expect((await chores()).find((x) => x.id === d.id)?.tags).toEqual([]);
    });

    it("keeps Minimum when an old entry changed something else", async () => {
      const c = await addChore("Dishes", [minimumId(t.db)]);
      await patchChore(c.id, { title: "Wash up" });
      makeOld(true, true);
      await undoLatest();
      expect((await chores())[0]?.title).toBe("Dishes");
      expect(await firstTags()).toEqual(["Minimum"]);
    });

    it("brings back a deleted tag on the chores it had", async () => {
      const errand = await addTag("Errand", { points: 2 });
      const c = await addChore("Post the parcel", [errand.id, minimumId(t.db)]);
      expect((await t.request(t.alex, `/api/tags/${errand.id}`, "DELETE")).status).toBe(204);
      expect(await firstTags()).toEqual(["Minimum"]);
      expect((await tags()).map((x) => x.name)).toEqual(["Minimum"]);
      // Edits made while it is gone don't drop it.
      await patchChore(c.id, { tagIds: [] });
      const deleted = (await history()).find((h) => h.summary === "Deleted the Errand tag");
      expect(deleted?.undoable).toBe(true);
      await t.request(t.alex, `/api/history/${deleted?.id}/undo`, "POST");
      expect(await firstTags()).toEqual(["Errand"]);
      // Undoing the earlier edit puts back Minimum and keeps the returned tag.
      const edit = (await history()).find((h) => h.entity === "chore" && h.undoable);
      await t.request(t.alex, `/api/history/${edit?.id}/undo`, "POST");
      expect(await firstTags()).toEqual(["Minimum", "Errand"]);
    });

    it("skips a tag deleted since, and still puts back the rest", async () => {
      const errand = await addTag("Errand");
      const c = await addChore("Dishes", [errand.id]);
      await patchChore(c.id, { tagIds: [], title: "Wash up" });
      await t.request(t.alex, `/api/tags/${errand.id}`, "DELETE");
      const edit = (await history()).find((h) => h.entity === "chore" && h.undoable);
      const res = await t.request(t.alex, `/api/history/${edit?.id}/undo`, "POST");
      expect(res.status).toBe(200);
      expect((await chores())[0]).toMatchObject({ title: "Dishes", tags: [] });
    });

    it("takes back adding a tag and changing one", async () => {
      const errand = await addTag("Errand", { points: 1 });
      await patchTag(errand.id, { name: "Out and about", points: 3, goesFirst: true });
      await undoLatest();
      expect((await tags())[1]).toEqual(errand);
      const added = (await addTag("Outside")).id;
      await undoLatest();
      expect((await tags()).some((x) => x.id === added)).toBe(false);
    });

    it("won't bring back a tag whose name someone took since", async () => {
      const errand = await addTag("Errand");
      await t.request(t.alex, `/api/tags/${errand.id}`, "DELETE");
      const deleted = (await history())[0];
      await addTag("Errand");
      const res = await t.request(t.alex, `/api/history/${deleted?.id}/undo`, "POST");
      expect(res.status).toBe(409);
    });
  });

  describe("Cody's tools", () => {
    const tools = () =>
      codyTools({
        db: t.db,
        timezone: tz,
        notifier: t.notifier,
        calendar: {} as Calendar,
        user: t.alex,
      });
    async function call(name: string, args: Record<string, unknown> = {}) {
      const tool = tools().find((x) => x.name === name);
      // biome-ignore lint/suspicious/noExplicitAny: each tool has its own input shape
      const result = await tool?.handler(args as any, undefined);
      const [first] = result?.content ?? [];
      return { isError: result?.isError === true, text: first?.type === "text" ? first.text : "" };
    }

    it("lists tags and adds a chore with them", async () => {
      const errand = await addTag("Errand", { points: 2 });
      expect(JSON.parse((await call("list_tags")).text)).toEqual([MINIMUM, errand]);
      const added = await call("add_chore", {
        title: "Post the parcel",
        cadence: "once",
        tag_ids: [errand.id],
      });
      expect(added.isError).toBe(false);
      expect(await firstTags()).toEqual(["Errand"]);
      expect(JSON.parse((await call("list_chores")).text)[0].tags).toEqual(["Errand"]);
      expect((await history())[0]).toMatchObject({ via: "cody", undoable: true });
    });

    it("can't use a tag that isn't there, or make one", async () => {
      const refused = await call("add_chore", { title: "Dishes", cadence: "daily", tag_ids: [99] });
      expect(refused).toEqual({ isError: true, text: "There is no tag 99." });
      expect(await chores()).toEqual([]);
      const names = tools().map((x) => x.name);
      expect(names.filter((n) => n.includes("tag"))).toEqual(["list_tags"]);
    });
  });
});
