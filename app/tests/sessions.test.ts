import { beforeEach, describe, expect, it } from "vitest";
import * as repo from "../server/repo.ts";
import { tick } from "../server/scheduler.ts";
import { expireSessionsJob } from "../server/sessions.ts";
import { undo } from "../server/undo.ts";
import type { Chore, ChoreSession } from "../shared/types.ts";
import { makeApp } from "./helpers.ts";

const tz = "America/Los_Angeles";
const MIN = 60_000;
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

async function subscribe(user: typeof t.alex, endpoint: string) {
  await t.request(user, "/api/push/subscriptions", "POST", {
    endpoint,
    keys: { p256dh: "key", auth: "auth" },
  });
}

const alexActor = (): repo.Actor => ({ userId: t.alex.id, via: "app" });
const samActor = (): repo.Actor => ({ userId: t.sam.id, via: "app" });
const ago = (ms: number) => new Date(Date.now() - ms);
const entriesFor = (id: number) =>
  repo.listHistory(t.db).filter((h) => h.entity === "session" && h.entityId === id);

describe("starting and stopping a chore", () => {
  it("opens a session on start and closes it as stopped, with history", async () => {
    const counters = await addChore("Wipe the counters");
    const res = await t.request(t.sam, `/api/chores/${counters.id}/start`, "POST");
    expect(res.status).toBe(201);
    const started = (await res.json()) as ChoreSession;
    expect(started).toMatchObject({
      choreId: counters.id,
      choreTitle: "Wipe the counters",
      userId: t.sam.id,
      joinedSessionId: null,
      endedAt: null,
      outcome: null,
    });
    expect(await t.json<ChoreSession[]>(t.request(t.alex, "/api/sessions"))).toHaveLength(1);

    const stopped = await t.json<ChoreSession>(
      t.request(t.sam, `/api/sessions/${started.id}/stop`, "POST"),
    );
    expect(stopped.outcome).toBe("stopped");
    expect(stopped.durationMs).toBeGreaterThanOrEqual(0);
    expect(await t.json<ChoreSession[]>(t.request(t.alex, "/api/sessions"))).toEqual([]);
    expect(entriesFor(started.id).map((h) => h.summary)).toEqual([
      'Sam stopped "Wipe the counters" after under a minute',
      'Sam started "Wipe the counters"',
    ]);
  });

  it("returns the open session when the same chore starts again", async () => {
    const counters = await addChore("Wipe the counters");
    const first = await t.json<ChoreSession>(
      t.request(t.sam, `/api/chores/${counters.id}/start`, "POST"),
    );
    const again = await t.json<ChoreSession>(
      t.request(t.sam, `/api/chores/${counters.id}/start`, "POST"),
    );
    expect(again.id).toBe(first.id);
    expect(entriesFor(first.id)).toHaveLength(1);
  });

  it("stops the open session when the person starts a different chore", async () => {
    const counters = await addChore("Wipe the counters");
    const floor = await addChore("Sweep the floor");
    const first = repo.startSession(t.db, samActor(), tz, counters.id);
    const second = repo.startSession(t.db, samActor(), tz, floor.id);
    expect(repo.getSession(t.db, first.id).outcome).toBe("stopped");
    expect(repo.openSessionFor(t.db, t.sam.id)?.id).toBe(second.id);
  });

  it("lets only the person doing it stop it", async () => {
    const counters = await addChore("Wipe the counters");
    const session = repo.startSession(t.db, samActor(), tz, counters.id);
    const res = await t.request(t.alex, `/api/sessions/${session.id}/stop`, "POST");
    expect(res.status).toBe(409);
    expect(repo.getSession(t.db, session.id).outcome).toBeNull();
  });
});

describe("finishing a chore", () => {
  it("closes the person's open session on that chore as done", async () => {
    const counters = await addChore("Wipe the counters");
    const session = repo.startSession(t.db, alexActor(), tz, counters.id, {}, ago(4 * MIN));
    await t.request(t.alex, `/api/chores/${counters.id}/done`, "POST");

    const done = repo.getSession(t.db, session.id);
    expect(done.outcome).toBe("done");
    expect(done.durationMs).toBeGreaterThanOrEqual(4 * MIN);
    expect(repo.listDoneSessions(t.db, { choreId: counters.id }).map((s) => s.id)).toEqual([
      session.id,
    ]);
    const completion = repo.listHistory(t.db).find((h) => h.action === "complete");
    expect(completion?.summary).toBe('Alex did "Wipe the counters" for 3 points');
  });

  it("leaves someone else's session, and a session on another chore, open", async () => {
    const counters = await addChore("Wipe the counters");
    const floor = await addChore("Sweep the floor");
    const sams = repo.startSession(t.db, samActor(), tz, counters.id);
    const alexs = repo.startSession(t.db, alexActor(), tz, floor.id);
    await t.request(t.alex, `/api/chores/${counters.id}/done`, "POST");
    expect(repo.getSession(t.db, sams.id).outcome).toBeNull();
    expect(repo.getSession(t.db, alexs.id).outcome).toBeNull();
  });

  it("takes the session back out of timing when the completion is undone", async () => {
    const counters = await addChore("Wipe the counters");
    const session = repo.startSession(t.db, alexActor(), tz, counters.id);
    repo.completeChore(t.db, alexActor(), tz, counters.id);
    const completion = repo.listHistory(t.db).find((h) => h.action === "complete");
    undo(t.db, alexActor(), tz, completion?.id ?? 0);
    expect(repo.getSession(t.db, session.id).outcome).toBe("stopped");
    expect(repo.listDoneSessions(t.db)).toEqual([]);
  });
});

describe("expiry", () => {
  it("hides a session past 2 hours, and the job closes it as expired", async () => {
    const counters = await addChore("Wipe the counters");
    const old = repo.startSession(t.db, samActor(), tz, counters.id, {}, ago(2 * 3_600_000 + MIN));
    expect(repo.listOpenSessions(t.db)).toEqual([]);

    const ctx = { db: t.db, now: new Date(), timezone: tz };
    await tick([expireSessionsJob], ctx); // registers the job
    expect(await tick([expireSessionsJob], ctx)).toEqual(["expire-sessions"]);

    const expired = repo.getSession(t.db, old.id);
    expect(expired.outcome).toBe("expired");
    expect(expired.durationMs).toBe(2 * 3_600_000);
    expect(entriesFor(old.id)[0]).toMatchObject({ action: "expire", actorId: null });
  });

  it("never counts an expired session as done", async () => {
    const counters = await addChore("Wipe the counters");
    const old = repo.startSession(t.db, alexActor(), tz, counters.id, {}, ago(3 * 3_600_000));
    await t.request(t.alex, `/api/chores/${counters.id}/done`, "POST");
    expect(repo.getSession(t.db, old.id).outcome).toBe("expired");
    expect(repo.listDoneSessions(t.db)).toEqual([]);
  });

  it("keeps a session under 2 hours open", async () => {
    const counters = await addChore("Wipe the counters");
    repo.startSession(t.db, samActor(), tz, counters.id, {}, ago(119 * MIN));
    expect(repo.expireSessions(t.db)).toBe(0);
    expect(repo.listOpenSessions(t.db)).toHaveLength(1);
  });
});

describe("joining", () => {
  it("opens a linked session on a chore the joiner picks", async () => {
    const counters = await addChore("Wipe the counters");
    const floor = await addChore("Sweep the floor");
    const sams = repo.startSession(t.db, samActor(), tz, counters.id);
    const res = await t.request(t.alex, `/api/chores/${floor.id}/start`, "POST", {
      joinSessionId: sams.id,
    });
    expect(res.status).toBe(201);
    const alexs = (await res.json()) as ChoreSession;
    expect(alexs).toMatchObject({ choreId: floor.id, userId: t.alex.id, joinedSessionId: sams.id });
    expect(entriesFor(alexs.id)[0]?.summary).toBe('Alex joined Sam and started "Sweep the floor"');
  });

  it("links to the first session of the group", async () => {
    const counters = await addChore("Wipe the counters");
    const floor = await addChore("Sweep the floor");
    const third = repo.createUser(t.db, { userId: null, via: "system" }, { name: "Robin" });
    const sams = repo.startSession(t.db, samActor(), tz, counters.id);
    const alexs = repo.startSession(t.db, alexActor(), tz, floor.id, { joinSessionId: sams.id });
    const robins = repo.startSession(t.db, { userId: third.id, via: "app" }, tz, counters.id, {
      joinSessionId: alexs.id,
    });
    expect(robins.joinedSessionId).toBe(sams.id);
  });

  it("refuses a session that already finished", async () => {
    const counters = await addChore("Wipe the counters");
    const sams = repo.startSession(t.db, samActor(), tz, counters.id);
    repo.stopSession(t.db, samActor(), sams.id);
    const res = await t.request(t.alex, `/api/chores/${counters.id}/start`, "POST", {
      joinSessionId: sams.id,
    });
    expect(res.status).toBe(409);
    expect(repo.openSessionFor(t.db, t.alex.id)).toBeNull();
  });
});

describe("the start notice", () => {
  it("stays quiet unless the family turns it on", async () => {
    await subscribe(t.alex, "https://push.example/alex");
    const counters = await addChore("Wipe the counters");
    await t.request(t.sam, `/api/chores/${counters.id}/start`, "POST");
    await t.settle();
    expect(t.notifier.sent).toEqual([]);
  });

  describe("once the family turns it on", () => {
    beforeEach(async () => {
      await t.request(t.alex, "/api/settings/notifyOnChoreStart", "PUT", {
        scope: "family",
        value: true,
      });
    });

    it("tells everyone else once per start, and opens the chore", async () => {
      await subscribe(t.alex, "https://push.example/alex");
      await subscribe(t.sam, "https://push.example/sam");
      const counters = await addChore("Wipe the counters");
      const session = await t.json<ChoreSession>(
        t.request(t.sam, `/api/chores/${counters.id}/start`, "POST"),
      );
      await t.request(t.sam, `/api/chores/${counters.id}/start`, "POST");
      await t.settle();
      expect(t.notifier.sent).toEqual([
        {
          endpoint: "https://push.example/alex",
          message: {
            title: "Sam started a chore",
            body: "Wipe the counters. Join?",
            url: `/chores?join=${session.id}`,
            tag: `session-${session.id}`,
          },
        },
      ]);
    });

    it("says who joined whom", async () => {
      await subscribe(t.sam, "https://push.example/sam");
      const counters = await addChore("Wipe the counters");
      const sams = repo.startSession(t.db, samActor(), tz, counters.id);
      await t.request(t.alex, `/api/chores/${counters.id}/start`, "POST", {
        joinSessionId: sams.id,
      });
      await t.settle();
      expect(t.notifier.sent[0]?.message).toMatchObject({
        title: "Alex joined Sam",
        tag: `session-${sams.id}`,
      });
    });

    it("stays quiet for someone who turned it off", async () => {
      await subscribe(t.alex, "https://push.example/alex");
      await t.request(t.alex, "/api/settings/notifyOnChoreStart", "PUT", {
        scope: "mine",
        value: false,
      });
      const counters = await addChore("Wipe the counters");
      await t.request(t.sam, `/api/chores/${counters.id}/start`, "POST");
      await t.settle();
      expect(t.notifier.sent).toEqual([]);
    });
  });
});
