// Sorting a person's own note (docs/DECISIONS.md, 2027-01-01). Cody finds tasks, groceries and
// separate thoughts in it. By the person's setting they wait for a tap or are made at once.
//
// The note stays as it was written. Tasks and groceries are where everybody reads them and the
// note isn't, so a find that looks private always waits for the person.

import { groceryWord } from "../shared/groceries.ts";
import { type NoteFind, type NoteSorting, titleFrom } from "../shared/notes.ts";
import type { Note, User } from "../shared/types.ts";
import type { ChatDeps } from "./agent/chat.ts";
import { sortWords } from "./agent/noteRuns.ts";
import type { Db } from "./db.ts";
import { addGroceries } from "./groceries.ts";
import { createOwnNote, getNote, keepFinds, NoteError, ownNotes, updateNote } from "./notes.ts";
import { type Actor, createChore, inBatch, resolveSettings, undoFor } from "./repo.ts";

type Me = Actor & { userId: number };

export const sortingOf = (db: Db, userId: number): NoteSorting =>
  resolveSettings(db, userId).find((s) => s.key === "noteSorting")?.effective as NoteSorting;

/** The person's own note, with what Cody found in it. */
function mine(db: Db, id: number, userId: number): Note {
  const note = getNote(db, id, userId);
  const own = ownNotes(db, userId).find((n) => n.id === id);
  if (!own || note.ownerId !== userId) {
    throw new NoteError("Cody sorts only your own notes.");
  }
  return own;
}

/** People who wait for Cody to sort a note. One at a time, so a double tap costs once. */
const busy = new Set<number>();

/**
 * Sorts one note. `asked` is a tap on Sort, which only ever suggests. Without it the person's
 * setting decides. The note comes back as it is then.
 */
export async function sortNote(
  deps: ChatDeps,
  me: User,
  id: number,
  asked: boolean,
): Promise<{ note: Note; worked: boolean; made: { count: number; undoId: number | null } | null }> {
  const { db, config } = deps;
  const before = mine(db, id, me.id);
  const how = asked ? "suggest" : sortingOf(db, me.id);
  const skip = how === "tap" || !before.body.trim() || (!asked && before.sensitive) || busy.has(id);
  if (skip || !config.anthropicApiKey) return { note: before, worked: skip, made: null };
  busy.add(id);
  try {
    const sorted = await sortWords(deps, me, before);
    if (!sorted) return { note: before, worked: false, made: null };
    // Somebody can have changed or removed it meanwhile.
    const now = ownNotes(db, me.id).find((n) => n.id === id);
    if (!now) return { note: before, worked: true, made: null };
    const actor: Me = { userId: me.id, via: "cody" };
    const unnamed = now.title === titleFrom(now.body) && now.title.endsWith("...");
    const change = {
      ...(now.label === null && sorted.label ? { label: sorted.label } : {}),
      ...(unnamed && sorted.title ? { title: sorted.title } : {}),
    };
    if (Object.keys(change).length > 0) updateNote(db, actor, id, change, { inPlace: true });
    const atOnce = how === "auto" ? sorted.finds.filter((f) => !f.private) : [];
    // An actor of its own, so Undo takes back what was made and leaves the label.
    const maker: Me = { ...actor };
    if (atOnce.length > 0) makeFinds(db, maker, config.timezone, atOnce);
    keepFinds(
      db,
      id,
      sorted.finds.filter((f) => !atOnce.includes(f)),
    );
    const made = atOnce.length > 0 ? { count: atOnce.length, undoId: undoFor(db, maker) } : null;
    return { note: mine(db, id, me.id), worked: true, made };
  } finally {
    busy.delete(id);
  }
}

/** Makes what was found, as one change. */
function makeFinds(db: Db, actor: Me, timezone: string, finds: readonly NoteFind[]): void {
  inBatch(db, () => {
    // The own notes come last. Everybody can read the first line of a change in the history.
    for (const f of finds) {
      if (f.kind !== "task") continue;
      createChore(db, actor, timezone, {
        title: f.text,
        areaId: null,
        assigneeId: actor.userId,
        cadence: "once",
        dueOn: f.dueOn,
        typedEstimateMinutes: f.minutes,
      });
    }
    const buy = new Map(
      finds.filter((f) => f.kind === "grocery").map((f) => [groceryWord(f.text), f]),
    );
    if (buy.size > 0) {
      const items = [...buy.values()].map((f) => ({ name: f.text, amount: f.amount ?? "" }));
      addGroceries(db, actor, timezone, items);
    }
    for (const f of finds) {
      if (f.kind === "note") createOwnNote(db, actor, { body: f.text, label: f.label });
    }
  });
}

/** The person took some of what was found, as they left the words, or none. Then it is settled. */
export function takeFinds(
  db: Db,
  actor: Me,
  timezone: string,
  id: number,
  finds: readonly NoteFind[],
): Note {
  mine(db, id, actor.userId);
  if (finds.length > 0) makeFinds(db, actor, timezone, finds);
  keepFinds(db, id, []);
  return mine(db, id, actor.userId);
}
