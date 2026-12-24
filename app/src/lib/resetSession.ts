// A Sunday reset that isn't finished, kept in this browser (issue 110).

import type { ResetChange, ResetFields } from "../../shared/reset.ts";
import { type PlanReview, startReview } from "./planReview.ts";
import { newTalk, type TalkSession, talkStore } from "./talkSession.ts";

/** One proposed change as the person has it now. A plan opens in its own sheet. */
export interface ResetRow {
  key: number;
  keep: boolean;
  change: ResetChange;
  review: PlanReview | null;
}

export interface ResetSession extends TalkSession<"changes"> {
  summary: string;
  rows: ResetRow[];
}

export const resetStore = talkStore<ResetSession>("cody-reset", (userId) => ({
  ...newTalk(userId),
  summary: "",
  rows: [],
}));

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
