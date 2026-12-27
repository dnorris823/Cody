// Cody's context notes (issue 23) and the sensitive flag (issue 24).
//
// Notes are what Cody knows about each person and the household. People read
// and edit them directly, so what Cody knows is never hidden from them.
//
// Writes follow the same rule as repo.ts: guard, change, record, in one
// transaction. A sensitive note's title stays out of the history summary,
// because history is shown on screens and may one day reach the agent.

import { guardWrite } from "../shared/neverStore.ts";
import type { Note } from "../shared/types.ts";
import { type Db, transaction } from "./db.ts";
import {
  type Actor,
  MADE_COLUMNS,
  madeValues,
  markChecked,
  NotFoundError,
  recordChange,
  toMade,
} from "./repo.ts";

type Row = Record<string, unknown>;

function toNote(row: Row): Note {
  return {
    id: row.id as number,
    title: row.title as string,
    body: row.body as string,
    aboutUserId: (row.about_user_id as number | null) ?? null,
    sensitive: row.sensitive === 1,
    updatedAt: row.updated_at as string,
    updatedBy: (row.updated_by as number | null) ?? null,
    made: toMade(row),
  };
}

export function listNotes(db: Db): Note[] {
  return (
    db
      .prepare(
        // The Sunday reset adds a note every week. Those go last, the newest first.
        `SELECT n.* FROM notes n LEFT JOIN weekly_resets r ON r.note_id = n.id
         WHERE n.archived = 0
         ORDER BY n.about_user_id IS NOT NULL, r.id IS NOT NULL, r.week_of DESC, r.id DESC, n.title`,
      )
      .all() as Row[]
  ).map(toNote);
}

function getNote(db: Db, id: number): Note {
  const row = db.prepare("SELECT * FROM notes WHERE id = ? AND archived = 0").get(id) as
    | Row
    | undefined;
  if (!row) throw new NotFoundError(`No note ${id}`);
  return toNote(row);
}

const label = (note: Pick<Note, "title" | "sensitive">) =>
  note.sensitive ? "a sensitive note" : `the note "${note.title}"`;

export interface NoteInput {
  title: string;
  body: string;
  aboutUserId: number | null;
  sensitive: boolean;
}

export function createNote(db: Db, actor: Actor, input: NoteInput): Note {
  guardWrite(input.title, input.body);
  return transaction(db, () => {
    const at = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO notes (title, body, about_user_id, sensitive, created_at, updated_at, updated_by,
           ${MADE_COLUMNS})
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.title,
        input.body,
        input.aboutUserId,
        input.sensitive ? 1 : 0,
        at,
        at,
        actor.userId,
        ...madeValues(actor, at),
      );
    const note = getNote(db, Number(result.lastInsertRowid));
    recordChange(
      db,
      actor,
      { entity: "note", entityId: note.id, action: "create", summary: `Added ${label(note)}` },
      null,
      note,
    );
    return note;
  });
}

export function updateNote(db: Db, actor: Actor, id: number, input: Partial<NoteInput>): Note {
  guardWrite(input.title, input.body);
  return transaction(db, () => {
    const before = getNote(db, id);
    markChecked(db, actor, "note", id);
    const next = {
      title: input.title ?? before.title,
      body: input.body ?? before.body,
      aboutUserId: input.aboutUserId === undefined ? before.aboutUserId : input.aboutUserId,
      sensitive: input.sensitive ?? before.sensitive,
    };
    db.prepare(
      `UPDATE notes SET title = ?, body = ?, about_user_id = ?, sensitive = ?, updated_at = ?,
       updated_by = ? WHERE id = ?`,
    ).run(
      next.title,
      next.body,
      next.aboutUserId,
      next.sensitive ? 1 : 0,
      new Date().toISOString(),
      actor.userId,
      id,
    );
    const after = getNote(db, id);
    let summary = `Edited ${label(after)}`;
    if (!before.sensitive && after.sensitive) {
      summary = "Marked a note as sensitive";
      // Older entries named the note before it was sensitive. Rename them.
      db.prepare(
        `UPDATE history SET summary = CASE action
           WHEN 'create' THEN 'Added a sensitive note'
           WHEN 'archive' THEN 'Removed a sensitive note'
           ELSE 'Edited a sensitive note' END
         WHERE entity = 'note' AND entity_id = ?`,
      ).run(id);
    } else if (before.sensitive && !after.sensitive) {
      summary = `Marked ${label(after)} as not sensitive`;
    } else if (!after.sensitive && before.title !== after.title) {
      summary = `Renamed the note "${before.title}" to "${after.title}"`;
    }
    recordChange(
      db,
      actor,
      { entity: "note", entityId: id, action: "update", summary },
      before,
      after,
    );
    return after;
  });
}

export function archiveNote(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const before = getNote(db, id);
    db.prepare("UPDATE notes SET archived = 1 WHERE id = ?").run(id);
    recordChange(
      db,
      actor,
      { entity: "note", entityId: id, action: "archive", summary: `Removed ${label(before)}` },
      before,
    );
  });
}

/** Bring back a removed note. Used by undo. */
export function restoreNote(db: Db, actor: Actor, id: number): Note {
  return transaction(db, () => {
    db.prepare("UPDATE notes SET archived = 0 WHERE id = ?").run(id);
    const note = getNote(db, id);
    recordChange(db, actor, {
      entity: "note",
      entityId: id,
      action: "restore",
      summary: `Brought back ${label(note)}`,
    });
    return note;
  });
}

/**
 * The notes Cody may read when it works for someone.
 *
 * Sensitive notes are left out unless `includeSensitive` is set, which the
 * agent does only when a person asks about that subject directly. Every path
 * that hands notes to the agent must go through this function.
 *
 * Of the Sunday reset's notes, Cody reads only the newest. A year of old plans
 * would cost money in every brief and could pass for this week's.
 */
export function notesForAgent(db: Db, options: { includeSensitive?: boolean } = {}): Note[] {
  const old = new Set(
    (
      db
        .prepare(
          `SELECT note_id FROM weekly_resets WHERE note_id IS NOT NULL
           AND id < (SELECT MAX(r.id) FROM weekly_resets r JOIN notes n ON n.id = r.note_id
                     WHERE n.archived = 0)`,
        )
        .all() as Array<{ note_id: number }>
    ).map((r) => r.note_id),
  );
  return listNotes(db).filter(
    (note) => (options.includeSensitive === true || !note.sensitive) && !old.has(note.id),
  );
}
