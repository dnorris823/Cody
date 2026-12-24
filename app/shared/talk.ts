// Talking to Cody at length: the Sunday reset and Tell Cody (issues 110 and 109).
// Someone talks, Cody asks about the gaps, and then it shows what it would save.
// This file holds the shapes both of them use.
//
// The conversation is never in the database. The browser keeps it, sends it with
// each request, and deletes it at the end.

/** The most talk one session can hold. About 45 minutes of two people speaking. */
export const TALK_MAX = 40_000;
export const TALK_ANSWER_MAX = 500;

export interface TalkQuestion {
  question: string;
  /** Answers to tap. Empty when only typing fits. */
  options: string[];
}

/** A question with what they said. Null means they skipped it. */
export interface TalkAnswer {
  question: string;
  answer: string | null;
}

/** Cody has more to ask before it can answer. */
export interface QuestionsStep {
  kind: "questions";
  heard: string[];
  questions: TalkQuestion[];
}

export type TalkEvent<Step> =
  | { type: "tool"; name: string }
  /** Sent while Cody thinks, so a phone doesn't give up on a quiet connection. */
  | { type: "waiting" }
  | { type: "step"; step: Step }
  | { type: "error"; error: string };
