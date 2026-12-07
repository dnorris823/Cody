// Racing your own best time on a chore (issue 100). Bests come from chore
// sessions that ended with done. Stopped and expired sessions never count.
// Bests are per person and per chore, so nobody races anyone else.

import type { BestTime, ChoreSession } from "./types.ts";

const counts = (s: ChoreSession, userId: number): s is ChoreSession & { durationMs: number } =>
  s.outcome === "done" && s.userId === userId && s.durationMs !== null;

/** The person's fastest done session on each chore they have timed. */
export function bestTimes(sessions: readonly ChoreSession[], userId: number): BestTime[] {
  const best = new Map<number, number>();
  for (const s of sessions) {
    if (!counts(s, userId)) continue;
    const current = best.get(s.choreId);
    if (current === undefined || s.durationMs < current) best.set(s.choreId, s.durationMs);
  }
  return [...best].map(([choreId, durationMs]) => ({ choreId, durationMs }));
}

/**
 * The time to announce as a new best, or null. `finished` must beat every
 * earlier done session by the same person on the same chore. A first-ever
 * session has nothing to beat, so it is not a new best. A tie is not one either.
 */
export function newBest(sessions: readonly ChoreSession[], finished: ChoreSession): number | null {
  if (!counts(finished, finished.userId)) return null;
  const earlier = sessions.filter((s) => s.id !== finished.id && s.choreId === finished.choreId);
  const previous = bestTimes(earlier, finished.userId)[0];
  if (previous === undefined) return null;
  return finished.durationMs < previous.durationMs ? finished.durationMs : null;
}

/** A stopwatch reading: "3:41", or "1:02:05" past an hour. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}
