// A chore that several people do, each for themselves, and the description. Invented people only.

import { describe, expect, it } from "vitest";
import * as repo from "../server/repo.ts";
import type { Chore, HistoryEntry, Tonight, User } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

type T = ReturnType<typeof makeApp>;

const all = (t: T) => t.json<Chore[]>(t.request(t.alex, "/api/chores"));
const add = (t: T, body: Record<string, unknown> = {}) =>
  t.json<Chore>(
    t.request(t.alex, "/api/chores", "POST", {
      title: "Sign the form",
      areaId: null,
      assigneeId: null,
      assigneeIds: [t.alex.id, t.sam.id],
      cadence: "once",
      ...body,
    }),
  );
const patch = (t: T, id: number, body: Record<string, unknown>) =>
  t.request(t.alex, `/api/chores/${id}`, "PATCH", body);
const of = async (t: T, user: User) =>
  (await all(t)).find((c) => c.effectiveAssigneeId === user.id) as Chore;
const history = (t: T) => t.json<HistoryEntry[]>(t.request(t.alex, "/api/history?limit=50"));
const undoLast = async (t: T) => {
  const [last] = await history(t);
  const res = await t.request(t.alex, `/api/history/${last?.id}/undo`, "POST");
  expect(res.status).toBeLessThan(300);
};

describe("a chore for two people", () => {
  it("is on both lists, and one line in the history", async () => {
    const t = makeApp();
    const mine = await add(t);
    expect(mine.effectiveAssigneeId).toBe(t.alex.id);
    expect(mine.together?.people).toEqual([t.alex.id, t.sam.id]);
    expect(await all(t)).toHaveLength(2);
    for (const user of [t.alex, t.sam]) {
      const { list } = await t.json<Tonight>(t.request(user, "/api/tonight"));
      expect(list).toHaveLength(1);
    }
    expect((await history(t)).map((h) => h.summary)[0]).toBe(
      'Added "Sign the form" for Alex and Sam',
    );
    await undoLast(t);
    expect(await all(t)).toHaveLength(0);
  });

  it("is done for the person who ticks it, and open for the other", async () => {
    const t = makeApp();
    const mine = await add(t);
    await t.request(t.alex, `/api/chores/${mine.id}/done`, "POST");
    expect((await of(t, t.alex)).lastDoneBy).toBe(t.alex.id);
    expect((await of(t, t.sam)).due).toBe(true);
    expect((await of(t, t.sam)).lastDoneAt).toBeNull();
  });

  it("tells the other person, and not the one who made it", async () => {
    const t = makeApp();
    await t.request(t.sam, "/api/push/subscriptions", "POST", {
      endpoint: "https://push.example.com/sam",
      keys: { p256dh: "k", auth: "a" },
    });
    await add(t);
    await t.settle();
    expect(t.notifier.sent.map((s) => s.message.title)).toEqual(["Alex gave you a task"]);
  });

  it("is an ordinary chore for one person, and refuses somebody who isn't here", async () => {
    const t = makeApp();
    expect((await add(t, { assigneeIds: [t.sam.id] })).together).toBeNull();
    expect((await add(t, { assigneeIds: [] })).effectiveAssigneeId).toBeNull();
    const res = await t.request(t.alex, "/api/chores", "POST", {
      ...{ title: "X", areaId: null, assigneeId: null, cadence: "once" },
      assigneeIds: [t.alex.id, 99],
    });
    expect(res.status).toBe(404);
    expect(await all(t)).toHaveLength(2);
  });
});

describe("changing one", () => {
  it("changes the name, the day and the description for both, with one undo", async () => {
    const t = makeApp();
    const mine = await add(t);
    await patch(t, mine.id, {
      title: "Sign both forms",
      description: "Blue ink",
      dueOn: "2030-01-05",
    });
    for (const c of await all(t)) {
      expect(c).toMatchObject({
        title: "Sign both forms",
        description: "Blue ink",
        dueOn: "2030-01-05",
      });
    }
    await undoLast(t);
    for (const c of await all(t)) {
      expect(c).toMatchObject({ title: "Sign the form", description: null, dueOn: null });
    }
  });

  it("keeps what somebody did when another person comes on", async () => {
    const t = makeApp();
    const mine = await add(t, {
      assigneeIds: [t.alex.id],
      description: "Blue ink",
      dueOn: "2030-01-05",
    });
    await t.request(t.alex, `/api/chores/${mine.id}/steps`, "PUT", { steps: ["Find it", "Sign"] });
    await t.request(t.alex, `/api/chores/${mine.id}/done`, "POST");
    await patch(t, mine.id, { assigneeIds: [t.alex.id, t.sam.id] });
    expect((await of(t, t.alex)).lastDoneBy).toBe(t.alex.id);
    const theirs = await of(t, t.sam);
    expect(theirs).toMatchObject({
      lastDoneAt: null,
      description: "Blue ink",
      dueOn: "2030-01-05",
    });
    expect(theirs.steps.map((s) => s.text)).toEqual(["Find it", "Sign"]);
    expect((await history(t))[0]?.summary).toBe('"Sign the form" is for Alex and Sam now');
    await undoLast(t);
    expect(await all(t)).toHaveLength(1);
    expect((await all(t))[0]?.together).toBeNull();
  });

  it("leaves the copy of whoever stays, and undo brings the other back", async () => {
    const t = makeApp();
    const mine = await add(t);
    const theirs = await of(t, t.sam);
    const left = await t.json<Chore>(patch(t, mine.id, { assigneeId: t.sam.id }));
    expect(left.id).toBe(theirs.id);
    expect((await all(t)).map((c) => c.id)).toEqual([theirs.id]);
    await undoLast(t);
    expect((await of(t, t.alex)).together?.people).toEqual([t.alex.id, t.sam.id]);
  });

  it("can be put back together without a second copy for anybody", async () => {
    const t = makeApp();
    const mine = await add(t);
    await patch(t, mine.id, { assigneeIds: [t.alex.id] });
    await patch(t, mine.id, { assigneeIds: [t.alex.id, t.sam.id] });
    expect(await all(t)).toHaveLength(2);
    await patch(t, mine.id, { assigneeIds: [t.alex.id, t.sam.id] });
    expect(await all(t)).toHaveLength(2);
  });

  it("can take turns after that, as one chore", async () => {
    const t = makeApp();
    const mine = await add(t, { cadence: "daily" });
    await patch(t, mine.id, { whoDoes: "turns" });
    const [only, ...rest] = await all(t);
    expect(rest).toHaveLength(0);
    expect(only).toMatchObject({ whoDoes: "turns", together: null });
  });

  it("gives the area's owner a copy of their own when somebody joins them", async () => {
    const t = makeApp();
    const area = await t.json<{ id: number }>(
      t.request(t.alex, "/api/areas", "POST", { name: "Desk", ownerId: t.alex.id }),
    );
    const mine = await add(t, { areaId: area.id, assigneeIds: [] });
    await patch(t, mine.id, { assigneeIds: [t.alex.id, t.sam.id] });
    expect((await of(t, t.alex)).id).toBe(mine.id);
    expect(await all(t)).toHaveLength(2);
  });

  it("removes it for both, and brings it back for both", async () => {
    const t = makeApp();
    const mine = await add(t);
    await t.request(t.alex, `/api/chores/${mine.id}`, "DELETE");
    expect(await all(t)).toHaveLength(0);
    await undoLast(t);
    expect(await all(t)).toHaveLength(2);
  });

  it("gives both the same steps, and each their own ticks", async () => {
    const t = makeApp();
    const mine = await add(t);
    const { steps } = await t.json<Chore>(
      t.request(t.alex, `/api/chores/${mine.id}/steps`, "PUT", { steps: ["Find it", "Sign"] }),
    );
    await t.request(t.alex, `/api/chores/${mine.id}/steps/${steps[0]?.id}`, "PATCH", {
      done: true,
    });
    expect((await of(t, t.alex)).steps.map((s) => s.done)).toEqual([true, false]);
    expect((await of(t, t.sam)).steps.map((s) => s.done)).toEqual([false, false]);
  });
});

describe("with other chores and people", () => {
  it("holds up what waits for it until both are done", async () => {
    const t = makeApp();
    const mine = await add(t);
    const mail = await add(t, { title: "Mail the form", assigneeIds: [t.alex.id] });
    await t.request(t.alex, `/api/chores/${mail.id}/waits`, "POST", { waitsForId: mine.id });
    const waiting = async () => (await all(t)).find((c) => c.id === mail.id)?.waiting;
    await t.request(t.alex, `/api/chores/${mine.id}/done`, "POST");
    expect(await waiting()).toBe(true);
    await t.request(t.sam, `/api/chores/${(await of(t, t.sam)).id}/done`, "POST");
    expect(await waiting()).toBe(false);
    await t.request(t.alex, `/api/chores/${mail.id}/waits/${mine.id}`, "DELETE");
    expect((await all(t)).find((c) => c.id === mail.id)?.waitsFor).toEqual([]);
  });

  it("can't be handed to somebody who has one too", async () => {
    const t = makeApp();
    const mine = await add(t);
    const theirs = await of(t, t.sam);
    const ask = await t.request(t.alex, `/api/chores/${mine.id}/handoff`, "POST", {
      toId: t.sam.id,
    });
    expect(ask.status).toBeGreaterThanOrEqual(400);
    const take = await t.request(t.alex, `/api/tonight/chores/${theirs.id}/instead`, "POST");
    expect(take.status).toBeGreaterThanOrEqual(400);
    expect((await of(t, t.sam)).id).toBe(theirs.id);
  });
});

describe("the description", () => {
  it("keeps its lines, says so in the history, and comes back with undo", async () => {
    const t = makeApp();
    const { id } = await add(t, { assigneeIds: [], description: "  First line\n\nSecond line  " });
    const now = async () => (await all(t))[0]?.description;
    expect(await now()).toBe("First line\n\nSecond line");
    await patch(t, id, { description: "" });
    expect(await now()).toBeNull();
    expect((await history(t))[0]?.summary).toBe('"Sign the form" has no description now');
    await undoLast(t);
    expect(await now()).toBe("First line\n\nSecond line");
  });

  it("stays when something else changes", async () => {
    const t = makeApp();
    const { id } = await add(t, { assigneeIds: [], description: "Blue ink" });
    await patch(t, id, { title: "Sign it" });
    expect((await all(t))[0]?.description).toBe("Blue ink");
  });

  it("refuses a secret, when it is made and when it changes", async () => {
    const t = makeApp();
    const body = { title: "Pay", areaId: null, assigneeId: null, cadence: "once" };
    const secret = "card 4111 1111 1111 1111";
    const made = await t.request(t.alex, "/api/chores", "POST", { ...body, description: secret });
    expect(made.status).toBe(422);
    const { id } = await add(t);
    expect((await patch(t, id, { description: secret })).status).toBe(422);
    expect(JSON.stringify(repo.listHistory(t.db, 50))).not.toContain("4111");
  });
});
