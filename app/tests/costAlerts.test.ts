// The two notifications about the monthly limit. Invented runs only.

import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { recordRun } from "../server/chat.ts";
import { sendLimitAlerts } from "../server/costAlerts.ts";
import { type Db, MIGRATIONS, migrate } from "../server/db.ts";
import { saveSubscription } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import type { User } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
const NOON = "2026-12-10T20:00:00Z";
let t: ReturnType<typeof makeApp>;

const phone = (user: User) =>
  saveSubscription(t.db, user.id, {
    endpoint: `https://push.example/${user.name}`,
    keys: { p256dh: "x", auth: "y" },
  });
const spend = (costUsd: number, startedAt = "2026-12-05T20:00:00Z") =>
  recordRun(t.db, {
    userId: t.sam.id,
    kind: "chat",
    model: "claude-sonnet-5-5",
    startedAt,
    durationMs: 1,
    turns: 1,
    inputTokens: 1,
    outputTokens: 1,
    costUsd,
    outcome: "success",
    error: null,
  });
const tick = (at = NOON) => sendLimitAlerts(t.db, t.notifier, tz, new Date(at));
const sent = () => t.notifier.sent.map((s) => [s.endpoint.split("/").at(-1), s.message.title]);
const set = (user: User, value: boolean) =>
  repo.setSetting(
    t.db,
    { userId: user.id, via: "app" },
    { userId: user.id },
    "notifyOnLimit",
    value,
  );

beforeEach(() => {
  t = makeApp();
  phone(t.alex);
  phone(t.sam);
});

describe("the notifications about the limit", () => {
  it("come at 80% and at 100%, once each, however often Cody looks", async () => {
    spend(31);
    await tick();
    expect(sent()).toEqual([]);
    spend(1.5);
    await tick();
    await tick("2026-12-10T20:15:00Z");
    expect(sent()).toEqual([["Alex", "Cody is close to its limit for December"]]);
    expect(t.notifier.sent[0]?.message).toMatchObject({
      body: "$32.50 of $40. Cody keeps working.",
      url: "/costs",
    });
    spend(10);
    await tick();
    await tick("2026-12-20T20:00:00Z");
    expect(sent().slice(1)).toEqual([["Alex", "Cody has reached its limit for December"]]);
  });

  it("start again with the next month", async () => {
    spend(33);
    await tick();
    spend(33, "2027-01-02T20:00:00Z");
    await tick("2027-01-03T20:00:00Z");
    expect(sent().map(([, title]) => title)).toEqual([
      "Cody is close to its limit for December",
      "Cody is close to its limit for January",
    ]);
  });

  it("send only the second when Cody goes past both at once", async () => {
    spend(50);
    await tick();
    await tick();
    expect(sent()).toEqual([["Alex", "Cody has reached its limit for December"]]);
  });

  it("don't come again when the limit goes up", async () => {
    spend(33);
    await tick();
    repo.setSetting(t.db, { userId: 1, via: "app" }, { userId: null }, "monthlyLimit", 41);
    await tick();
    expect(sent()).toHaveLength(1);
  });

  it("wait for the morning", async () => {
    spend(33);
    await tick("2026-12-10T10:00:00Z"); // 2 a.m.
    await tick("2026-12-11T06:30:00Z"); // 10:30 p.m.
    expect(sent()).toEqual([]);
    await tick("2026-12-11T16:00:00Z"); // 8 a.m.
    expect(sent()).toHaveLength(1);
  });

  it("wait for a phone to send to", async () => {
    t.db.exec("DELETE FROM push_subscriptions");
    spend(33);
    await tick();
    phone(t.alex);
    await tick();
    expect(sent()).toHaveLength(1);
  });
});

describe("who gets them", () => {
  it("is whoever was added first, and stays so when others join", async () => {
    spend(33);
    repo.createUser(t.db, { userId: null, via: "system" }, { name: "Kit", tailscaleLogin: "k@x" });
    await tick();
    expect(sent().map(([who]) => who)).toEqual(["Alex"]);
  });

  it("is each person's own switch", async () => {
    set(t.alex, false);
    set(t.sam, true);
    spend(33);
    await tick();
    expect(sent().map(([who]) => who)).toEqual(["Sam"]);
    expect(() =>
      repo.setSetting(t.db, { userId: 1, via: "app" }, { userId: null }, "notifyOnLimit", true),
    ).toThrow(TypeError);
  });
});

describe("the table that remembers them", () => {
  it("is added to a database that already has the weather page", () => {
    const at = (words: string) =>
      MIGRATIONS.findIndex((m) => typeof m === "string" && m.includes(words));
    const before = at("CREATE TABLE weather_places");
    expect(at("CREATE TABLE cost_alerts")).toBeGreaterThan(before);
    const db: Db = new DatabaseSync(":memory:");
    migrate(db, before + 1);
    const has = () => db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'cost_alerts'").get();
    expect(has()).toBeUndefined();
    migrate(db);
    expect(has()).toBeDefined();
  });
});
