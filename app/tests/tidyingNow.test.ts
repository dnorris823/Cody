// The "tidying now" card on the Summary and Family pages. Invented people and chores.

import { beforeEach, describe, expect, it } from "vitest";
import * as repo from "../server/repo.ts";
import type { Area, Chore, ChoreSession } from "../shared/types.ts";
import { minutesInLabel, tidyingNow } from "../src/lib/tidyingNow.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
const MIN = 60_000;
let t: ReturnType<typeof makeApp>;
let kitchen: Area;
let garage: Area;

beforeEach(async () => {
  t = makeApp();
  kitchen = await t.json<Area>(
    t.request(t.alex, "/api/areas", "POST", { name: "Kitchen", ownerId: t.alex.id }),
  );
  garage = await t.json<Area>(
    t.request(t.alex, "/api/areas", "POST", { name: "Garage", ownerId: t.sam.id }),
  );
});

async function addChore(title: string, areaId: number | null, assigneeId: number): Promise<Chore> {
  return t.json<Chore>(
    t.request(t.alex, "/api/chores", "POST", { title, areaId, assigneeId, cadence: "daily" }),
  );
}

const actor = (user: typeof t.alex): repo.Actor => ({ userId: user.id, via: "app" });
const ago = (ms: number) => new Date(Date.now() - ms);

/** What Alex's phone sees: the open sessions and the chores, through the API. */
async function seenByAlex() {
  const sessions = await t.json<ChoreSession[]>(t.request(t.alex, "/api/sessions"));
  const chores = await t.json<Chore[]>(t.request(t.alex, "/api/chores"));
  return tidyingNow(sessions, chores, t.alex.id);
}

describe("tidying now", () => {
  it("is empty when nobody is on a chore, so the card hides", async () => {
    await addChore("Wipe the counters", kitchen.id, t.alex.id);
    expect(await seenByAlex()).toEqual([]);
  });

  it("shows someone else's session with how long they've been at it", async () => {
    const counters = await addChore("Wipe the counters", kitchen.id, t.sam.id);
    repo.startSession(t.db, actor(t.sam), tz, counters.id, {}, ago(6 * MIN + 5_000));

    const [sam] = await seenByAlex();
    expect(sam?.session).toMatchObject({ userId: t.sam.id, choreTitle: "Wipe the counters" });
    expect(sam && minutesInLabel(sam.minutesIn)).toBe("6 min in");
  });

  it("leaves out my own session", async () => {
    const counters = await addChore("Wipe the counters", kitchen.id, t.alex.id);
    repo.startSession(t.db, actor(t.alex), tz, counters.id);
    expect(await seenByAlex()).toEqual([]);
  });

  it("joins through the join card when I have a due chore in their area", async () => {
    const counters = await addChore("Wipe the counters", kitchen.id, t.sam.id);
    await addChore("Empty the dishwasher", kitchen.id, t.alex.id);
    const sams = repo.startSession(t.db, actor(t.sam), tz, counters.id);

    expect((await seenByAlex())[0]?.join).toBe(`/chores?join=${sams.id}`);
  });

  it("opens Just one when my due chores are all in other areas", async () => {
    const counters = await addChore("Wipe the counters", kitchen.id, t.sam.id);
    await addChore("Sweep the garage", garage.id, t.alex.id);
    repo.startSession(t.db, actor(t.sam), tz, counters.id);

    expect((await seenByAlex())[0]?.join).toBe("/one");
  });

  it("opens Just one when their chore has no area", async () => {
    const counters = await addChore("Wipe the counters", null, t.sam.id);
    await addChore("Water the plants", null, t.alex.id);
    repo.startSession(t.db, actor(t.sam), tz, counters.id);

    expect((await seenByAlex())[0]?.join).toBe("/one");
  });

  it("offers no Join once I'm in their group", async () => {
    const counters = await addChore("Wipe the counters", kitchen.id, t.sam.id);
    const dishes = await addChore("Empty the dishwasher", kitchen.id, t.alex.id);
    const sams = repo.startSession(t.db, actor(t.sam), tz, counters.id);
    await t.request(t.alex, `/api/chores/${dishes.id}/start`, "POST", { joinSessionId: sams.id });

    const [sam] = await seenByAlex();
    expect(sam?.session.id).toBe(sams.id);
    expect(sam?.join).toBeNull();
  });

  it("drops a session once it passes the 2-hour limit", async () => {
    const counters = await addChore("Wipe the counters", kitchen.id, t.sam.id);
    repo.startSession(t.db, actor(t.sam), tz, counters.id, {}, ago(2 * 3_600_000 + MIN));
    expect(await seenByAlex()).toEqual([]);
  });

  it("drops a session once they stop", async () => {
    const counters = await addChore("Wipe the counters", kitchen.id, t.sam.id);
    const sams = repo.startSession(t.db, actor(t.sam), tz, counters.id);
    await t.request(t.sam, `/api/sessions/${sams.id}/stop`, "POST");
    expect(await seenByAlex()).toEqual([]);
  });

  it("says just started in the first minute", () => {
    expect(minutesInLabel(0)).toBe("just started");
    expect(minutesInLabel(1)).toBe("1 min in");
  });
});
