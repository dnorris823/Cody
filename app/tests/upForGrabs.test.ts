// Tasks nobody owns, and "I'll take it" (issue 198). Invented people, areas and
// tasks only.

import { beforeEach, describe, expect, it } from "vitest";
import { nudgeJobs, nudgeMessage } from "../server/evening.ts";
import { LATER_MS, sendDueLater } from "../server/later.ts";
import type { PushMessage } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import { tick } from "../server/scheduler.ts";
import { tonight } from "../shared/load.ts";
import { isUnowned, upForGrabs } from "../shared/tasks.ts";
import type { Chore, HistoryEntry, Summary, User } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
/** Midday in Los Angeles on a date. */
const on = (ymd: string) => new Date(`${ymd}T20:00:00Z`);
const system: repo.Actor = { userId: null, via: "system" };
/** Shows from March 10, due by March 20. The nudge names it from March 17. */
const DATES = { startsOn: "2026-03-10", dueOn: "2026-03-20" };

let t: ReturnType<typeof makeApp>;
beforeEach(() => {
  t = makeApp();
});

const add = (fields: Partial<repo.ChoreInput> = {}): Chore =>
  repo.createChore(t.db, system, tz, {
    title: "Book the pet sitter",
    areaId: null,
    assigneeId: null,
    cadence: "once",
    ...fields,
  });
const take = (user: User, id: number) => t.request(user, `/api/chores/${id}/take`, "POST");
const get = (id: number) => repo.getChore(t.db, id, tz, null);
const titles = (chores: Chore[]) => chores.map((c) => c.title);
const actor = (user: User): repo.Actor => ({ userId: user.id, via: "app" });

describe("a task nobody owns", () => {
  it("has no person, and no area or an area with no owner", () => {
    const garage = repo.createArea(t.db, system, { name: "Garage", ownerId: null });
    const kitchen = repo.createArea(t.db, system, { name: "Kitchen", ownerId: t.alex.id });
    expect(isUnowned(add())).toBe(true);
    expect(isUnowned(add({ areaId: garage.id }))).toBe(true);
    expect(isUnowned(add({ areaId: kitchen.id }))).toBe(false);
    expect(isUnowned(add({ areaId: garage.id, assigneeId: t.sam.id }))).toBe(false);
    // A repeating chore with no owner works as it did before.
    expect(isUnowned(add({ cadence: "daily" }))).toBe(false);
  });

  it("is up for grabs once it is ready, the soonest due first", () => {
    add({ title: "Renew the passports", dueOn: "2099-05-01" });
    add({ title: "Book the pet sitter", dueOn: "2099-04-01" });
    add({ title: "Pack the bags", startsOn: "2099-03-01" });
    add({ title: "Sweep the porch", cadence: "daily" });
    expect(titles(upForGrabs(repo.listChores(t.db, tz, null)))).toEqual([
      "Book the pet sitter",
      "Renew the passports",
    ]);
  });

  it("sits on nobody's plate on the Family page", () => {
    add();
    add({ title: "Sweep the porch", cadence: "daily" });
    add({ title: "Wash the car", assigneeId: t.sam.id });
    const plates = tonight(repo.listChores(t.db, tz, null), [t.alex.id, t.sam.id], () => false);
    expect(plates.map((p) => [p.userId, titles(p.due)])).toEqual([
      [t.alex.id, []],
      [t.sam.id, ["Wash the car"]],
      [null, ["Sweep the porch"]],
    ]);
  });
});

describe("Summary", () => {
  const seen = (user: User, ymd: string) => {
    const { dueForMe, upForGrabs: free } = repo.summary(t.db, user, tz, on(ymd));
    return { mine: titles(dueForMe), free: titles(free) };
  };

  it("shows the task to everyone from its first day, then only to who took it", () => {
    const { id } = add(DATES);
    const before = { mine: [], free: ["Book the pet sitter"] };
    expect(seen(t.alex, "2026-03-09")).toEqual({ mine: [], free: [] });
    expect(seen(t.alex, "2026-03-10")).toEqual(before);
    expect(seen(t.sam, "2026-03-10")).toEqual(before);

    repo.takeTask(t.db, actor(t.sam), tz, id);
    expect(seen(t.alex, "2026-03-10")).toEqual({ mine: [], free: [] });
    expect(seen(t.sam, "2026-03-10")).toEqual({ mine: ["Book the pet sitter"], free: [] });
  });

  it("drops a task that someone did without taking it", async () => {
    const { id } = add();
    await t.request(t.alex, `/api/chores/${id}/done`, "POST");
    const summary = await t.json<Summary>(t.request(t.sam, "/api/summary"));
    expect(summary.upForGrabs).toEqual([]);
  });
});

describe("I'll take it", () => {
  it("gives the task to the person, records it, and undo puts it back", async () => {
    const { id } = add({ ...DATES, firstStep: "Find the number" });
    const taken = await t.json<Chore>(take(t.sam, id));
    expect(taken).toMatchObject({ assigneeId: t.sam.id, effectiveAssigneeId: t.sam.id, ...DATES });

    const entry = repo.listHistory(t.db, 1)[0] as HistoryEntry;
    expect(entry).toMatchObject({
      actorId: t.sam.id,
      via: "app",
      summary: '"Book the pet sitter" moved to Sam',
    });
    await t.request(t.sam, `/api/history/${entry.id}/undo`, "POST");
    expect(isUnowned(get(id))).toBe(true);
    expect(get(id).firstStep).toBe("Find the number");
  });

  it("goes to the first of two people, and tells the second who has it", async () => {
    const { id } = add();
    const [first, second] = await Promise.all([take(t.alex, id), take(t.sam, id)]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(await t.json(second)).toEqual({ error: 'Alex already has "Book the pet sitter".' });
    expect(get(id).effectiveAssigneeId).toBe(t.alex.id);
    // Only the first one is in the history: the add, then one take.
    expect(repo.listHistory(t.db, 10, t.alex.id, { thing: { entity: "chore", id } })).toHaveLength(
      2,
    );
  });

  it("changes nothing when the same person taps twice", async () => {
    const { id } = add();
    await take(t.alex, id);
    const [latest] = repo.listHistory(t.db, 1);
    expect((await take(t.alex, id)).status).toBe(200);
    expect(repo.listHistory(t.db, 1)[0]?.id).toBe(latest?.id);
  });

  it("refuses a task that is done, belongs to an area's owner, or repeats", async () => {
    const kitchen = repo.createArea(t.db, system, { name: "Kitchen", ownerId: t.alex.id });
    const refusal = async (id: number) => {
      const res = await take(t.sam, id);
      return [res.status, (await t.json<{ error: string }>(res)).error];
    };
    const done = add({ title: "Buy stamps" });
    await t.request(t.alex, `/api/chores/${done.id}/done`, "POST");
    expect(await refusal(done.id)).toEqual([409, 'Alex already did "Buy stamps".']);
    const owned = add({ title: "Fix the cabinet door", areaId: kitchen.id });
    expect(await refusal(owned.id)).toEqual([409, 'Alex already has "Fix the cabinet door".']);
    const daily = add({ title: "Sweep the porch", cadence: "daily" });
    expect((await refusal(daily.id))[0]).toBe(409);
    expect((await take(t.sam, 999)).status).toBe(404);
    expect(get(daily.id).assigneeId).toBeNull();
  });
});

describe("the evening nudge", () => {
  const PHONE = { alex: "https://push.example.com/alex", sam: "https://push.example.com/sam" };
  beforeEach(async () => {
    for (const user of [t.alex, t.sam]) {
      await t.request(user, "/api/push/subscriptions", "POST", {
        endpoint: `https://push.example.com/${user.name.toLowerCase()}`,
        keys: { p256dh: "k", auth: "a" },
      });
    }
  });

  /** What each phone gets at 8:15 p.m. on a March evening. */
  async function nudges(day: number) {
    const jobs = nudgeJobs(t.db, t.notifier, tz);
    const date = (d: number) => `2026-03-${String(d).padStart(2, "0")}`;
    t.notifier.sent.length = 0;
    t.db.exec("DELETE FROM job_runs");
    await tick(jobs, { db: t.db, now: new Date(`${date(day)}T19:00:00Z`), timezone: tz });
    await tick(jobs, { db: t.db, now: new Date(`${date(day + 1)}T03:15:00Z`), timezone: tz });
    const to = (endpoint: string) =>
      t.notifier.sent.filter((s) => s.endpoint === endpoint).map((s) => s.message);
    return { alex: to(PHONE.alex), sam: to(PHONE.sam) };
  }

  it("tells everyone from 3 days before the due day, then only who took it", async () => {
    const { id } = add(DATES);
    expect(await nudges(16)).toEqual({ alex: [], sam: [] });

    const free = { title: "Up for grabs", body: 'Nobody has "Book the pet sitter" yet.' };
    expect(await nudges(17)).toMatchObject({ alex: [free], sam: [free] });

    await take(t.alex, id);
    expect(await nudges(18)).toMatchObject({
      alex: [{ title: "One thing tonight", body: "Book the pet sitter." }],
      sam: [],
    });
  });

  it("follows each person's own days of warning", async () => {
    add(DATES);
    await t.request(t.sam, "/api/settings/taskNudgeDays", "PUT", { scope: "mine", value: 5 });
    const { alex, sam } = await nudges(15);
    expect([alex.length, sam.length]).toEqual([0, 1]);
  });

  it("puts tasks nobody has after the person's own, and before the first step", () => {
    const dishes = add({ title: "Dishes", assigneeId: t.alex.id, firstStep: "Open the door." });
    const free = ["Book the pet sitter", "Renew the passports"].map((title) => add({ title }));
    expect(nudgeMessage([dishes], free)).toEqual({
      title: "One thing tonight",
      body: 'Dishes. Nobody has "Book the pet sitter" and "Renew the passports" yet. Start with: open the door.',
      url: "/",
      tag: "nudge",
    });
    const five = ["A", "B", "C", "D", "E"].map((title) => add({ title }));
    expect(nudgeMessage([], five)).toEqual({
      title: "Up for grabs",
      body: 'Nobody has "A", "B", "C" and 2 more yet.',
      url: "/",
      tag: "nudge",
    });
  });

  it("offers I'll take it when one such task is all there is", () => {
    const task = add();
    expect(nudgeMessage([], [task])).toMatchObject({
      url: "/",
      actions: [
        {
          action: "take",
          title: "I'll take it",
          post: `/api/chores/${task.id}/take`,
          open: "/",
        },
        { action: "later", title: "Later", post: `/api/chores/${task.id}/later` },
      ],
    });
  });

  it("comes back an hour after Later, unless someone took the task", async () => {
    const soon = () => new Date(Date.now() + LATER_MS + 1000);
    const task = add();
    const { title, body, tag } = nudgeMessage([], [task]) as PushMessage;
    const later = () =>
      t.request(t.alex, `/api/chores/${task.id}/later`, "POST", { title, body, tag });

    expect((await later()).status).toBe(204);
    expect(await sendDueLater(t.db, t.notifier, soon())).toBe(1);
    expect(t.notifier.sent.at(-1)?.message.actions?.[0]?.action).toBe("take");

    await later();
    await take(t.sam, task.id);
    expect(await sendDueLater(t.db, t.notifier, soon())).toBe(0);
  });
});
