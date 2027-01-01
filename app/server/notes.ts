// Cody's context notes (issue 23) and the sensitive flag (issue 24).
//
// Notes are what Cody knows about each person and the household. People read
// and edit them directly, so what Cody knows is never hidden from them.
//
// Writes follow the same rule as repo.ts: guard, change, record, in one
// transaction. A sensitive note's title stays out of the history summary,
// because history is shown on screens and may one day reach the agent.
//
// A note with an owner is that person's own. Nobody else gets it, or a line of its history, until
// the owner shares it. Every read takes the person who asks, and leaving them out gives only what
// everybody may see.

import { guardWrite } from "../shared/neverStore.ts";
import {
  byStream,
  hasWords,
  isBack,
  type NoteFading,
  type NoteFind,
  type NoteLabel,
  type NotesToday,
  titleFrom,
  toReview,
} from "../shared/notes.ts";
import type { Note } from "../shared/types.ts";
import { type Db, transaction } from "./db.ts";
import {
  type Actor,
  MADE_COLUMNS,
  madeValues,
  markChecked,
  NotFoundError,
  recordChange,
  resolveSettings,
  toMade,
} from "./repo.ts";

/** A change to a note that only its owner can make. */
export class NoteError extends Error {
  override name = "NoteError";
}

type Row = Record<string, unknown>;

function toNote(row: Row): Note {
  return {
    id: row.id as number,
    title: row.title as string,
    body: row.body as string,
    aboutUserId: (row.about_user_id as number | null) ?? null,
    sensitive: row.sensitive === 1,
    ownerId: (row.owner_id as number | null) ?? null,
    shared: row.shared === 1,
    label: (row.label as NoteLabel | null) ?? null,
    pinned: row.pinned === 1,
    backOn: (row.back_on as string | null) ?? null,
    leftOff: row.left_off === 1,
    keptAt: (row.kept_at as string | null) ?? null,
    forReset: row.for_reset === 1,
    photos: [],
    chore: null,
    finds: [],
    updatedAt: row.updated_at as string,
    updatedBy: (row.updated_by as number | null) ?? null,
    made: toMade(row),
  };
}

/** Puts the photos and the chore's name on own notes. Nobody else's have any. */
function withExtras(db: Db, viewerId: number | null, row: Row): Note {
  const note = toNote(row);
  if (note.ownerId === null) return note;
  note.photos = (
    db
      .prepare(
        "SELECT id, words FROM note_photos WHERE note_id = ? AND removed_at IS NULL ORDER BY id",
      )
      .all(note.id) as Row[]
  ).map((p) => ({ id: p.id as number, words: (p.words as string | null) ?? null }));
  if (typeof row.chore_id === "number") {
    const chore = db
      .prepare("SELECT title FROM chores WHERE id = ? AND archived = 0")
      .get(row.chore_id) as { title: string } | undefined;
    note.chore = chore ? { id: row.chore_id, title: chore.title } : null;
  }
  // What Cody found is for the owner. In a shared note it can name something private.
  if (note.ownerId === viewerId) note.finds = findsIn(row);
  return note;
}

/** Whether a person may see a note: it is Cody's, theirs, or shared by its owner. */
const SEES = "(n.owner_id IS NULL OR n.shared = 1 OR n.owner_id IS ?)";

const findsIn = (row: Row): NoteFind[] =>
  typeof row.finds === "string" ? (JSON.parse(row.finds) as NoteFind[]) : [];

export const seesNote = (db: Db, id: number, viewerId: number | null): boolean =>
  db.prepare(`SELECT 1 FROM notes n WHERE n.id = ? AND ${SEES}`).get(id, viewerId) !== undefined;

/** A person's own notes and the ones shared with them, as the page shows them. */
export function ownNotes(db: Db, viewerId: number): Note[] {
  return (
    db
      .prepare(
        `SELECT n.* FROM notes n WHERE n.archived = 0 AND n.owner_id IS NOT NULL AND ${SEES}`,
      )
      .all(viewerId) as Row[]
  )
    .map((row) => withExtras(db, viewerId, row))
    .sort(byStream);
}

/** What Cody knows about the household. Nobody's own notes are in it. */
export function listNotes(db: Db): Note[] {
  return (
    db
      .prepare(
        // The Sunday reset adds a note every week. Those go last, the newest first.
        `SELECT n.* FROM notes n LEFT JOIN weekly_resets r ON r.note_id = n.id
         WHERE n.archived = 0 AND n.owner_id IS NULL
         ORDER BY n.about_user_id IS NOT NULL, r.id IS NOT NULL, r.week_of DESC, r.id DESC, n.title`,
      )
      .all() as Row[]
  ).map(toNote);
}

/** One note. Somebody else's own one is as good as missing. */
export function getNote(db: Db, id: number, viewerId: number | null): Note {
  const row = db
    .prepare(`SELECT n.* FROM notes n WHERE n.id = ? AND n.archived = 0 AND ${SEES}`)
    .get(id, viewerId) as Row | undefined;
  if (!row) throw new NotFoundError(`No note ${id}`);
  // The history keeps a note as it was here, and what Cody found isn't part of it.
  return { ...withExtras(db, viewerId, row), finds: [] };
}

const label = (note: Pick<Note, "title" | "sensitive">, first = false) =>
  note.sensitive
    ? `${first ? "A" : "a"} sensitive note`
    : `${first ? "The" : "the"} note "${note.title}"`;

export interface NoteInput {
  title: string;
  body: string;
  aboutUserId: number | null;
  sensitive: boolean;
  /** Left out for what Cody knows. */
  ownerId?: number | null;
  shared?: boolean;
  label?: NoteLabel | null;
  pinned?: boolean;
  /** YYYY-MM-DD, or null for no day. */
  backOn?: string | null;
  /** Only when it is made. */
  leftOff?: boolean;
  forReset?: boolean;
  /** The chore it is for. */
  choreId?: number | null;
  /** The photos that show. Only the functions in notePhotos.ts and Undo set this. */
  photoIds?: readonly number[];
}

/** A note of the person's own. Without a title it is named after its first line. */
export function createOwnNote(
  db: Db,
  actor: Actor & { userId: number },
  input: Partial<Omit<NoteInput, "ownerId" | "aboutUserId">> & { body: string },
): Note {
  const body = input.body.trim();
  return createNote(db, actor, {
    title: input.title?.trim() || titleFrom(body),
    body,
    aboutUserId: null,
    sensitive: input.sensitive ?? false,
    ownerId: actor.userId,
    shared: input.shared ?? false,
    label: input.label ?? null,
    pinned: input.pinned ?? false,
    backOn: input.backOn ?? null,
    leftOff: input.leftOff ?? false,
    choreId: input.choreId ?? null,
  });
}

function choreFor(db: Db, id: number | null): number | null {
  if (id !== null && !db.prepare("SELECT 1 FROM chores WHERE id = ? AND archived = 0").get(id)) {
    throw new NotFoundError(`No chore ${id}`);
  }
  return id;
}

export function createNote(db: Db, actor: Actor, input: NoteInput): Note {
  guardWrite(input.title, input.body);
  return transaction(db, () => {
    const at = new Date().toISOString();
    const own = input.ownerId != null;
    const result = db
      .prepare(
        `INSERT INTO notes (title, body, about_user_id, sensitive, owner_id, shared, label, pinned,
           back_on, left_off, chore_id, created_at, updated_at, updated_by, ${MADE_COLUMNS})
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.title,
        input.body,
        input.aboutUserId,
        input.sensitive ? 1 : 0,
        input.ownerId ?? null,
        own && input.shared ? 1 : 0,
        input.label ?? null,
        input.pinned ? 1 : 0,
        input.backOn ?? null,
        own && input.leftOff ? 1 : 0,
        own ? choreFor(db, input.choreId ?? null) : null,
        at,
        at,
        actor.userId,
        // Somebody's own note is their words, also when Cody typed it. There is nothing to check.
        ...madeValues(own ? { ...actor, via: "app" } : actor, at),
      );
    const note = getNote(db, Number(result.lastInsertRowid), input.ownerId ?? actor.userId);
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

export function updateNote(
  db: Db,
  actor: Actor,
  id: number,
  input: Partial<NoteInput>,
  /** Cody named it or gave it a label. That doesn't bring it back to the top. */
  { inPlace = false }: { inPlace?: boolean } = {},
): Note {
  guardWrite(input.title, input.body);
  return transaction(db, () => {
    const before = getNote(db, id, actor.userId);
    const shared = before.ownerId !== null && (input.shared ?? before.shared);
    const theirs = before.ownerId !== null && before.ownerId !== actor.userId;
    if (shared !== before.shared && theirs) {
      throw new NoteError("Only the person whose note it is can share it or stop that.");
    }
    const day = input.backOn !== undefined && input.backOn !== before.backOn;
    if ((day || (input.forReset ?? before.forReset) !== before.forReset) && theirs) {
      throw new NoteError("Only the person whose note it is can say when it comes back.");
    }
    if ((input.choreId !== undefined || input.photoIds) && before.ownerId !== actor.userId) {
      throw new NoteError("Only the person whose note it is can do that.");
    }
    if (input.forReset && (input.sensitive ?? before.sensitive)) {
      throw new NoteError("A sensitive note can't go to the reset. Everybody sees its name there.");
    }
    markChecked(db, actor, "note", id);
    const body = input.body ?? before.body;
    // A name nobody typed follows the first line.
    const unnamed = before.ownerId !== null && before.title === titleFrom(before.body);
    const next = {
      title: input.title ?? (unnamed ? titleFrom(body) : before.title),
      body,
      aboutUserId: input.aboutUserId === undefined ? before.aboutUserId : input.aboutUserId,
      sensitive: input.sensitive ?? before.sensitive,
      label: input.label === undefined ? before.label : input.label,
      pinned: input.pinned ?? before.pinned,
      backOn: input.backOn === undefined ? before.backOn : input.backOn,
      forReset: input.forReset ?? before.forReset,
    };
    // A label or a pin doesn't bring an own note back to the top.
    const sameWords = inPlace || (next.title === before.title && next.body === before.body);
    const at = before.ownerId !== null && sameWords ? before.updatedAt : new Date().toISOString();
    db.prepare(
      `UPDATE notes SET title = ?, body = ?, about_user_id = ?, sensitive = ?, shared = ?, label = ?,
       pinned = ?, back_on = ?, for_reset = ?, updated_at = ?, updated_by = ? WHERE id = ?`,
    ).run(
      next.title,
      next.body,
      next.aboutUserId,
      next.sensitive ? 1 : 0,
      shared ? 1 : 0,
      next.label,
      next.pinned ? 1 : 0,
      next.backOn,
      next.forReset ? 1 : 0,
      at,
      sameWords && before.ownerId !== null ? before.updatedBy : actor.userId,
      id,
    );
    if (input.choreId !== undefined) {
      db.prepare("UPDATE notes SET chore_id = ? WHERE id = ?").run(choreFor(db, input.choreId), id);
    }
    if (input.photoIds) {
      const show = new Set(input.photoIds);
      const now = new Date().toISOString();
      const hide = db.prepare("UPDATE note_photos SET removed_at = ? WHERE id = ?");
      for (const p of before.photos) if (!show.has(p.id)) hide.run(now, p.id);
      const bring = db.prepare(
        "UPDATE note_photos SET removed_at = NULL WHERE id = ? AND note_id = ?",
      );
      for (const photo of show) bring.run(photo, id);
    }
    const after = getNote(db, id, actor.userId);
    if (sameEdit(db, actor, before, after)) return after;
    let summary = `Edited ${label(after)}`;
    if (!before.sensitive && after.sensitive) {
      summary = "Marked a note as sensitive";
      withoutTitles(db, id, "a sensitive note");
    } else if (before.sensitive && !after.sensitive) {
      summary = `Marked ${label(after)} as not sensitive`;
    } else if (before.shared !== after.shared) {
      summary = after.shared ? `Shared ${label(after)}` : `Made ${label(after)} private again`;
      // What it was called while it was private stays private.
      if (after.shared) withoutTitles(db, id, "a note");
    } else if (before.backOn !== after.backOn) {
      summary = after.backOn
        ? `${label(after, true)} comes back on ${after.backOn}`
        : `${label(after, true)} has no day to come back now`;
    } else if (before.photos.length !== after.photos.length) {
      const change = after.photos.length - before.photos.length;
      const what = Math.abs(change) === 1 ? "a photo" : `${Math.abs(change)} photos`;
      summary = `${change > 0 ? "Added" : "Removed"} ${what} ${change > 0 ? "to" : "from"} ${label(after)}`;
    } else if (before.chore?.id !== after.chore?.id) {
      summary = after.chore
        ? `${label(after, true)} is for "${after.chore.title}" now`
        : `${label(after, true)} is for no chore now`;
    } else if (!after.sensitive && !unnamed && before.title !== after.title) {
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

/** Older lines named the note. From now on more people can read them, so the name goes. */
function withoutTitles(db: Db, id: number, name: string): void {
  db.prepare(
    `UPDATE history SET summary = CASE action
       WHEN 'create' THEN 'Added ' || ?1
       WHEN 'archive' THEN 'Removed ' || ?1
       WHEN 'restore' THEN 'Brought back ' || ?1
       ELSE 'Edited ' || ?1 END
     WHERE entity = 'note' AND entity_id = ?2`,
  ).run(name, id);
}

/** An own note saves itself while somebody types. Their changes within this time are one line. */
const SAME_EDIT_MS = 10 * 60_000;

/**
 * Adds a change of an own note's words to the last line of its history, when that was this
 * person too and only just now. True when it did. One undo then takes back the whole edit.
 */
function sameEdit(db: Db, actor: Actor, before: Note, after: Note): boolean {
  const words = ({ title: _t, body: _b, updatedAt: _a, updatedBy: _u, ...rest }: Note) =>
    JSON.stringify(rest);
  if (before.ownerId === null || words(before) !== words(after)) return false;
  const last = db
    .prepare(
      "SELECT * FROM history WHERE entity = 'note' AND entity_id = ? ORDER BY id DESC LIMIT 1",
    )
    .get(after.id) as Row | undefined;
  if (
    last?.action !== "update" ||
    last.actor_id !== actor.userId ||
    last.via !== actor.via ||
    last.batch_id !== null ||
    last.undone_by !== null ||
    words(JSON.parse(last.before as string) as Note) !== words(after) ||
    Date.now() - Date.parse(last.at as string) > SAME_EDIT_MS
  ) {
    return false;
  }
  db.prepare("UPDATE history SET after = ?, summary = ? WHERE id = ?").run(
    JSON.stringify(after),
    `Edited ${label(after)}`,
    last.id as number,
  );
  return true;
}

export function archiveNote(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const before = getNote(db, id, actor.userId);
    if (before.ownerId !== null && before.ownerId !== actor.userId) {
      throw new NoteError("Only the person whose note it is can remove it.");
    }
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
    const note = getNote(db, id, actor.userId);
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

export interface FindNotes {
  words?: string | undefined;
  label?: NoteLabel | undefined;
  includeSensitive?: boolean;
  choreId?: number | undefined;
  limit?: number;
}

/** A person's own notes for Cody, when it works for that person. The same rule for sensitive ones. */
export function findOwnNotes(
  db: Db,
  viewerId: number,
  { words = "", label: only, includeSensitive = false, choreId, limit = 20 }: FindNotes = {},
): Note[] {
  return ownNotes(db, viewerId)
    .filter((n) => includeSensitive || !n.sensitive)
    .filter((n) => choreId === undefined || n.chore?.id === choreId)
    .filter((n) => (only === undefined || n.label === only) && hasWords(n, words))
    .slice(0, limit);
}

/** Keeps what Cody found until the person answers. It is no change to the note, so no history. */
export const keepFinds = (db: Db, id: number, finds: readonly NoteFind[]): void => {
  db.prepare("UPDATE notes SET finds = ? WHERE id = ?").run(
    finds.length > 0 ? JSON.stringify(finds) : null,
    id,
  );
};

// ---------------------------------------------------------------- coming back

/** The person looked at a note and keeps it. It is no change to the note, so no history. */
export function keepNote(db: Db, userId: number, id: number, now = new Date()): Note {
  const note = getNote(db, id, userId);
  if (note.ownerId !== userId) throw new NoteError("Only the person whose note it is can do that.");
  db.prepare("UPDATE notes SET kept_at = ? WHERE id = ?").run(now.toISOString(), id);
  return getNote(db, id, userId);
}

const fadingOf = (db: Db, userId: number): NoteFading =>
  resolveSettings(db, userId).find((s) => s.key === "noteFading")?.effective as NoteFading;

/** A person's own notes that want something today. Shared ones of somebody else never do. */
export function notesToday(db: Db, userId: number, today: string): NotesToday {
  const mine = ownNotes(db, userId).filter((n) => n.ownerId === userId);
  const kept = mine.filter((n) => !n.leftOff);
  const back = kept.filter((n) => isBack(n, today));
  return {
    leftOff: mine
      .filter((n) => n.leftOff)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id),
    back,
    review: toReview(
      kept.filter((n) => !isBack(n, today) && !n.forReset),
      today,
      fadingOf(db, userId),
    ),
  };
}

/** The ideas people bring into the Sunday reset. Only the name goes, never the rest. */
export const ideasForReset = (db: Db): Array<{ id: number; title: string; ownerId: number }> =>
  (
    db
      .prepare(
        `SELECT id, title, owner_id FROM notes
         WHERE archived = 0 AND for_reset = 1 AND sensitive = 0 AND owner_id IS NOT NULL ORDER BY id`,
      )
      .all() as Row[]
  ).map((r) => ({
    id: r.id as number,
    title: r.title as string,
    ownerId: r.owner_id as number,
  }));

/** The reset is saved, so its ideas were talked about. They wait another week, as if kept. */
export const settleIdeas = (db: Db, now = new Date()): void => {
  db.prepare("UPDATE notes SET for_reset = 0, kept_at = ? WHERE for_reset = 1").run(
    now.toISOString(),
  );
};
