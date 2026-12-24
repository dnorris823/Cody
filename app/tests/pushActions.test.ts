// Acting on a chore notification without opening the app (issue 105).

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import { openDb } from "../server/db.ts";
import { nudgeMessage } from "../server/evening.ts";
import { LATER_MS, laterJob, sendDueLater } from "../server/later.ts";
import { memoryNotifier, type PushMessage } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import { tick } from "../server/scheduler.ts";
import type { Area, Chore } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

let t: ReturnType<typeof makeApp>;

beforeEach(async () => {
  t = makeApp();
  await t.request(t.alex, "/api/push/subscriptions", "POST", {
    endpoint: "https://push.example.com/alex-phone",
    keys: { p256dh: "p256dh-key", auth: "auth-key" },
  });
});

/** Sam gives Alex a chore, which sends Alex a chore push. */
async function choreForAlex(title = "Take out the recycling"): Promise<Chore> {
  const chore = await t.json<Chore>(
    t.request(t.sam, "/api/chores", "POST", {
      title,
      areaId: null,
      assigneeId: t.alex.id,
      cadence: "weekly",
    }),
  );
  await t.settle();
  return chore;
}

const lastPush = (): PushMessage => {
  const message = t.notifier.sent.at(-1)?.message;
  if (!message) throw new Error("Nothing was sent");
  return message;
};

/** What the service worker sends back when Later is tapped. */
const shown = (m: PushMessage) => ({ title: m.title, body: m.body, tag: m.tag });

const inAnHour = (from = new Date()) => new Date(from.getTime() + LATER_MS + 1000);

describe("chore notifications", () => {
  it("get Start and Later buttons, and a tap opens the chore", async () => {
    const chore = await choreForAlex();
    expect(lastPush()).toMatchObject({
      choreId: chore.id,
      url: `/#chore-${chore.id}`,
      tag: "/list",
      actions: [
        {
          action: "start",
          title: "Start",
          post: `/api/chores/${chore.id}/start`,
          open: `/one?chore=${chore.id}`,
        },
        { action: "later", title: "Later", post: `/api/chores/${chore.id}/later` },
      ],
    });
  });

  it("leave pushes that are not about one chore without buttons", async () => {
    const area = await t.json<Area>(
      t.request(t.sam, "/api/areas", "POST", { name: "Garage", ownerId: t.sam.id }),
    );
    await t.request(t.sam, `/api/areas/${area.id}`, "PATCH", { ownerId: t.alex.id });
    await t.settle();
    expect(lastPush().actions).toBeUndefined();

    const two = [{ id: 1 }, { id: 2 }].map(
      (c) => ({ ...c, title: `Chore ${c.id}`, tags: [] as Chore["tags"] }) as Chore,
    );
    const today = "2027-04-13";
    expect(nudgeMessage({ today, left: two })?.actions).toBeUndefined();
    expect(nudgeMessage({ today, left: two.slice(0, 1) })).toMatchObject({
      choreId: 1,
      url: "/#chore-1",
    });
  });
});

describe("Start", () => {
  it("opens a session on the chore, then opens it on its own screen", async () => {
    const chore = await choreForAlex();
    const start = lastPush().actions?.find((a) => a.action === "start");
    expect(start?.open).toBe(`/one?chore=${chore.id}`);
    // The service worker POSTs the notification to the button's path.
    const res = await t.request(t.alex, start?.post ?? "", "POST", shown(lastPush()));
    expect(res.status).toBe(201);
    expect(repo.openSessionFor(t.db, t.alex.id)).toMatchObject({
      choreId: chore.id,
      userId: t.alex.id,
      endedAt: null,
    });
  });

  it("needs the login header like every other request", async () => {
    const chore = await choreForAlex();
    const res = await t.request(null, `/api/chores/${chore.id}/start`, "POST");
    expect(res.status).toBe(401);
  });
});

describe("Later", () => {
  async function tapLater(): Promise<{ chore: Chore; push: PushMessage }> {
    const chore = await choreForAlex();
    const push = lastPush();
    const later = push.actions?.find((a) => a.action === "later");
    const res = await t.request(t.alex, later?.post ?? "", "POST", shown(push));
    expect(res.status).toBe(204);
    t.notifier.sent.length = 0;
    return { chore, push };
  }

  it("sends the same push again once, after an hour", async () => {
    const { push } = await tapLater();
    const tapped = new Date();
    expect(await sendDueLater(t.db, t.notifier, new Date(tapped.getTime() + 59 * 60_000))).toBe(0);
    expect(await sendDueLater(t.db, t.notifier, inAnHour(tapped))).toBe(1);
    expect(t.notifier.sent).toHaveLength(1);
    // Same text and tag, with the buttons again.
    expect(lastPush()).toEqual(push);
    expect(await sendDueLater(t.db, t.notifier, inAnHour(inAnHour(tapped)))).toBe(0);
    expect(t.notifier.sent).toHaveLength(1);
  });

  it("doesn't keep the events' names", async () => {
    const chore = await choreForAlex("Dishes");
    await t.request(t.alex, `/api/chores/${chore.id}/later`, "POST", {
      title: "Tuesday",
      body: "8:00 Book club\nTonight, 10 min: Dishes.",
    });
    const row = t.db.prepare("SELECT message FROM push_later").get() as { message: string };
    expect(JSON.parse(row.message).body).toBe("Tonight, 10 min: Dishes.");
  });

  it("stays quiet if the chore is done before the hour is up", async () => {
    const { chore } = await tapLater();
    await t.request(t.sam, `/api/chores/${chore.id}/done`, "POST");
    expect(await sendDueLater(t.db, t.notifier, inAnHour())).toBe(0);
    expect(t.notifier.sent).toHaveLength(0);
  });

  it("stays quiet if the chore is removed before the hour is up", async () => {
    const { chore } = await tapLater();
    await t.request(t.sam, `/api/chores/${chore.id}`, "DELETE");
    expect(await sendDueLater(t.db, t.notifier, inAnHour())).toBe(0);
  });

  it("goes only to the person who tapped it", async () => {
    await t.request(t.sam, "/api/push/subscriptions", "POST", {
      endpoint: "https://push.example.com/sam-phone",
      keys: { p256dh: "p256dh-key", auth: "auth-key" },
    });
    await tapLater();
    await sendDueLater(t.db, t.notifier, inAnHour());
    expect(t.notifier.sent.map((s) => s.endpoint)).toEqual(["https://push.example.com/alex-phone"]);
  });

  it("refuses text the never-store guard catches", async () => {
    const chore = await choreForAlex();
    const res = await t.request(t.alex, `/api/chores/${chore.id}/later`, "POST", {
      title: "Reminder",
      body: "wifi password: hunter2",
    });
    expect(res.status).toBe(422);
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM push_later").get()).toEqual({ n: 0 });
  });

  it("refuses a chore that doesn't exist", async () => {
    const res = await t.request(t.alex, "/api/chores/999/later", "POST", {
      title: "Reminder",
      body: "Something",
    });
    expect(res.status).toBe(404);
  });
});

describe("a pending Later across a restart", () => {
  let dir: string;
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("is sent by the scheduler after the server comes back", async () => {
    dir = mkdtempSync(join(tmpdir(), "cody-later-"));
    const path = join(dir, "cody.db");
    const system: repo.Actor = { userId: null, via: "system" };

    // First run: someone taps Later, then the server stops.
    let db = openDb(path);
    const alex = repo.createUser(db, system, { name: "Alex", tailscaleLogin: "alex@example.com" });
    const chore = repo.createChore(db, system, testConfig.timezone, {
      title: "Sweep the porch",
      areaId: null,
      assigneeId: alex.id,
      cadence: "weekly",
    });
    const app = createApp(db, testConfig, memoryNotifier());
    const headers = {
      "tailscale-user-login": "alex@example.com",
      "content-type": "application/json",
    };
    await app.request("/api/push/subscriptions", {
      method: "POST",
      headers,
      body: JSON.stringify({
        endpoint: "https://push.example.com/alex-phone",
        keys: { p256dh: "p256dh-key", auth: "auth-key" },
      }),
    });
    const res = await app.request(`/api/chores/${chore.id}/later`, {
      method: "POST",
      headers,
      body: JSON.stringify({ title: "Sweep the porch", body: "Alex's turn", tag: "/chores" }),
    });
    expect(res.status).toBe(204);
    db.close();

    // Second run, with a new process: no timer survives, so the job sends it.
    db = openDb(path);
    const notifier = memoryNotifier();
    const ctx = (now: Date) => ({ db, now, timezone: testConfig.timezone });
    const jobs = [laterJob(db, notifier)];
    await tick(jobs, ctx(new Date())); // registers the job
    expect(await tick(jobs, ctx(new Date()))).toEqual(["push-later"]);
    expect(notifier.sent).toHaveLength(0);
    await tick(jobs, ctx(inAnHour()));
    expect(notifier.sent.map((s) => s.message)).toEqual([
      expect.objectContaining({ title: "Sweep the porch", body: "Alex's turn", choreId: chore.id }),
    ]);
    db.close();
  });
});
