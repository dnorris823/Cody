// A Sunday reset that isn't finished, kept in this browser (issue 110). What people
// said lives here and nowhere else, so a reload loses nothing. It goes when they
// finish, when they start over, and after a day.

import type { ResetChange, ResetFields, ResetQuestion } from "../../shared/reset.ts";
import type { ChatChoice } from "../../shared/types.ts";
import { type PlanReview, startReview } from "./planReview.ts";

export const RESET_KEY = "cody-reset";
export const RESET_KEEP_MS = 24 * 3_600_000;

/** One proposed change as the person has it now. A plan opens in its own sheet. */
export interface ResetRow {
  key: number;
  keep: boolean;
  change: ResetChange;
  review: PlanReview | null;
}

/** A question with the answer so far. Undefined until they get to it, null once skipped. */
export interface AskedQuestion extends ResetQuestion {
  answer?: string | null;
}

export interface ResetSession {
  version: 1;
  userId: number;
  /** A random id, so a save that is sent twice counts once. */
  session: string;
  updatedAt: number;
  step: "talk" | "questions" | "changes";
  talk: string;
  heard: string[];
  /** Every question so far. The ones before `from` were asked in an earlier round. */
  questions: AskedQuestion[];
  from: number;
  /** How many times Cody has asked. */
  round: number;
  summary: string;
  rows: ResetRow[];
  /** The model picked for this session. Null for the person's usual one. */
  choice: ChatChoice | null;
}

export function newReset(userId: number, now = Date.now()): ResetSession {
  return {
    version: 1,
    userId,
    session: crypto.randomUUID(),
    updatedAt: now,
    step: "talk",
    talk: "",
    heard: [],
    questions: [],
    from: 0,
    round: 0,
    summary: "",
    rows: [],
    choice: null,
  };
}

/** Delete a session that is over a day old, whoever it belongs to. */
export function clearOldReset(now = Date.now()): void {
  readReset(0, now);
}

/** The session kept for this person, or null. An old one, or one that isn't theirs, goes. */
export function readReset(userId: number, now = Date.now()): ResetSession | null {
  try {
    const raw = localStorage.getItem(RESET_KEY);
    if (raw === null) return null;
    const kept = JSON.parse(raw) as Partial<ResetSession>;
    const fresh = now - (kept.updatedAt ?? 0) < RESET_KEEP_MS;
    if (kept.version === 1 && fresh) return kept.userId === userId ? (kept as ResetSession) : null;
  } catch {
    // Not something this version can read.
  }
  clearReset();
  return null;
}

export function writeReset(session: ResetSession, now = Date.now()): void {
  try {
    localStorage.setItem(RESET_KEY, JSON.stringify({ ...session, updatedAt: now }));
  } catch {
    // Private browsing. The session lasts until the page closes.
  }
}

export function clearReset(): void {
  try {
    localStorage.removeItem(RESET_KEY);
  } catch {
    // Nothing was kept.
  }
}

/** A session with something in it, so Summary can offer to go back to it. */
export const hasStarted = (session: ResetSession | null): boolean =>
  session !== null && session.talk.trim() !== "";

/**
 * Back to talking. A question nobody got to goes, because leaving it isn't the same
 * as skipping it. If that was the whole round, Cody may ask that round again.
 */
export function backToTalk(session: ResetSession): Partial<ResetSession> {
  const { questions, from, round, step } = session;
  const answered = questions.filter((q) => q.answer !== undefined);
  const wasted = step === "questions" && answered.length === from;
  return { step: "talk", questions: answered, round: wasted ? round - 1 : round };
}

/** The changes as rows. One that looks like something on the list starts unticked. */
export function rowsFor(changes: readonly ResetChange[]): ResetRow[] {
  return changes.map((change, key) => ({
    key,
    keep: change.kind !== "add" || change.looksLike === null,
    change,
    // They said who does what, so the plan's people count from the start.
    review: change.kind === "plan" ? { ...startReview(change.draft, true), suggest: true } : null,
  }));
}

/** A row with new fields, for one that adds or changes a chore. */
export function withFields(row: ResetRow, to: ResetFields): ResetRow {
  const { change } = row;
  if (change.kind !== "add" && change.kind !== "change") return row;
  return { ...row, change: { ...change, to, note: null } };
}
