// Chore sessions (issue 85): the push when someone starts a chore, and the job
// that closes sessions left open. The sessions themselves live in repo.ts.

import type { ChoreSession } from "../shared/types.ts";
import type { Db } from "./db.ts";
import { type Notifier, notifyUser } from "./push.ts";
import { expireSessions, getSession, getUser, listUsers, resolveSettings } from "./repo.ts";
import type { Job } from "./scheduler.ts";

function wantsStartNotices(db: Db, userId: number): boolean {
  const setting = resolveSettings(db, userId).find((s) => s.key === "notifyOnChoreStart");
  return setting?.effective === true;
}

/**
 * Tell everyone else that a session started, once each. The push opens the
 * chores page on the chore, with a way to join. Pushes for one group share a
 * tag, so a join replaces the first notice instead of stacking under it.
 */
export async function sessionStarted(
  db: Db,
  notifier: Notifier,
  session: ChoreSession,
): Promise<void> {
  const by = getUser(db, session.userId)?.name ?? "Someone";
  const first = session.joinedSessionId === null ? null : getSession(db, session.joinedSessionId);
  const title = first
    ? `${by} joined ${getUser(db, first.userId)?.name ?? "someone"}`
    : `${by} started a chore`;
  const groupId = first?.id ?? session.id;
  for (const user of listUsers(db)) {
    if (user.id === session.userId || !wantsStartNotices(db, user.id)) continue;
    await notifyUser(db, notifier, user.id, {
      title,
      body: `${session.choreTitle}. Join?`,
      url: `/chores?join=${session.id}`,
      tag: `session-${groupId}`,
    });
  }
}

/**
 * Close sessions open past the limit. Every tick, so none stays open long.
 * Reads already leave them out, so the 15-minute tick is never visible.
 */
export const expireSessionsJob: Job = {
  name: "expire-sessions",
  due: () => true,
  run: (ctx) => {
    expireSessions(ctx.db, ctx.now);
  },
};
