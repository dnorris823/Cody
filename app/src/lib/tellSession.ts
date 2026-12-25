// A Tell Cody session that isn't saved yet, kept in this browser (issue 109), and
// the save it turns into.

import type { TellFound } from "../../shared/tell.ts";
import { planBody, startReview } from "./planReview.ts";
import { newTalk, type TalkSession, talkStore } from "./talkSession.ts";

export interface TellSession extends TalkSession<"found"> {
  /** What Cody would save. Null until it has an answer. */
  found: TellFound | null;
}

export const tellStore = talkStore<TellSession>("cody-tell", (userId) => ({
  ...newTalk(userId),
  found: null,
}));

/** Everything as POST /tell/finish takes it. */
export function tellBody({ session }: TellSession, found: TellFound, today: string) {
  return {
    session,
    areas: found.areas,
    chores: found.chores.map(({ note: _note, ...chore }) => chore),
    // They said who does what, so the plan's people count.
    plans: found.plans.map((draft) =>
      planBody({ ...startReview(draft, true), suggest: true }, today),
    ),
    notes: found.notes,
    groceries: found.groceries ?? [],
  };
}
