import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import { type Db, openDb } from "../server/db.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import type { Area, Chore, HistoryEntry, Summary, User } from "../shared/types.ts";
import { testConfig } from "./helpers.ts";

// Invented people. No real family data in this repository.
let app: ReturnType<typeof createApp>;
let alex: User;
let sam: User;
let db: Db;

beforeEach(() => {
  db = openDb(":memory:");
  const system: repo.Actor = { userId: null, via: "system" };
  alex = repo.createUser(db, system, { name: "Alex", tailscaleLogin: "alex@example.com" });
  sam = repo.createUser(db, system, { name: "Sam", tailscaleLogin: "sam@example.com" });
  app = createApp(db, testConfig, memoryNotifier());
});

function as(user: User, method = "GET", body?: unknown): RequestInit {
  return {
    method,
    headers: {
      "tailscale-user-login": user.tailscaleLogin ?? "",
      "content-type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
}

async function json<T>(res: Response | Promise<Response>): Promise<T> {
  return (await (await res).json()) as T;
}

describe("identity", () => {
  it("rejects a request with no Tailscale login", async () => {
    const res = await app.request("/api/me");
    expect(res.status).toBe(401);
  });

  it("rejects a login Cody doesn't know", async () => {
    const res = await app.request("/api/me", {
      headers: { "tailscale-user-login": "x@example.com" },
    });
    expect(res.status).toBe(401);
  });

  it("ignores the dev header outside development", async () => {
    const res = await app.request("/api/me", { headers: { "x-cody-dev-user": String(sam.id) } });
    expect(res.status).toBe(401);
  });

  it("matches the Tailscale login to a person", async () => {
    const me = await json<User>(app.request("/api/me", as(sam)));
    expect(me.name).toBe("Sam");
  });
});

describe("chores by area", () => {
  it("gives an area's chores to its owner, and moves them when the owner changes", async () => {
    const kitchen = await json<Area>(
      app.request("/api/areas", as(alex, "POST", { name: "Kitchen", ownerId: alex.id })),
    );
    const chore = await json<Chore>(
      app.request(
        "/api/chores",
        as(alex, "POST", {
          title: "Dishes",
          areaId: kitchen.id,
          assigneeId: null,
          cadence: "daily",
        }),
      ),
    );
    expect(chore.effectiveAssigneeId).toBe(alex.id);

    await app.request(`/api/areas/${kitchen.id}`, as(alex, "PATCH", { ownerId: sam.id }));
    const chores = await json<Chore[]>(app.request("/api/chores", as(sam)));
    expect(chores).toMatchObject([{ title: "Dishes", effectiveAssigneeId: sam.id, due: true }]);
  });

  it("marks a chore done, and keeps no count of who did what", async () => {
    const chore = await json<Chore>(
      app.request(
        "/api/chores",
        as(alex, "POST", { title: "Bottles", areaId: null, assigneeId: alex.id, cadence: "daily" }),
      ),
    );
    const done = await json<Chore>(app.request(`/api/chores/${chore.id}/done`, as(alex, "POST")));
    expect(done.due).toBe(false);
    expect(done.lastDoneBy).toBe(alex.id);

    const summary = await json<Summary>(app.request("/api/summary", as(alex)));
    expect(summary).not.toHaveProperty("doneThisWeek");
  });

  it("refuses to store a secret and writes nothing", async () => {
    const res = await app.request(
      "/api/chores",
      as(alex, "POST", {
        title: "wifi password: hunter2",
        areaId: null,
        assigneeId: null,
        cadence: "once",
      }),
    );
    expect(res.status).toBe(422);
    const chores = await json<Chore[]>(app.request("/api/chores", as(alex)));
    expect(chores).toEqual([]);
  });

  it("rejects a malformed chore", async () => {
    const res = await app.request(
      "/api/chores",
      as(alex, "POST", { title: "", cadence: "hourly" }),
    );
    expect(res.status).toBe(400);
  });
});

describe("history", () => {
  it("records who did what", async () => {
    await app.request("/api/areas", as(sam, "POST", { name: "Laundry", ownerId: sam.id }));
    const history = await json<HistoryEntry[]>(app.request("/api/history", as(alex)));
    expect(history[0]).toMatchObject({
      actorId: sam.id,
      via: "app",
      entity: "area",
      action: "create",
    });
  });
});

describe("settings", () => {
  it("lets a person override the family default and clear it again", async () => {
    type S = Array<{ key: string; family: unknown; mine: unknown; effective: unknown }>;
    await app.request(
      "/api/settings/nudgeTime",
      as(alex, "PUT", { scope: "family", value: "20:30" }),
    );
    let mine = await json<S>(
      app.request("/api/settings/nudgeTime", as(sam, "PUT", { scope: "mine", value: "21:00" })),
    );
    expect(mine.find((s) => s.key === "nudgeTime")).toMatchObject({
      family: "20:30",
      effective: "21:00",
    });

    mine = await json<S>(
      app.request("/api/settings/nudgeTime", as(sam, "PUT", { scope: "mine", value: null })),
    );
    expect(mine.find((s) => s.key === "nudgeTime")).toMatchObject({
      mine: null,
      effective: "20:30",
    });
  });

  it("rejects a value of the wrong type", async () => {
    const res = await app.request(
      "/api/settings/notifyOnAssign",
      as(alex, "PUT", { scope: "family", value: "yes" }),
    );
    expect(res.status).toBe(400);
  });

  it("takes a choice from its list and rejects anything else", async () => {
    type S = Array<{ key: string; mine: unknown; effective: unknown }>;
    const bad = await app.request(
      "/api/settings/theme",
      as(sam, "PUT", { scope: "mine", value: "neon" }),
    );
    expect(bad.status).toBe(400);

    const mine = await json<S>(
      app.request("/api/settings/appearance", as(sam, "PUT", { scope: "mine", value: "dark" })),
    );
    expect(mine.find((s) => s.key === "appearance")).toMatchObject({ effective: "dark" });
    expect(mine.find((s) => s.key === "theme")).toMatchObject({
      mine: null,
      effective: "rainier",
    });
  });

  it("names a choice by its label in the history", async () => {
    await app.request("/api/settings/appearance", as(sam, "PUT", { scope: "mine", value: "dark" }));
    const rows = db.prepare("SELECT summary FROM history WHERE entity = 'setting'").all() as {
      summary: string;
    }[];
    expect(rows.at(-1)?.summary).toBe("Light or dark for Sam: Dark");
  });
});
