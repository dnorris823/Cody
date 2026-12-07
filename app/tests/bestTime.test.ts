import { beforeEach, describe, expect, it } from "vitest";
import * as repo from "../server/repo.ts";
import { bestTimes, formatDuration, newBest } from "../shared/bestTime.ts";
import type { BestTime, Chore, ChoreDone, ChoreSession, SessionOutcome } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const MIN = 60_000;
const ALEX = 1;
const SAM = 2;
const DISHES = 10;
const LAUNDRY = 11;

let nextId = 1;
function session(
  userId: number,
  choreId: number,
  durationMs: number,
  outcome: SessionOutcome = "done",
): ChoreSession {
  return {
    id: nextId++,
    choreId,
    choreTitle: "Invented chore",
    areaId: null,
    userId,
    joinedSessionId: null,
    startedAt: "2026-12-01T18:00:00.000Z",
    endedAt: "2026-12-01T18:10:00.000Z",
    outcome,
    durationMs,
  };
}

describe("bestTimes", () => {
  it("keeps the fastest done session per chore", () => {
    const sessions = [
      session(ALEX, DISHES, 6 * MIN),
      session(ALEX, DISHES, 4 * MIN),
      session(ALEX, LAUNDRY, 9 * MIN),
    ];
    expect(bestTimes(sessions, ALEX)).toEqual([
      { choreId: DISHES, durationMs: 4 * MIN },
      { choreId: LAUNDRY, durationMs: 9 * MIN },
    ]);
  });

  it("never counts stopped or expired sessions", () => {
    const sessions = [
      session(ALEX, DISHES, 1 * MIN, "stopped"),
      session(ALEX, DISHES, 2 * MIN, "expired"),
      session(ALEX, DISHES, 5 * MIN),
      session(ALEX, LAUNDRY, 3 * MIN, "stopped"),
    ];
    expect(bestTimes(sessions, ALEX)).toEqual([{ choreId: DISHES, durationMs: 5 * MIN }]);
  });

  it("counts only the person's own sessions", () => {
    const sessions = [session(SAM, DISHES, 2 * MIN), session(ALEX, DISHES, 5 * MIN)];
    expect(bestTimes(sessions, ALEX)).toEqual([{ choreId: DISHES, durationMs: 5 * MIN }]);
    expect(bestTimes(sessions, SAM)).toEqual([{ choreId: DISHES, durationMs: 2 * MIN }]);
  });

  it("is empty before anything is timed", () => {
    expect(bestTimes([], ALEX)).toEqual([]);
  });
});

describe("newBest", () => {
  it("announces a time that beats the person's best on that chore", () => {
    const earlier = session(ALEX, DISHES, 5 * MIN);
    const finished = session(ALEX, DISHES, 4 * MIN);
    expect(newBest([finished, earlier], finished)).toBe(4 * MIN);
  });

  it("does not call a first-ever session a new best", () => {
    const finished = session(ALEX, DISHES, 4 * MIN);
    expect(newBest([finished], finished)).toBeNull();
  });

  it("is silent on a slower time or a tie", () => {
    const earlier = session(ALEX, DISHES, 5 * MIN);
    expect(newBest([earlier], session(ALEX, DISHES, 6 * MIN))).toBeNull();
    expect(newBest([earlier], session(ALEX, DISHES, 5 * MIN))).toBeNull();
  });

  it("ignores stopped and expired sessions on both sides", () => {
    const quickStop = session(ALEX, DISHES, 1 * MIN, "stopped");
    const done = session(ALEX, DISHES, 5 * MIN);
    expect(newBest([quickStop, done], session(ALEX, DISHES, 4 * MIN))).toBe(4 * MIN);
    // Only stopped and expired before: the first done is the first-ever best.
    const expired = session(ALEX, DISHES, 9 * MIN, "expired");
    expect(newBest([quickStop, expired], session(ALEX, DISHES, 4 * MIN))).toBeNull();
    // A stopped session is never announced, however fast.
    expect(newBest([done], session(ALEX, DISHES, 1 * MIN, "stopped"))).toBeNull();
  });

  it("compares only with the same person on the same chore", () => {
    const samFaster = session(SAM, DISHES, 2 * MIN);
    const otherChore = session(ALEX, LAUNDRY, 1 * MIN);
    const earlier = session(ALEX, DISHES, 5 * MIN);
    expect(newBest([samFaster, otherChore, earlier], session(ALEX, DISHES, 4 * MIN))).toBe(
      4 * MIN,
    );
    expect(newBest([samFaster, otherChore], session(ALEX, DISHES, 4 * MIN))).toBeNull();
  });
});

describe("formatDuration", () => {
  it("reads like a stopwatch", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(3 * MIN + 41_000)).toBe("3:41");
    expect(formatDuration(3 * MIN + 41_999)).toBe("3:41");
    expect(formatDuration(62 * MIN + 5_000)).toBe("1:02:05");
  });
});

describe("best times through the app", () => {
  const tz = "America/Los_Angeles";
  let t: ReturnType<typeof makeApp>;

  beforeEach(() => {
    t = makeApp();
  });

  async function addChore(title: string): Promise<Chore> {
    return t.json<Chore>(
      t.request(t.alex, "/api/chores", "POST", {
        title,
        areaId: null,
        assigneeId: t.alex.id,
        cadence: "daily",
      }),
    );
  }

  /** Start the chore `minutes` ago as this person, then mark it done now. */
  async function timed(user: typeof t.alex, chore: Chore, minutes: number): Promise<ChoreDone> {
    const actor: repo.Actor = { userId: user.id, via: "app" };
    repo.startSession(t.db, actor, tz, chore.id, {}, new Date(Date.now() - minutes * MIN));
    return t.json<ChoreDone>(t.request(user, `/api/chores/${chore.id}/done`, "POST"));
  }

  it("announces a new best once, on the done that beats it", async () => {
    const dishes = await addChore("Load the dishwasher");
    expect((await timed(t.alex, dishes, 6)).newBestMs).toBeNull();
    expect((await timed(t.alex, dishes, 7)).newBestMs).toBeNull();
    const faster = await timed(t.alex, dishes, 4);
    expect(faster.newBestMs).toBeGreaterThanOrEqual(4 * MIN);
    expect(faster.newBestMs).toBeLessThan(5 * MIN);
    // Done again without a session: nothing timed, nothing announced.
    const untimed = await t.json<ChoreDone>(
      t.request(t.alex, `/api/chores/${dishes.id}/done`, "POST"),
    );
    expect(untimed.newBestMs).toBeNull();

    const bests = await t.json<BestTime[]>(t.request(t.alex, "/api/sessions/bests"));
    expect(bests).toEqual([{ choreId: dishes.id, durationMs: faster.newBestMs }]);
  });

  it("never counts a stopped session, and keeps bests per person", async () => {
    const dishes = await addChore("Load the dishwasher");
    await timed(t.alex, dishes, 6);
    const stopped = repo.startSession(
      t.db,
      { userId: t.alex.id, via: "app" },
      tz,
      dishes.id,
      {},
      new Date(Date.now() - 1 * MIN),
    );
    await t.request(t.alex, `/api/sessions/${stopped.id}/stop`, "POST");
    // Sam's first time is Sam's own, and faster than Alex's best.
    expect((await timed(t.sam, dishes, 2)).newBestMs).toBeNull();

    const alexBests = await t.json<BestTime[]>(t.request(t.alex, "/api/sessions/bests"));
    expect(alexBests).toHaveLength(1);
    expect(alexBests[0]?.durationMs).toBeGreaterThanOrEqual(6 * MIN);
    const samBests = await t.json<BestTime[]>(t.request(t.sam, "/api/sessions/bests"));
    expect(samBests[0]?.durationMs).toBeLessThan(3 * MIN);
  });
});
