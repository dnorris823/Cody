// Who else is working on a chore right now, and where Join takes me.
// Kept apart from the component so the tests can check it without a browser.

import type { Chore, ChoreSession } from "../../shared/types.ts";

export interface Tidier {
  session: ChoreSession;
  /** Whole minutes since they started. */
  minutesIn: number;
  /**
   * Where Join goes. The join card when I have a due chore in their area,
   * "Just one" when I don't, and null when I'm already in their group.
   */
  join: string | null;
}

const groupOf = (s: ChoreSession) => s.joinedSessionId ?? s.id;

/** Everyone else's open sessions, oldest first, each with where Join goes. */
export function tidyingNow(
  sessions: readonly ChoreSession[],
  chores: readonly Chore[],
  meId: number,
  now = Date.now(),
): Tidier[] {
  const mine = sessions.find((s) => s.userId === meId);
  return sessions
    .filter((s) => s.userId !== meId)
    .map((session) => {
      const nearby = chores.some(
        (c) =>
          c.due &&
          c.effectiveAssigneeId === meId &&
          c.id !== session.choreId &&
          session.areaId !== null &&
          c.areaId === session.areaId,
      );
      const together = mine !== undefined && groupOf(mine) === groupOf(session);
      return {
        session,
        minutesIn: Math.max(0, Math.floor((now - Date.parse(session.startedAt)) / 60_000)),
        join: together ? null : nearby ? `/chores?join=${session.id}` : "/one",
      };
    });
}

/** "6 min in", or "just started" for the first minute. */
export function minutesInLabel(minutes: number): string {
  return minutes < 1 ? "just started" : `${minutes} min in`;
}
