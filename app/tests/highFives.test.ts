import { beforeEach, describe, expect, it } from "vitest";
import * as repo from "../server/repo.ts";
import type { Chore, HighFive, HistoryEntry, User } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
let t: ReturnType<typeof makeApp>;

beforeEach(() => {
  t = makeApp();
});

async function subscribe(user: User, endpoint: string) {
  await t.request(user, "/api/push/subscriptions", "POST", {
    endpoint,
    keys: { p256dh: "key", auth: "auth" },
  });
}

/** Alex does the dishes. Returns the completion's id. */
async function alexDoesDishes(): Promise<number> {
  const chore = await t.json<Chore>(
    t.request(t.alex, "/api/chores", "POST", {
      title: "Do the dishes",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "daily",
    }),
  );
  await t.request(t.alex, `/api/chores/${chore.id}/done`, "POST");
  const entry = repo.listHistory(t.db).find((h) => h.action === "complete");
  return entry?.highFives?.completionId as number;
}

const history = (user: User) => t.json<HistoryEntry[]>(t.request(user, "/api/history"));
const completionEntry = async (user: User) =>
  (await history(user)).find((h) => h.action === "complete") as HistoryEntry;
const highFive = (user: User, completionId: number) =>
  t.request(user, `/api/completions/${completionId}/high-five`, "POST");
const rows = () => (t.db.prepare("SELECT COUNT(*) AS n FROM high_fives").get() as { n: number }).n;

describe("high fives", () => {
  it("sends the person who did the chore one push, and records it", async () => {
    await subscribe(t.alex, "https://push.example/alex");
    await subscribe(t.sam, "https://push.example/sam");
    const completionId = await alexDoesDishes();

    const res = await highFive(t.sam, completionId);
    expect(res.status).toBe(201);
    expect(((await res.json()) as HighFive).fromUserId).toBe(t.sam.id);
    await t.settle();

    expect(t.notifier.sent).toHaveLength(1);
    expect(t.notifier.sent[0]?.endpoint).toBe("https://push.example/alex");
    expect(t.notifier.sent[0]?.message.body).toBe('Sam high-fived you for "Do the dishes".');

    const [latest] = await history(t.sam);
    expect(latest?.summary).toBe('Sam high-fived Alex for "Do the dishes"');
    expect(latest?.highFives).toBeNull();
  });

  it("does nothing on a second high five from the same person", async () => {
    await subscribe(t.alex, "https://push.example/alex");
    const completionId = await alexDoesDishes();
    await highFive(t.sam, completionId);
    await t.settle();
    const entries = (await history(t.sam)).length;

    const again = await highFive(t.sam, completionId);
    expect(again.status).toBe(200);
    await t.settle();

    expect(t.notifier.sent).toHaveLength(1);
    expect(rows()).toBe(1);
    expect(await history(t.sam)).toHaveLength(entries);
  });

  it("refuses a high five for your own chore", async () => {
    const completionId = await alexDoesDishes();
    const res = await highFive(t.alex, completionId);
    expect(res.status).toBe(409);
    expect(rows()).toBe(0);
  });

  it("answers 404 for a completion that doesn't exist", async () => {
    expect((await highFive(t.sam, 999)).status).toBe(404);
  });

  it("shows each reader the completion's high fives in history", async () => {
    const completionId = await alexDoesDishes();
    expect((await completionEntry(t.sam)).highFives).toEqual({
      completionId,
      doerId: t.alex.id,
      count: 0,
      fromMe: false,
    });

    await highFive(t.sam, completionId);
    expect((await completionEntry(t.sam)).highFives).toMatchObject({ count: 1, fromMe: true });
    expect((await completionEntry(t.alex)).highFives).toMatchObject({ count: 1, fromMe: false });
    // The summary page's recent list carries the same detail.
    const summary = await t.json<{ recent: HistoryEntry[] }>(t.request(t.sam, "/api/summary"));
    const recent = summary.recent.find((h) => h.action === "complete");
    expect(recent?.highFives).toMatchObject({ count: 1, fromMe: true });
  });

  it("goes away with the completion when it is undone", async () => {
    const completionId = await alexDoesDishes();
    await highFive(t.sam, completionId);
    const entry = await completionEntry(t.alex);

    const res = await t.request(t.alex, `/api/history/${entry.id}/undo`, "POST");
    expect(res.status).toBe(200);

    expect(rows()).toBe(0);
    expect((await completionEntry(t.alex)).highFives).toBeNull();
    expect(repo.highFivesThisWeek(t.db, t.alex.id, tz)).toBe(0);
    expect((await highFive(t.sam, completionId)).status).toBe(404);
  });

  it("sends no push to someone who turned it off, but still counts it", async () => {
    await subscribe(t.alex, "https://push.example/alex");
    await t.request(t.alex, "/api/settings/notifyOnHighFive", "PUT", {
      scope: "mine",
      value: false,
    });
    const completionId = await alexDoesDishes();

    expect((await highFive(t.sam, completionId)).status).toBe(201);
    await t.settle();

    expect(t.notifier.sent).toHaveLength(0);
    expect(rows()).toBe(1);
  });
});

describe("high fives this week", () => {
  it("counts the Monday-to-Sunday week in the family's timezone", async () => {
    const completionId = await alexDoesDishes();
    const sam: repo.Actor = { userId: t.sam.id, via: "app" };
    // A third person, so two high fives can land on one completion.
    const kim = repo.createUser(t.db, { userId: null, via: "system" }, { name: "Kim" });
    const kimActor: repo.Actor = { userId: kim.id, via: "app" };

    // Sunday 23:30 in Los Angeles is last week. Monday 00:30 is this week.
    repo.highFive(t.db, sam, completionId, new Date("2026-12-07T07:30:00Z"));
    repo.highFive(t.db, kimActor, completionId, new Date("2026-12-07T08:30:00Z"));

    const wednesday = new Date("2026-12-09T20:00:00Z");
    expect(repo.highFivesThisWeek(t.db, t.alex.id, tz, wednesday)).toBe(1);
    // Sam gave them, so Sam received none.
    expect(repo.highFivesThisWeek(t.db, t.sam.id, tz, wednesday)).toBe(0);
  });

  it("is on the Me page's endpoint", async () => {
    const completionId = await alexDoesDishes();
    await highFive(t.sam, completionId);
    const mine = await t.json<{ thisWeek: number }>(t.request(t.alex, "/api/me/high-fives"));
    expect(mine.thisWeek).toBe(1);
  });
});
