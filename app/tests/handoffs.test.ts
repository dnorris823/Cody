// Handing one round of a chore to someone else (issue 177). Invented people
// and chores.

import { beforeEach, describe, expect, it } from "vitest";
import type { Chore, Handoff, HistoryEntry, Summary, User } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

let t: ReturnType<typeof makeApp>;
let dishes: Chore;

beforeEach(async () => {
  t = makeApp();
  dishes = await t.json<Chore>(
    t.request(t.alex, "/api/chores", "POST", {
      title: "Do the dishes",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "daily",
    }),
  );
});

const ask = (user: User, choreId: number, toId: number) =>
  t.request(user, `/api/chores/${choreId}/handoff`, "POST", { toId });
const act = (user: User, handoffId: number, step: string) =>
  t.request(user, `/api/handoffs/${handoffId}/${step}`, "POST", {});
const chore = async (user: User = t.alex) =>
  (await t.json<Chore[]>(t.request(user, "/api/chores"))).find((c) => c.id === dishes.id) as Chore;
const handoffs = (user: User) => t.json<Handoff[]>(t.request(user, "/api/handoffs"));
const latest = async () =>
  (await t.json<HistoryEntry[]>(t.request(t.alex, "/api/history")))[0] as HistoryEntry;

async function asked(): Promise<Handoff> {
  const res = await ask(t.alex, dishes.id, t.sam.id);
  expect(res.status).toBe(201);
  return (await res.json()) as Handoff;
}

async function subscribe(user: User, endpoint: string) {
  await t.request(user, "/api/push/subscriptions", "POST", {
    endpoint,
    keys: { p256dh: "key", auth: "auth" },
  });
}

describe("asking", () => {
  it("records the ask, and the chore stays with its usual person", async () => {
    const h = await asked();
    expect(h).toMatchObject({ fromId: t.alex.id, toId: t.sam.id, state: "asked" });
    const c = await chore();
    expect(c.effectiveAssigneeId).toBe(t.alex.id);
    expect(c.handoff).toEqual({ id: h.id, fromId: t.alex.id, toId: t.sam.id, state: "asked" });
    expect((await latest()).summary).toBe('Alex asked Sam to take "Do the dishes"');
    expect(await handoffs(t.sam)).toHaveLength(1);
    expect(await handoffs(t.alex)).toHaveLength(1);
  });

  it("lets only the person doing the chore ask", async () => {
    const res = await ask(t.sam, dishes.id, t.alex.id);
    expect(res.status).toBe(409);
  });

  it("refuses an ask to yourself", async () => {
    expect((await ask(t.alex, dishes.id, t.alex.id)).status).toBe(409);
  });

  it("refuses an ask to someone who doesn't exist", async () => {
    expect((await ask(t.alex, dishes.id, 999)).status).toBe(404);
  });

  it("allows one open handoff per chore", async () => {
    await asked();
    expect((await ask(t.alex, dishes.id, t.sam.id)).status).toBe(409);
  });

  it("sends the ask with buttons that post to the answer routes", async () => {
    await subscribe(t.sam, "https://push.example/sam");
    const h = await asked();
    await t.settle();
    expect(t.notifier.sent).toHaveLength(1);
    const message = t.notifier.sent[0]?.message;
    expect(message?.body).toBe('Can you take "Do the dishes" this time?');
    expect(message?.actions?.map((a) => a.post)).toEqual([
      `/api/handoffs/${h.id}/accept`,
      `/api/handoffs/${h.id}/decline`,
    ]);
  });

  it("sends nothing to someone who turned assignment notices off", async () => {
    await subscribe(t.sam, "https://push.example/sam");
    await t.request(t.sam, "/api/settings/notifyOnAssign", "PUT", { scope: "mine", value: false });
    await asked();
    await t.settle();
    expect(t.notifier.sent).toHaveLength(0);
  });
});

describe("answering", () => {
  it("moves the chore to the person who takes it", async () => {
    const h = await asked();
    const res = await act(t.sam, h.id, "accept");
    expect(res.status).toBe(200);
    expect(((await res.json()) as Handoff).state).toBe("accepted");
    const c = await chore(t.sam);
    expect(c.effectiveAssigneeId).toBe(t.sam.id);
    expect(c.assigneeId).toBe(t.alex.id);
    const samSummary = await t.json<Summary>(t.request(t.sam, "/api/summary"));
    expect(samSummary.dueForMe.map((d) => d.id)).toContain(dishes.id);
    const alexSummary = await t.json<Summary>(t.request(t.alex, "/api/summary"));
    expect(alexSummary.dueForMe.map((d) => d.id)).not.toContain(dishes.id);
    expect((await latest()).summary).toBe('Sam took "Do the dishes" for Alex');
  });

  it("tells the person who asked", async () => {
    await subscribe(t.alex, "https://push.example/alex");
    const h = await asked();
    await act(t.sam, h.id, "accept");
    await t.settle();
    expect(t.notifier.sent.map((s) => s.message.title)).toEqual(['Sam took "Do the dishes"']);
  });

  it("leaves the chore alone on a decline and closes the ask", async () => {
    const h = await asked();
    expect((await act(t.sam, h.id, "decline")).status).toBe(200);
    const c = await chore();
    expect(c.effectiveAssigneeId).toBe(t.alex.id);
    expect(c.handoff).toBeNull();
    expect(await handoffs(t.sam)).toHaveLength(0);
    expect((await latest()).summary).toBe('Sam couldn\'t take "Do the dishes" this time');
    // Closed, so Alex can ask again.
    expect((await ask(t.alex, dishes.id, t.sam.id)).status).toBe(201);
  });

  it("lets only the person asked answer", async () => {
    const h = await asked();
    expect((await act(t.alex, h.id, "accept")).status).toBe(409);
    expect((await act(t.alex, h.id, "decline")).status).toBe(409);
  });

  it("refuses a second answer", async () => {
    const h = await asked();
    await act(t.sam, h.id, "decline");
    expect((await act(t.sam, h.id, "accept")).status).toBe(409);
  });

  it("answers 404 for a handoff that doesn't exist", async () => {
    expect((await act(t.sam, 999, "accept")).status).toBe(404);
  });
});

describe("cancel and give back", () => {
  it("lets the person who asked cancel before an answer", async () => {
    const h = await asked();
    expect((await act(t.sam, h.id, "cancel")).status).toBe(409);
    expect((await act(t.alex, h.id, "cancel")).status).toBe(200);
    expect((await chore()).handoff).toBeNull();
    expect((await latest()).summary).toBe('Alex took back the ask about "Do the dishes"');
  });

  it("refuses a cancel once accepted", async () => {
    const h = await asked();
    await act(t.sam, h.id, "accept");
    expect((await act(t.alex, h.id, "cancel")).status).toBe(409);
  });

  it("lets the person who took it give it back", async () => {
    const h = await asked();
    await act(t.sam, h.id, "accept");
    expect((await act(t.alex, h.id, "give-back")).status).toBe(409);
    expect((await act(t.sam, h.id, "give-back")).status).toBe(200);
    const c = await chore();
    expect(c.effectiveAssigneeId).toBe(t.alex.id);
    expect(c.handoff).toBeNull();
    expect((await latest()).summary).toBe('Sam gave "Do the dishes" back to Alex');
  });
});

describe("done", () => {
  it("closes an accepted handoff, and the chore goes back", async () => {
    const h = await asked();
    await act(t.sam, h.id, "accept");
    expect((await t.request(t.sam, `/api/chores/${dishes.id}/done`, "POST")).status).toBe(200);
    const c = await chore();
    expect(c.handoff).toBeNull();
    expect(c.effectiveAssigneeId).toBe(t.alex.id);
    expect(await handoffs(t.sam)).toHaveLength(0);
    expect((await act(t.sam, h.id, "give-back")).status).toBe(409);
  });

  it("closes an unanswered ask when someone does the chore", async () => {
    const h = await asked();
    await t.request(t.alex, `/api/chores/${dishes.id}/done`, "POST");
    expect((await chore()).handoff).toBeNull();
    expect((await act(t.sam, h.id, "accept")).status).toBe(409);
  });

  it("reopens the handoff when the completion is undone", async () => {
    const h = await asked();
    await act(t.sam, h.id, "accept");
    await t.request(t.sam, `/api/chores/${dishes.id}/done`, "POST");
    const done = await latest();
    expect((await t.request(t.sam, `/api/history/${done.id}/undo`, "POST")).status).toBe(200);
    const c = await chore();
    expect(c.handoff?.state).toBe("accepted");
    expect(c.effectiveAssigneeId).toBe(t.sam.id);
  });

  it("pays the person who took it the on-time points", async () => {
    const h = await asked();
    await act(t.sam, h.id, "accept");
    const c = await chore(t.sam);
    expect(c.points.lines.map((l) => l.kind)).toContain("on_time");
  });
});
