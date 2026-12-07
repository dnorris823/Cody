import { describe, expect, it } from "vitest";
import * as repo from "../server/repo.ts";
import type { Area, AreaWithHealth, Cadence } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

// Invented areas and chores. No real family data in this repository.
const tz = testConfig.timezone;
const DAY = 86_400_000;

function setup() {
  const t = makeApp();
  const actor: repo.Actor = { userId: t.alex.id, via: "app" };
  const area = (name: string): Area => repo.createArea(t.db, actor, { name, ownerId: t.alex.id });
  const chore = (title: string, areaId: number, cadence: Cadence) =>
    repo.createChore(t.db, actor, tz, { title, areaId, assigneeId: null, cadence, minimum: false });
  const done = (id: number) => repo.completeChore(t.db, actor, tz, id);
  const areas = async () => t.json<AreaWithHealth[]>(t.request(t.alex, "/api/areas"));
  return { ...t, area, chore, done, areas };
}

describe("area health", () => {
  it("is full when every repeating chore was done today", async () => {
    const t = setup();
    const kitchen = t.area("Kitchen");
    t.done(t.chore("Dishes", kitchen.id, "daily").id);
    t.done(t.chore("Mop", kitchen.id, "weekly").id);
    expect(await t.areas()).toEqual([{ ...kitchen, health: 1 }]);
  });

  it("averages the area's repeating chores and leaves one-time chores out", async () => {
    const t = setup();
    const kitchen = t.area("Kitchen");
    t.done(t.chore("Dishes", kitchen.id, "daily").id);
    // Never done, so due since it was added today: half fresh.
    t.chore("Mop", kitchen.id, "weekly");
    t.chore("Fix the drawer", kitchen.id, "once");
    const [area] = await t.areas();
    expect(area?.health).toBe(0.75);
  });

  it("is empty when every chore is one full interval late", () => {
    const t = setup();
    const kitchen = t.area("Kitchen");
    t.done(t.chore("Dishes", kitchen.id, "daily").id);
    t.done(t.chore("Mop", kitchen.id, "weekly").id);
    const twoWeeksOn = new Date(Date.now() + 14 * DAY);
    expect(repo.listAreasWithHealth(t.db, tz, twoWeeksOn)[0]?.health).toBe(0);
  });

  it("has no health for an area with no repeating chores", async () => {
    const t = setup();
    const garage = t.area("Garage");
    t.area("Porch");
    t.chore("Hang the shelf", garage.id, "once");
    const areas = await t.areas();
    expect(areas.map((a) => [a.name, a.health])).toEqual([
      ["Garage", null],
      ["Porch", null],
    ]);
  });

  it("leaves archived chores out", async () => {
    const t = setup();
    const kitchen = t.area("Kitchen");
    t.done(t.chore("Dishes", kitchen.id, "daily").id);
    const old = t.chore("Defrost the freezer", kitchen.id, "weekly");
    repo.archiveChore(t.db, { userId: t.alex.id, via: "app" }, tz, old.id);
    const [area] = await t.areas();
    expect(area?.health).toBe(1);
  });
});
