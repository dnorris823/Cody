// What Cody made that nobody has checked, and a person keeping or removing it. An
// edit counts as a check too: repo.ts, plans.ts and notes.ts mark it with the change.

import { type CheckItem, type MadeKind, needsCheck, type ToCheck } from "../shared/made.ts";
import { isFinished } from "../shared/tasks.ts";
import type { Db } from "./db.ts";
import { archiveNote, listNotes } from "./notes.ts";
import { archivePlan, listPlans } from "./plans.ts";
import {
  type Actor,
  archiveArea,
  archiveChore,
  inBatch,
  listAreas,
  listChores,
  markChecked,
  markUnchecked,
  NotFoundError,
  recordChange,
} from "./repo.ts";

/** Everything to check. A plan stands for its tasks, and a finished task is settled. */
export function toCheck(db: Db, timezone: string, viewerId: number | null): ToCheck {
  const plans = listPlans(db).filter((p) => needsCheck(p) && p.closedAt === null);
  const inPlan = new Set(plans.map((p) => p.id));
  return {
    areas: listAreas(db).filter(needsCheck),
    chores: listChores(db, timezone, viewerId).filter(
      (c) => needsCheck(c) && !isFinished(c) && !(c.plan && inPlan.has(c.plan.id)),
    ),
    plans,
    notes: listNotes(db).filter(needsCheck),
  };
}

/** What a history line calls a thing. A sensitive note keeps its title out of it. */
function nameOf(db: Db, timezone: string, { kind, id }: CheckItem): string {
  const gone = () => new NotFoundError("That isn't here any more.");
  switch (kind) {
    case "area": {
      const area = listAreas(db).find((a) => a.id === id);
      if (!area) throw gone();
      return `the ${area.name} area`;
    }
    case "chore": {
      const chore = listChores(db, timezone, null).find((c) => c.id === id);
      if (!chore) throw gone();
      return `"${chore.title}"`;
    }
    case "plan": {
      const plan = listPlans(db).find((p) => p.id === id);
      if (!plan) throw gone();
      return `the plan ${plan.title}`;
    }
    case "note": {
      const note = listNotes(db).find((n) => n.id === id);
      if (!note) throw gone();
      return note.sensitive ? "a sensitive note" : `the note "${note.title}"`;
    }
  }
}

/** Run a change, and say which history line undoes it. Null when it changed nothing. */
function undoable(db: Db, run: () => void): { undoId: number | null } {
  const last = () =>
    (db.prepare("SELECT COALESCE(MAX(id), 0) AS id FROM history").get() as { id: number }).id;
  return inBatch(db, () => {
    const before = last();
    run();
    return { undoId: last() > before ? before + 1 : null };
  });
}

/**
 * Keep things as Cody made them. All of them are one line in the history, with one
 * undo. Something a person checked meanwhile is left alone.
 */
export function keepMade(
  db: Db,
  actor: Actor,
  timezone: string,
  items: readonly CheckItem[],
): { undoId: number | null } {
  return undoable(db, () => {
    const at = new Date().toISOString();
    const named = items.map((item) => ({ ...item, name: nameOf(db, timezone, item) }));
    const kept = named.filter(({ kind, id }) => markChecked(db, actor, kind, id, at));
    for (const [i, { kind, id, name }] of kept.entries()) {
      const summary =
        i === 0 && kept.length > 1
          ? `Kept ${kept.length} things Cody made`
          : `Kept ${name}, which Cody made`;
      recordChange(db, actor, { entity: kind, entityId: id, action: "check", summary });
    }
  });
}

/** Put a check back. Undo calls this for each thing that was kept. */
export function uncheck(db: Db, actor: Actor, kind: MadeKind, id: number, summary: string): void {
  markUnchecked(db, kind, id);
  recordChange(db, actor, { entity: kind, entityId: id, action: "uncheck", summary });
}

/** Remove one thing Cody made. A plan takes its tasks. An area's chores stay. */
export function removeMade(
  db: Db,
  actor: Actor,
  timezone: string,
  { kind, id }: CheckItem,
): { undoId: number | null } {
  return undoable(db, () => {
    switch (kind) {
      case "area":
        return archiveArea(db, actor, timezone, id);
      case "chore":
        return archiveChore(db, actor, timezone, id);
      case "plan":
        return archivePlan(db, actor, timezone, id);
      case "note":
        return archiveNote(db, actor, id);
    }
  });
}
