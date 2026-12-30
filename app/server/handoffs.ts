// Handoffs (issue 177): one person asks another to take one chore for one
// round. The other person takes it or passes. While a handoff is accepted,
// the chore's effectiveAssigneeId is the person who took it, so it shows on
// their Summary and in their evening reminder. Marking the chore done closes
// the handoff, in completeChore, and the chore goes back to its usual person.
//
// Each step writes a history entry. Each also has its own reverse (cancel,
// give back), so none of them is in isUndoable. `agreeHandoff` is the exception:
// two people settle it together in the Sunday reset, so undo takes it back.

import { isTask } from "../shared/tasks.ts";
import type { Chore, Handoff, HandoffState } from "../shared/types.ts";
import { type Db, transaction } from "./db.ts";
import { type Notifier, notifyUser, type PushMessage } from "./push.ts";
import {
  type Actor,
  getChore,
  getUser,
  NotFoundError,
  recordChange,
  resolveSettings,
} from "./repo.ts";

/** A step the person can't take, such as answering someone else's ask. */
export class HandoffError extends Error {
  override name = "HandoffError";
}

type Row = Record<string, unknown>;

const SELECT = `
  SELECT h.*, c.title AS chore_title FROM handoffs h JOIN chores c ON c.id = h.chore_id
`;

function toHandoff(row: Row): Handoff {
  return {
    id: row.id as number,
    choreId: row.chore_id as number,
    choreTitle: row.chore_title as string,
    fromId: (row.from_id as number | null) ?? null,
    toId: (row.to_id as number | null) ?? null,
    state: row.state as HandoffState,
    askedAt: row.asked_at as string,
  };
}

/** Any handoff, open or closed. The state says which. */
function getHandoff(db: Db, id: number): Handoff {
  const row = db.prepare(`${SELECT} WHERE h.id = ?`).get(id) as Row | undefined;
  if (!row) throw new NotFoundError(`No handoff ${id}`);
  return toHandoff(row);
}

const isOpen = (state: HandoffState) => state === "asked" || state === "accepted";

/** Open handoffs that involve this person, oldest first. */
export function listHandoffs(db: Db, userId: number): Handoff[] {
  const rows = db
    .prepare(
      `${SELECT} WHERE h.state IN ('asked', 'accepted') AND c.archived = 0
       AND (h.from_id = ? OR h.to_id = ?) ORDER BY h.asked_at, h.id`,
    )
    .all(userId, userId) as Row[];
  return rows.map(toHandoff);
}

const name = (db: Db, id: number | null) =>
  id === null ? "someone" : (getUser(db, id)?.name ?? "someone");

/**
 * Ask `toId` to take a chore for one round. Only the person who carries the
 * chore now can ask, and a chore has at most one open handoff.
 */
/** Somebody who has a copy of their own can't take this one too. */
function notTheirsToo(db: Db, chore: Chore, toId: number): void {
  if (chore.together?.people.includes(toId)) {
    throw new HandoffError(`${name(db, toId)} has "${chore.title}" too, and does their own.`);
  }
}

export function askHandoff(
  db: Db,
  actor: Actor,
  timezone: string,
  choreId: number,
  toId: number,
): Handoff {
  return transaction(db, () => {
    const chore = getChore(db, choreId, timezone, actor.userId);
    if (chore.handoff) {
      throw new HandoffError(
        chore.handoff.state === "asked"
          ? `${name(db, chore.handoff.toId)} hasn't answered about "${chore.title}" yet.`
          : `${name(db, chore.handoff.toId)} already has "${chore.title}" this round.`,
      );
    }
    if (actor.userId === null || chore.effectiveAssigneeId !== actor.userId) {
      throw new HandoffError(`Only the person doing "${chore.title}" can ask for a hand with it.`);
    }
    if (toId === actor.userId) throw new HandoffError("Ask someone other than yourself.");
    if (!getUser(db, toId)) throw new NotFoundError(`No person ${toId}`);
    notTheirsToo(db, chore, toId);

    const at = new Date().toISOString();
    const id = Number(
      db
        .prepare(
          "INSERT INTO handoffs (chore_id, from_id, to_id, state, asked_at) VALUES (?, ?, ?, 'asked', ?)",
        )
        .run(choreId, actor.userId, toId, at).lastInsertRowid,
    );
    const handoff = getHandoff(db, id);
    recordChange(
      db,
      actor,
      {
        entity: "handoff",
        entityId: id,
        action: "ask",
        summary: `${name(db, actor.userId)} asked ${name(db, toId)} to take "${chore.title}"`,
      },
      null,
      handoff,
    );
    return handoff;
  });
}

/** Move an open handoff to `next`, after checking who may. */
function step(
  db: Db,
  actor: Actor,
  id: number,
  rule: { from: "asked" | "accepted"; by: "from" | "to"; next: HandoffState },
  summary: (h: Handoff) => string,
): Handoff {
  return transaction(db, () => {
    const before = getHandoff(db, id);
    if (before.state !== rule.from) {
      throw new HandoffError(
        !isOpen(before.state)
          ? `That ask about "${before.choreTitle}" is already over.`
          : `That ask about "${before.choreTitle}" has moved on.`,
      );
    }
    const who = rule.by === "from" ? before.fromId : before.toId;
    if (actor.userId === null || actor.userId !== who) {
      throw new HandoffError(`Only ${name(db, who)} can do that.`);
    }
    const at = new Date().toISOString();
    const closes = rule.next !== "accepted";
    db.prepare(
      `UPDATE handoffs SET state = ?,
         answered_at = COALESCE(answered_at, CASE WHEN ? THEN ? END),
         closed_at = CASE WHEN ? THEN ? ELSE closed_at END
       WHERE id = ?`,
    ).run(rule.next, rule.from === "asked" ? 1 : 0, at, closes ? 1 : 0, at, id);
    const after = getHandoff(db, id);
    recordChange(
      db,
      actor,
      { entity: "handoff", entityId: id, action: rule.next, summary: summary(after) },
      before,
      after,
    );
    return after;
  });
}

export const acceptHandoff = (db: Db, actor: Actor, id: number) =>
  step(
    db,
    actor,
    id,
    { from: "asked", by: "to", next: "accepted" },
    (h) => `${name(db, h.toId)} took "${h.choreTitle}" for ${name(db, h.fromId)}`,
  );

export const declineHandoff = (db: Db, actor: Actor, id: number) =>
  step(
    db,
    actor,
    id,
    { from: "asked", by: "to", next: "declined" },
    (h) => `${name(db, h.toId)} couldn't take "${h.choreTitle}" this time`,
  );

export const cancelHandoff = (db: Db, actor: Actor, id: number) =>
  step(
    db,
    actor,
    id,
    { from: "asked", by: "from", next: "cancelled" },
    (h) => `${name(db, h.fromId)} took back the ask about "${h.choreTitle}"`,
  );

export const giveBackHandoff = (db: Db, actor: Actor, id: number) =>
  step(
    db,
    actor,
    id,
    { from: "accepted", by: "to", next: "returned" },
    (h) => `${name(db, h.toId)} gave "${h.choreTitle}" back to ${name(db, h.fromId)}`,
  );

/**
 * Give a repeating chore to `toId` for one round, when both people have agreed
 * already (issue 110). Nobody has to ask or answer.
 */
export function agreeHandoff(
  db: Db,
  actor: Actor,
  timezone: string,
  choreId: number,
  toId: number,
): Handoff {
  return transaction(db, () => {
    const chore = getChore(db, choreId, timezone, actor.userId);
    if (isTask(chore)) throw new HandoffError(`"${chore.title}" is a task, so it has one round.`);
    notTheirsToo(db, chore, toId);
    if (chore.handoff) {
      throw new HandoffError(`"${chore.title}" is already with someone for this round.`);
    }
    if (!getUser(db, toId)) throw new NotFoundError(`No person ${toId}`);
    if (chore.effectiveAssigneeId === toId) {
      throw new HandoffError(`${name(db, toId)} does "${chore.title}" already.`);
    }
    const at = new Date().toISOString();
    const id = Number(
      db
        .prepare(
          `INSERT INTO handoffs (chore_id, from_id, to_id, state, asked_at, answered_at)
           VALUES (?, ?, ?, 'accepted', ?, ?)`,
        )
        .run(choreId, chore.effectiveAssigneeId, toId, at, at).lastInsertRowid,
    );
    const handoff = getHandoff(db, id);
    recordChange(
      db,
      actor,
      {
        entity: "handoff",
        entityId: id,
        action: "agree",
        summary: `${name(db, toId)} does "${chore.title}" this time`,
      },
      null,
      handoff,
    );
    return handoff;
  });
}

/** Undo `agreeHandoff`. The chore goes back to its usual person. */
export function undoAgreedHandoff(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const before = getHandoff(db, id);
    if (before.state !== "accepted") {
      throw new HandoffError(`That round of "${before.choreTitle}" is already over.`);
    }
    db.prepare("UPDATE handoffs SET state = 'returned', closed_at = ? WHERE id = ?").run(
      new Date().toISOString(),
      id,
    );
    recordChange(
      db,
      actor,
      {
        entity: "handoff",
        entityId: id,
        action: "returned",
        summary: `"${before.choreTitle}" went back to ${name(db, before.fromId)}`,
      },
      before,
      getHandoff(db, id),
    );
  });
}

// ---------------------------------------------------------------- pushes

function wantsAssignmentNotices(db: Db, userId: number): boolean {
  const setting = resolveSettings(db, userId).find((s) => s.key === "notifyOnAssign");
  return setting?.effective === true;
}

async function tell(db: Db, notifier: Notifier, to: number | null, message: PushMessage) {
  if (to === null || !wantsAssignmentNotices(db, to)) return;
  await notifyUser(db, notifier, to, message);
}

/** The ask, with buttons to answer it from the notification. */
export function handoffAsked(db: Db, notifier: Notifier, h: Handoff): Promise<void> {
  return tell(db, notifier, h.toId, {
    title: `${name(db, h.fromId)} asks for a hand`,
    body: `Can you take "${h.choreTitle}" this time?`,
    url: "/",
    tag: `handoff-${h.id}`,
    actions: [
      { action: "accept", title: "Take it", post: `/api/handoffs/${h.id}/accept`, open: "/" },
      { action: "decline", title: "Not this time", post: `/api/handoffs/${h.id}/decline` },
    ],
  });
}

/** Tell the other person what changed. A cancel replaces the ask on their phone. */
export function handoffAnswered(db: Db, notifier: Notifier, h: Handoff): Promise<void> {
  const tag = `handoff-${h.id}`;
  switch (h.state) {
    case "accepted":
      return tell(db, notifier, h.fromId, {
        title: `${name(db, h.toId)} took "${h.choreTitle}"`,
        body: "It's off your list this round.",
        url: "/",
        tag,
      });
    case "declined":
      return tell(db, notifier, h.fromId, {
        title: `${name(db, h.toId)} can't take "${h.choreTitle}"`,
        body: "It's still yours. Maybe someone else can.",
        url: "/",
        tag,
      });
    case "returned":
      return tell(db, notifier, h.fromId, {
        title: `${name(db, h.toId)} gave back "${h.choreTitle}"`,
        body: "It's on your list again.",
        url: "/",
        tag,
      });
    case "cancelled":
      return tell(db, notifier, h.toId, {
        title: `${name(db, h.fromId)} doesn't need a hand now`,
        body: `"${h.choreTitle}" is covered.`,
        url: "/",
        tag,
      });
    default:
      return Promise.resolve();
  }
}
