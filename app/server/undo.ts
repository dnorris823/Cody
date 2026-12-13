// Undo from the history page (issue 40).
//
// Undo replays an ordinary write that puts things back: the same guarded,
// recorded functions the app uses for any change. So an undo shows up in
// history like any other change, and can itself be undone.

import type { Area, Chore, Note, Perk, Tag } from "../shared/types.ts";
import { type Db, transaction } from "./db.ts";
import { archiveNote, restoreNote, updateNote } from "./notes.ts";
import {
  archivePerk,
  offerDetail,
  refundPurchase,
  restorePerk,
  unusePerk,
  updatePerk,
  withdrawOffer,
} from "./perks.ts";
import {
  type Actor,
  archiveChore,
  archiveTag,
  getChore,
  isUndoable,
  listTags,
  NotFoundError,
  restoreChore,
  restoreTag,
  saveChoreSteps,
  updateArea,
  updateChore,
  updateTag,
} from "./repo.ts";

export class UndoError extends Error {
  override name = "UndoError";
}

interface HistoryRow {
  id: number;
  entity: string;
  entity_id: number | null;
  action: string;
  summary: string;
  before: string | null;
  after: string | null;
  undone_by: number | null;
}

const parse = <T>(json: string | null): T => {
  if (json === null) throw new UndoError("This change didn't keep enough detail to undo.");
  return JSON.parse(json) as T;
};

/** A chore as a history entry kept it. Entries from before issue 199 hold `minimum`, not tags. */
type LoggedChore = Partial<Pick<Chore, "tags">> & { minimum?: boolean };

/**
 * The tags a chore has once an entry's tag changes are taken back. It reverses
 * only what that entry changed, so a tag deleted or brought back since then
 * keeps its place. A tag that is gone now stays gone.
 */
function tagsBefore(chore: Chore, live: Tag[], before: LoggedChore, after: LoggedChore): number[] {
  const had = (c: LoggedChore) =>
    new Set((c.tags ?? (c.minimum ? live.filter((t) => t.builtin) : [])).map((t) => t.id));
  const [was, became] = [had(before), had(after)];
  const now = new Set(chore.tags.map((t) => t.id));
  return live
    .map((t) => t.id)
    .filter((id) => (was.has(id) === became.has(id) ? now.has(id) : was.has(id)));
}

export function undo(db: Db, actor: Actor, timezone: string, historyId: number): void {
  transaction(db, () => {
    const row = db.prepare("SELECT * FROM history WHERE id = ?").get(historyId) as
      | HistoryRow
      | undefined;
    if (!row) throw new NotFoundError(`No history entry ${historyId}`);
    if (row.undone_by !== null) throw new UndoError("That change was already undone.");
    if (!isUndoable(row.entity, row.action) || row.entity_id === null) {
      throw new UndoError("That kind of change can't be undone yet.");
    }
    const newest = db
      .prepare("SELECT MAX(id) AS id FROM history WHERE entity = ? AND entity_id = ?")
      .get(row.entity, row.entity_id) as { id: number };
    if (newest.id !== row.id) {
      throw new UndoError("It changed again since. Undo the newer change first.");
    }

    const id = row.entity_id;
    switch (`${row.entity}:${row.action}`) {
      case "chore:create":
        archiveChore(db, actor, timezone, id);
        break;
      case "chore:archive":
        restoreChore(db, actor, timezone, id);
        break;
      case "chore:update": {
        const before = parse<Chore>(row.before);
        updateChore(db, actor, timezone, id, {
          title: before.title,
          areaId: before.areaId,
          assigneeId: before.assigneeId,
          cadence: before.cadence,
          // Entries from before issue 95 carry neither. Leave them alone.
          ...(before.everyDays === undefined ? {} : { everyDays: before.everyDays }),
          // Entries from before weekday chores carry none. Leave it alone.
          ...(before.weekday === undefined ? {} : { weekday: before.weekday }),
          // Entries from before issue 196 carry no dates. Leave them alone.
          ...(before.startsOn === undefined
            ? {}
            : {
                startsOn: before.startsOn,
                endsOn: before.endsOn,
                seasonFrom: before.seasonFrom,
                seasonTo: before.seasonTo,
              }),
          // Entries from before issue 197 carry no due day. Leave it alone.
          ...(before.dueOn === undefined ? {} : { dueOn: before.dueOn }),
          ...(before.flexible === undefined ? {} : { flexible: before.flexible }),
          tagIds: tagsBefore(
            getChore(db, id, timezone, actor.userId),
            listTags(db),
            before,
            parse<LoggedChore>(row.after),
          ),
          // Entries from before energy tags have none. Leave the tag alone.
          ...(before.energy ? { energy: before.energy } : {}),
          // Entries from before issue 87 carry no first step. Leave it alone.
          firstStep: before.firstStep,
          // Entries from before issue 86 carry no typed estimate. Leave it alone.
          typedEstimateMinutes: before.typedEstimateMinutes,
        });
        break;
      }
      case "tag:create":
        archiveTag(db, actor, id);
        break;
      case "tag:archive":
        restoreTag(db, actor, id);
        break;
      case "tag:update": {
        const { name, color, points, goesFirst } = parse<Tag>(row.before);
        updateTag(db, actor, id, { name, color, points, goesFirst });
        break;
      }
      case "chore:steps":
        saveChoreSteps(db, actor, timezone, id, parse<string[]>(row.before), {
          setFirstStep: false,
        });
        break;
      case "chore:complete": {
        const { completionId, sessionId, handoff } = parse<{
          completionId: number;
          sessionId?: number | null;
          handoff?: { id: number; state: "asked" | "accepted" } | null;
        }>(row.after);
        // Take back the bounty it earned, then the completion itself.
        db.prepare("DELETE FROM points WHERE completion_id = ?").run(completionId);
        db.prepare("DELETE FROM completions WHERE id = ?").run(completionId);
        // The chore wasn't done after all, so its session must not count for timing.
        if (sessionId) {
          db.prepare(
            "UPDATE chore_sessions SET outcome = 'stopped' WHERE id = ? AND outcome = 'done'",
          ).run(sessionId);
        }
        // The round isn't over after all, so the handoff it closed opens again,
        // unless the chore has a new one since.
        if (handoff) {
          db.prepare(
            `UPDATE handoffs SET state = ?, closed_at = NULL
             WHERE id = ? AND state = 'done'
               AND NOT EXISTS (SELECT 1 FROM handoffs o WHERE o.chore_id = handoffs.chore_id
                               AND o.state IN ('asked', 'accepted'))`,
          ).run(handoff.state, handoff.id);
        }
        db.prepare(
          `INSERT INTO history (at, actor_id, via, entity, entity_id, action, summary)
           VALUES (?, ?, ?, 'chore', ?, 'uncomplete', ?)`,
        ).run(new Date().toISOString(), actor.userId, actor.via, id, "Marked a chore not done");
        break;
      }
      case "area:update": {
        const before = parse<Area>(row.before);
        updateArea(db, actor, id, {
          name: before.name,
          ownerId: before.ownerId,
          // Entries from before descriptions existed have none to restore.
          ...(before.description !== undefined ? { description: before.description } : {}),
        });
        break;
      }
      case "note:create":
        archiveNote(db, actor, id);
        break;
      case "note:archive":
        restoreNote(db, actor, id);
        break;
      case "perk:create":
        archivePerk(db, actor, id);
        break;
      case "perk:archive":
        restorePerk(db, actor, id);
        break;
      case "perk:update": {
        const before = parse<Perk>(row.before);
        updatePerk(db, actor, id, { title: before.title, price: before.price });
        break;
      }
      case "offer:create": {
        if (row.after === null)
          throw new UndoError("This change didn't keep enough detail to undo.");
        withdrawOffer(db, actor, id, offerDetail(row.after));
        break;
      }
      case "purchase:buy":
        refundPurchase(db, actor, id);
        break;
      case "perk_use:use":
        unusePerk(db, actor, id);
        break;
      case "note:update": {
        const before = parse<Note>(row.before);
        updateNote(db, actor, id, {
          title: before.title,
          body: before.body,
          aboutUserId: before.aboutUserId,
          sensitive: before.sensitive,
        });
        break;
      }
    }

    // Label the replayed change as an undo, and link the two entries.
    const undoId = (db.prepare("SELECT MAX(id) AS id FROM history").get() as { id: number }).id;
    db.prepare("UPDATE history SET summary = ? WHERE id = ?").run(`Undid: ${row.summary}`, undoId);
    db.prepare("UPDATE history SET undone_by = ? WHERE id = ?").run(undoId, row.id);
  });
}
