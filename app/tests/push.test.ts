import { beforeEach, describe, expect, it } from "vitest";
import type { Area, Chore } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

let t: ReturnType<typeof makeApp>;

const subscription = (name: string) => ({
  endpoint: `https://push.example.com/${name}`,
  keys: { p256dh: "p256dh-key", auth: "auth-key" },
});

beforeEach(() => {
  t = makeApp();
});

async function subscribe(user: typeof t.alex, name: string) {
  const res = await t.request(user, "/api/push/subscriptions", "POST", subscription(name));
  expect(res.status).toBe(204);
}

describe("push subscriptions", () => {
  it("hands out the public key", async () => {
    const body = await t.json<{ publicKey: string }>(t.request(t.alex, "/api/push/key"));
    expect(body.publicKey).toBe("test-public-key");
  });

  it("sends a test to every device the person turned on", async () => {
    await subscribe(t.alex, "alex-phone");
    await subscribe(t.alex, "alex-laptop");
    await subscribe(t.sam, "sam-phone");
    const body = await t.json<{ delivered: number }>(t.request(t.alex, "/api/push/test", "POST"));
    expect(body.delivered).toBe(2);
    expect(t.notifier.sent.map((s) => s.endpoint)).toEqual([
      "https://push.example.com/alex-phone",
      "https://push.example.com/alex-laptop",
    ]);
  });

  it("forgets a device the push service says is gone", async () => {
    await subscribe(t.alex, "old-phone");
    t.notifier.failWith.set("https://push.example.com/old-phone", 410);
    await t.request(t.alex, "/api/push/test", "POST");
    t.notifier.failWith.clear();
    const body = await t.json<{ delivered: number }>(t.request(t.alex, "/api/push/test", "POST"));
    expect(body.delivered).toBe(0);
  });

  it("stops sending after the device turns notifications off", async () => {
    await subscribe(t.alex, "alex-phone");
    await t.request(t.alex, "/api/push/subscriptions", "DELETE", {
      endpoint: "https://push.example.com/alex-phone",
    });
    const body = await t.json<{ delivered: number }>(t.request(t.alex, "/api/push/test", "POST"));
    expect(body.delivered).toBe(0);
  });

  it("rejects a malformed subscription", async () => {
    const res = await t.request(t.alex, "/api/push/subscriptions", "POST", { endpoint: "nope" });
    expect(res.status).toBe(400);
  });
});

describe("assignment notices", () => {
  beforeEach(async () => {
    await subscribe(t.alex, "alex-phone");
    await subscribe(t.sam, "sam-phone");
  });

  const sentTo = () => t.notifier.sent.map((s) => s.endpoint.split("/").pop());

  it("tells someone when another person gives them a chore", async () => {
    await t.request(t.alex, "/api/chores", "POST", {
      title: "Take out the recycling",
      areaId: null,
      assigneeId: t.sam.id,
      cadence: "weekly",
    });
    await t.settle();
    expect(sentTo()).toEqual(["sam-phone"]);
    expect(t.notifier.sent[0]?.message).toMatchObject({
      title: "Alex gave you a chore",
      body: "Take out the recycling",
    });
  });

  it("stays quiet when you give a chore to yourself", async () => {
    await t.request(t.alex, "/api/chores", "POST", {
      title: "Water the plants",
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "weekly",
    });
    await t.settle();
    expect(sentTo()).toEqual([]);
  });

  it("tells the new owner when an area changes hands", async () => {
    const area = await t.json<Area>(
      t.request(t.alex, "/api/areas", "POST", { name: "Kitchen", ownerId: t.alex.id }),
    );
    await t.request(t.alex, `/api/areas/${area.id}`, "PATCH", { ownerId: t.sam.id });
    await t.settle();
    expect(sentTo()).toEqual(["sam-phone"]);
    expect(t.notifier.sent[0]?.message.body).toBe("The Kitchen is yours now.");
  });

  it("tells the new assignee when a chore is reassigned, and only then", async () => {
    const chore = await t.json<Chore>(
      t.request(t.alex, "/api/chores", "POST", {
        title: "Mop",
        areaId: null,
        assigneeId: t.alex.id,
        cadence: "weekly",
      }),
    );
    await t.request(t.alex, `/api/chores/${chore.id}`, "PATCH", { title: "Mop the floors" });
    await t.request(t.alex, `/api/chores/${chore.id}`, "PATCH", { assigneeId: t.sam.id });
    await t.settle();
    expect(sentTo()).toEqual(["sam-phone"]);
  });

  it("respects a person turning assignment notices off", async () => {
    await t.request(t.sam, "/api/settings/notifyOnAssign", "PUT", { scope: "mine", value: false });
    await t.request(t.alex, "/api/chores", "POST", {
      title: "Vacuum",
      areaId: null,
      assigneeId: t.sam.id,
      cadence: "weekly",
    });
    await t.settle();
    expect(sentTo()).toEqual([]);
  });
});
