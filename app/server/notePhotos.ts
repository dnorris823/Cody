// The photos in a person's own notes. They follow the note: whoever may read it may see them, and
// nobody else. Cody's AI gets one only after its owner taps "Read it" or asks in the chat.
//
// A photo comes in the way a chat's files do, so its bytes are checked there. Then it is copied
// here, because those files are deleted after 30 days.

import { isImageType } from "../shared/attachments.ts";
import { guardWrite, NeverStoreError } from "../shared/neverStore.ts";
import { FINDS_MAX, NOTE_PHOTOS_MAX, PHOTO_TITLE } from "../shared/notes.ts";
import type { Note, User } from "../shared/types.ts";
import type { ChatDeps } from "./agent/chat.ts";
import { readPicture } from "./agent/noteRuns.ts";
import { type ModelFile, readAttachment } from "./attachments.ts";
import { type Db, transaction } from "./db.ts";
import { createOwnNote, getNote, keepFinds, NoteError, ownNotes, updateNote } from "./notes.ts";
import { type Actor, inBatch, NotFoundError } from "./repo.ts";
import { daily, type Job } from "./scheduler.ts";

type Me = Actor & { userId: number };

/** How long a removed photo waits for an Undo. */
const KEEP_DAYS = 30;

/** The pictures of a person's last chat message that had any, for the chat to put into a note. */
export function sentPictures(db: Db, userId: number, now = new Date()): number[] {
  const since = new Date(now.getTime() - 86_400_000).toISOString();
  const rows = db
    .prepare(
      `SELECT id FROM chat_attachments
       WHERE user_id = ?1 AND data IS NOT NULL AND type LIKE 'image/%' AND message_id = (
         SELECT MAX(message_id) FROM chat_attachments
         WHERE user_id = ?1 AND data IS NOT NULL AND type LIKE 'image/%' AND created_at > ?2)
       ORDER BY id`,
    )
    .all(userId, since) as Array<{ id: number }>;
  if (rows.length === 0) throw new NoteError("There is no picture in the last messages.");
  return rows.map((r) => r.id);
}

/** Copies a person's uploads into one of their notes. */
export function addPhotos(
  db: Db,
  actor: Me,
  noteId: number,
  pictureIds: readonly number[],
  now = new Date(),
): Note {
  const pictures = [...new Set(pictureIds)].map((id) => readAttachment(db, actor.userId, id));
  for (const p of pictures) {
    if (!isImageType(p.type)) throw new NoteError(`${p.name} isn't a picture.`);
  }
  return transaction(db, () => {
    const note = getNote(db, noteId, actor.userId);
    if (note.ownerId !== actor.userId) {
      throw new NoteError("Only the person whose note it is can add a photo.");
    }
    if (note.photos.length + pictures.length > NOTE_PHOTOS_MAX) {
      throw new NoteError(`One note can hold ${NOTE_PHOTOS_MAX} photos.`);
    }
    const at = now.toISOString();
    const add = db.prepare(
      "INSERT INTO note_photos (note_id, type, data, created_at, removed_at) VALUES (?, ?, ?, ?, ?)",
    );
    const ids = pictures.map((p) =>
      Number(add.run(noteId, p.type, p.data, at, at).lastInsertRowid),
    );
    // They show from here on, in the same change that writes the history.
    return updateNote(db, actor, noteId, {
      photoIds: [...note.photos.map((p) => p.id), ...ids],
    });
  });
}

/** A new note, with its photos, as one change. A note can be only a photo. */
export function noteWithPhotos(
  db: Db,
  actor: Me,
  input: Parameters<typeof createOwnNote>[2],
  pictureIds: readonly number[],
): Note {
  const title = input.title?.trim() || (input.body.trim() ? undefined : PHOTO_TITLE);
  const named = { ...input, ...(title ? { title } : {}) };
  if (pictureIds.length === 0) return createOwnNote(db, actor, named);
  return inBatch(db, () => {
    const note = createOwnNote(db, actor, named);
    return addPhotos(db, actor, note.id, pictureIds);
  });
}

export function removePhoto(db: Db, actor: Me, noteId: number, photoId: number): Note {
  const note = getNote(db, noteId, actor.userId);
  if (!note.photos.some((p) => p.id === photoId)) throw new NotFoundError(`No photo ${photoId}`);
  return updateNote(db, actor, noteId, {
    photoIds: note.photos.map((p) => p.id).filter((id) => id !== photoId),
  });
}

/** One photo with its bytes, for somebody who may read the note. */
export function notePhoto(
  db: Db,
  viewerId: number,
  noteId: number,
  photoId: number,
): { type: string; data: Buffer } {
  const note = getNote(db, noteId, viewerId);
  const row = note.photos.some((p) => p.id === photoId)
    ? (db.prepare("SELECT type, data FROM note_photos WHERE id = ?").get(photoId) as
        | { type: string; data: Uint8Array }
        | undefined)
    : undefined;
  if (!row) throw new NotFoundError(`No photo ${photoId}`);
  return { type: row.type, data: Buffer.from(row.data) };
}

/** A photo as the model sees it. */
export function photoForModel(
  db: Db,
  viewerId: number,
  noteId: number,
  photoId: number,
): ModelFile {
  const { type, data } = notePhoto(db, viewerId, noteId, photoId);
  const text = data.toString("base64");
  return {
    id: photoId,
    name: "photo",
    blocks: [
      {
        type: "image",
        source: {
          type: "base64",
          media_type: type as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
          data: text,
        },
      },
    ],
    requestBytes: text.length,
  };
}

/** What Cody read. It is no change to the note, so no history, but it passes the same guard. */
export function keepPhotoWords(db: Db, photoId: number, words: string): void {
  guardWrite(words);
  db.prepare("UPDATE note_photos SET words = ? WHERE id = ?").run(words, photoId);
}

export interface PhotoRead {
  note: Note;
  /** What went wrong, for the page. Null when it worked. */
  problem: string | null;
}

const busy = new Set<number>();

/** The owner tapped "Read it". The words go with the photo, and what is to do waits for a tap. */
export async function readPhoto(
  deps: ChatDeps,
  me: User,
  noteId: number,
  photoId: number,
): Promise<PhotoRead> {
  const { db } = deps;
  const mine = () => ownNotes(db, me.id).find((n) => n.id === noteId && n.ownerId === me.id);
  const note = mine();
  if (!note) {
    getNote(db, noteId, me.id);
    throw new NoteError("Cody reads only the photos in your own notes.");
  }
  const picture = photoForModel(db, me.id, noteId, photoId);
  const failed = (problem: string) => ({ note: mine() ?? note, problem });
  if (busy.has(photoId)) return failed("Cody is reading it already.");
  busy.add(photoId);
  try {
    const read = await readPicture(deps, me, note, picture);
    if (!read) return failed("Cody couldn't read it just now. Try again.");
    const now = mine();
    // Somebody can have removed it meanwhile.
    if (!now?.photos.some((p) => p.id === photoId)) return failed("The photo is gone.");
    try {
      keepPhotoWords(db, photoId, read.words);
    } catch (error) {
      if (!(error instanceof NeverStoreError)) throw error;
      return failed("It looks like there is a password or a number in it that Cody doesn't keep.");
    }
    const change = {
      ...(now.label === null && read.label ? { label: read.label } : {}),
      ...(now.title === PHOTO_TITLE && read.title ? { title: read.title } : {}),
    };
    if (Object.keys(change).length > 0) {
      updateNote(db, { userId: me.id, via: "cody" }, noteId, change, { inPlace: true });
    }
    const had = new Set(now.finds.map((f) => f.text.toLowerCase()));
    const fresh = read.finds.filter((f) => !had.has(f.text.toLowerCase()));
    keepFinds(db, noteId, [...now.finds, ...fresh].slice(0, FINDS_MAX));
    return { note: mine() ?? now, problem: null };
  } finally {
    busy.delete(photoId);
  }
}

/** Deletes photos that were removed, or whose note was, more than 30 days ago. */
export function dropPhotos(db: Db, now = new Date()): number {
  const cutoff = new Date(now.getTime() - KEEP_DAYS * 86_400_000).toISOString();
  return Number(
    db
      .prepare(
        `DELETE FROM note_photos WHERE removed_at < ?1 OR note_id IN (
           SELECT n.id FROM notes n WHERE n.archived = 1 AND (
             SELECT MAX(h.at) FROM history h
             WHERE h.entity = 'note' AND h.entity_id = n.id AND h.action = 'archive') < ?1)`,
      )
      .run(cutoff).changes,
  );
}

export const dropPhotosJob: Job = daily("drop-note-photos", "04:10", (ctx) => {
  dropPhotos(ctx.db, ctx.now);
});
