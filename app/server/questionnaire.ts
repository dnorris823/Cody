// The questionnaire each new person sees on the Notes page.
//
// Answering creates one note about the person through createNote, so the
// never-store guard and the history entry come with it. Skipping writes its
// own history entry. Either way the person's row is marked done in the same
// transaction, so the questionnaire never shows twice.

import { type Answers, answered, questionnaireNote } from "../shared/questionnaire.ts";
import type { Note, User } from "../shared/types.ts";
import { type Db, transaction } from "./db.ts";
import { createNote } from "./notes.ts";
import { type Actor, NotFoundError, recordChange } from "./repo.ts";

export class QuestionnaireError extends Error {}

export function questionnaireDone(db: Db, userId: number): boolean {
  const row = db.prepare("SELECT questionnaire_done_at FROM users WHERE id = ?").get(userId) as
    | { questionnaire_done_at: string | null }
    | undefined;
  if (!row) throw new NotFoundError(`No person ${userId}`);
  return row.questionnaire_done_at !== null;
}

function markDone(db: Db, userId: number): void {
  if (questionnaireDone(db, userId)) {
    throw new QuestionnaireError("You already finished Cody's questions.");
  }
  db.prepare("UPDATE users SET questionnaire_done_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    userId,
  );
}

/** Save the answers as a note about `user`. */
export function answerQuestionnaire(db: Db, actor: Actor, user: User, answers: Answers): Note {
  if (answered(answers).length === 0) {
    throw new QuestionnaireError("Answer at least one question, or skip them for now.");
  }
  const { title, body } = questionnaireNote(user.name, answers);
  return transaction(db, () => {
    markDone(db, user.id);
    return createNote(db, actor, { title, body, aboutUserId: user.id, sensitive: false });
  });
}

/** Stop asking `user`. Nothing about them is saved. */
export function skipQuestionnaire(db: Db, actor: Actor, user: User): void {
  transaction(db, () => {
    markDone(db, user.id);
    recordChange(db, actor, {
      entity: "user",
      entityId: user.id,
      action: "skip-questionnaire",
      summary: `${user.name} skipped Cody's questions`,
    });
  });
}
