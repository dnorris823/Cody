// A long talk with Cody that isn't finished, kept in this browser: the Sunday reset
// and Tell Cody (issues 110 and 109). What people said lives here and nowhere else,
// so a reload loses nothing. It goes when they finish, when they start over, and
// after a day.

import type { TalkQuestion } from "../../shared/talk.ts";
import type { ChatChoice } from "../../shared/types.ts";

export const TALK_KEEP_MS = 24 * 3_600_000;

/** A question with the answer so far. Undefined until they get to it, null once skipped. */
export interface AskedQuestion extends TalkQuestion {
  answer?: string | null;
}

export interface TalkSession<Last extends string = string> {
  version: 1;
  userId: number;
  /** A random id, so a save that is sent twice counts once. */
  session: string;
  updatedAt: number;
  /** `Last` is what comes after the questions, such as the changes to approve. */
  step: "talk" | "questions" | Last;
  talk: string;
  heard: string[];
  /** Every question so far. The ones before `from` were asked in an earlier round. */
  questions: AskedQuestion[];
  from: number;
  /** How many times Cody has asked. */
  round: number;
  /** The model picked for this session. Null for the person's usual one. */
  choice: ChatChoice | null;
}

export function newTalk(userId: number, now = Date.now()): TalkSession<never> {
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
    choice: null,
  };
}

/** Where one kind of session is kept. */
export interface TalkStore<S> {
  /** The session kept for this person, or null. An old one, or one that isn't theirs, goes. */
  read: (userId: number, now?: number) => S | null;
  write: (session: S, now?: number) => void;
  clear: () => void;
  /** An empty one. */
  fresh: (userId: number) => S;
}

export function talkStore<S extends TalkSession>(
  key: string,
  fresh: (userId: number) => S,
): TalkStore<S> {
  const clear = () => {
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing was kept.
    }
  };
  return {
    fresh,
    clear,
    read(userId, now = Date.now()) {
      try {
        const raw = localStorage.getItem(key);
        if (raw === null) return null;
        const kept = JSON.parse(raw) as Partial<S>;
        const recent = now - (kept.updatedAt ?? 0) < TALK_KEEP_MS;
        if (kept.version === 1 && recent) return kept.userId === userId ? (kept as S) : null;
      } catch {
        // Not something this version can read.
      }
      clear();
      return null;
    },
    write(session, now = Date.now()) {
      try {
        localStorage.setItem(key, JSON.stringify({ ...session, updatedAt: now }));
      } catch {
        // Private browsing. The session lasts until the page closes.
      }
    },
  };
}

/** A session with something in it, so a page can offer to go back to it. */
export const hasStarted = (session: Pick<TalkSession, "talk"> | null): boolean =>
  session !== null && session.talk.trim() !== "";

/**
 * Back to talking. A question nobody got to goes, because leaving it isn't the same
 * as skipping it. If that was the whole round, Cody may ask that round again.
 */
export function backToTalk(
  session: Pick<TalkSession, "questions" | "from" | "round" | "step">,
): Pick<TalkSession<never>, "step" | "questions" | "round"> {
  const { questions, from, round, step } = session;
  const answered = questions.filter((q) => q.answer !== undefined);
  const wasted = step === "questions" && answered.length === from;
  return { step: "talk", questions: answered, round: wasted ? round - 1 : round };
}
