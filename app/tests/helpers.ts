// A fresh app over an in-memory database, with invented people.
// No real family data in this repository.

import { createApp } from "../server/app.ts";
import type { Config } from "../server/config.ts";
import { type Db, openDb } from "../server/db.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import { EVERYTHING, type ListFilters, listed } from "../shared/listView.ts";
import type { Chore, User } from "../shared/types.ts";

export const testConfig: Config = {
  port: 0,
  dbPath: ":memory:",
  timezone: "America/Los_Angeles",
  dev: false,
  tickMinutes: 15,
  dataDir: "./data-test-unused",
  pushContact: "mailto:test@example.com",
  googleClient: null,
  github: null,
  anthropicApiKey: null,
  chatModel: "claude-sonnet-5-5",
  briefModel: "claude-sonnet-5-5",
  chatBudgets: {
    "claude-haiku-5-5": 0.1,
    "claude-sonnet-5-5": 0.25,
    "claude-sonnet-5-6": 0.25,
    "claude-opus-5-5": 0.75,
    "claude-opus-5-6": 0.75,
  },
};

/** Turn points and perks on for these people. They start off, and points add up either way. */
export function showPoints(db: Db, ...people: User[]): void {
  for (const { id } of people) {
    db.prepare("INSERT INTO settings (scope, key, value) VALUES (?, 'showPoints', 'true')").run(
      `user:${id}`,
    );
  }
}

export function makeApp() {
  const db: Db = openDb(":memory:");
  const system: repo.Actor = { userId: null, via: "system" };
  const alex = repo.createUser(db, system, { name: "Alex", tailscaleLogin: "alex@example.com" });
  const sam = repo.createUser(db, system, { name: "Sam", tailscaleLogin: "sam@example.com" });
  const notifier = memoryNotifier();
  const app = createApp(db, testConfig, notifier);

  const request = (user: User | null, path: string, method = "GET", body?: unknown) =>
    app.request(path, {
      method,
      headers: {
        ...(user ? { "tailscale-user-login": user.tailscaleLogin ?? "" } : {}),
        "content-type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  const json = async <T>(res: Response | Promise<Response>): Promise<T> =>
    (await (await res).json()) as T;

  /** Notifications are sent after the response. Let them finish. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  return { db, app, alex, sam, notifier, request, json, settle };
}

/** The titles that are due now and this person's, in the order `listChores` gives them. */
export const dueFor = (db: Db, user: Pick<User, "id">, timezone: string, at = new Date()) =>
  repo
    .listChores(db, timezone, user.id, at)
    .filter((c) => c.due && c.effectiveAssigneeId === user.id)
    .map((c) => c.title);

/** The titles on the List page with some filters, on `today`. */
export const onList = (
  chores: readonly Chore[],
  filters: Partial<ListFilters>,
  today: string,
  meId = 1,
): string[] =>
  listed(chores, { ...EVERYTHING, ...filters }, "", {
    today,
    meId,
    areaName: () => undefined,
    personName: () => undefined,
    asking: new Set(),
    doneToday: () => false,
  }).map((c) => c.title);
