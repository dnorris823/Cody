// Undo from the history page (issue 40).
//
// Undo replays an ordinary write that puts things back: the same guarded,
// recorded functions the app uses for any change. So an undo shows up in
// history like any other change, and can itself be undone. Several writes in one
// undo are one batch, so they show as one line too.

import type { BriefForm } from "../shared/briefs.ts";
import type { GroceryStore } from "../shared/groceries.ts";
import type { ListView } from "../shared/listView.ts";
import type { MadeKind } from "../shared/made.ts";
import type { Meal } from "../shared/meals.ts";
import type { Area, Chore, Note, Perk, Plan, PlanTemplate, Tag } from "../shared/types.ts";
import { formOwner, saveForm } from "./briefForms.ts";
import { uncheck } from "./check.ts";
import { reopenPlan } from "./closePlans.ts";
import { localDate } from "./dates.ts";
import { type Db, transaction } from "./db.ts";
import {
  archiveStore,
  type LoggedGrocery,
  putGroceryBack,
  renameStore,
  restoreStore,
} from "./groceries.ts";
import { undoAgreedHandoff } from "./handoffs.ts";
import { archiveListView, restoreListView, updateListView } from "./listViews.ts";
import {
  archiveMeal,
  type LoggedDinner,
  restoreMeal,
  setAvoid,
  setDinner,
  updateMeal,
} from "./meals.ts";
import { archiveNote, restoreNote, seesNote, updateNote } from "./notes.ts";
import { showOffers } from "./offers.ts";
import { putBackPause } from "./pause.ts";
import {
  archivePerk,
  offerDetail,
  refundPurchase,
  restorePerk,
  unusePerk,
  updatePerk,
  withdrawOffer,
} from "./perks.ts";
import { archivePlan, restorePlan, updatePlan } from "./plans.ts";
import { archivePlanTemplate, restorePlanTemplate, updatePlanTemplate } from "./planTemplates.ts";
import {
  type Actor,
  addWait,
  archiveChore,
  archiveTag,
  batchTouched,
  type ChoreInput,
  followEvent,
  getChore,
  inBatch,
  isUndoable,
  listTags,
  NotFoundError,
  recordChange,
  removeWait,
  restoreArea,
  restoreChore,
  restoreTag,
  saveChoreSteps,
  updateArea,
  updateChore,
  updateTag,
  type WaitLink,
} from "./repo.ts";
import { takeBackAnswer } from "./slips.ts";
import { redoTell, type TellIds, undoTell } from "./tell.ts";
import { putRoundBack, type RoundPlace } from "./tonight.ts";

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
  /** The first entry of the batch this belongs to. Null for a change on its own. */
  batch_id: number | null;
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

/** The dates and the plan to put a chore back to. */
function daysBefore(before: Partial<Chore>, after: Partial<Chore>): Partial<ChoreInput> {
  // Entries from before issues 196, 197 and 201 carry no dates, due day or plan.
  // Leave those alone.
  const days = {
    ...(before.startsOn === undefined
      ? {}
      : {
          startsOn: before.startsOn,
          endsOn: before.endsOn ?? null,
          seasonFrom: before.seasonFrom ?? null,
          seasonTo: before.seasonTo ?? null,
        }),
    ...(before.dueOn === undefined ? {} : { dueOn: before.dueOn }),
  };
  if (before.plan === undefined) return days;
  const place = (c: Partial<Chore>) =>
    JSON.stringify([c.plan?.id, c.plan?.dueOffset, c.plan?.showDays, c.startsOn, c.dueOn]);
  // The change was to something else, so a plan's task keeps the days it has. Its
  // plan may have moved since it was done, and a finished task stays put.
  if (before.plan !== null && place(before) === place(after)) return {};
  return {
    ...days,
    planId: before.plan?.id ?? null,
    dueOffset: before.plan?.dueOffset ?? null,
    showDays: before.plan?.showDays ?? null,
  };
}

/** The tasks that went when a plan was removed or closed, from that history entry's id. */
function removedWith(db: Db, historyId: number): number[] {
  const rows = db
    .prepare(
      "SELECT entity_id FROM history WHERE batch_id = ? AND entity = 'chore' AND action = 'archive' ORDER BY id",
    )
    .all(historyId) as Array<{ entity_id: number }>;
  return rows.map((r) => r.entity_id);
}

/** The tasks that left a plan when it closed, as they were in it. */
function keptWith(db: Db, historyId: number): Chore[] {
  const rows = db
    .prepare(
      "SELECT before FROM history WHERE batch_id = ? AND entity = 'chore' AND action = 'update' ORDER BY id",
    )
    .all(historyId) as Array<{ before: string | null }>;
  return rows.map((r) => parse<Chore>(r.before));
}

/**
 * Undo a change. A batch comes back as a whole, through its first entry. Undoing
 * one that started with a plan replays only the plan's own change, because that
 * already carries its tasks: making a plan is undone by removing it with the
 * tasks it has now, and moving its event by moving it back. Reopening one brings back
 * the tasks that went when it closed. So a task someone
 * did or changed in between doesn't stand in the way. A long talk that someone saved
 * is undone the same way: it takes back what nobody has touched. Any other batch is
 * undone entry by entry, the last one first.
 */
export function undo(
  db: Db,
  actor: Actor,
  timezone: string,
  historyId: number,
  { evenIfNewer = false }: { evenIfNewer?: boolean } = {},
): void {
  inBatch(db, () => {
    const row = db.prepare("SELECT * FROM history WHERE id = ?").get(historyId) as
      | HistoryRow
      | undefined;
    if (!row) throw new NotFoundError(`No history entry ${historyId}`);
    if (row.undone_by !== null) throw new UndoError("That change was already undone.");
    if (row.batch_id !== null && row.batch_id !== row.id) {
      throw new UndoError("That was part of a bigger change. Undo the whole change instead.");
    }
    const entries =
      row.batch_id === null || row.entity === "plan" || row.entity === "tell"
        ? [row]
        : (db
            .prepare("SELECT * FROM history WHERE batch_id = ? ORDER BY id DESC")
            .all(row.id) as unknown as HistoryRow[]);
    if (entries.some((e) => !isUndoable(e.entity, e.action) || e.entity_id === null)) {
      throw new UndoError("That kind of change can't be undone yet.");
    }
    // Somebody else's own note isn't there for them, and neither is its history.
    for (const e of entries) {
      if (e.entity === "note" && !seesNote(db, e.entity_id as number, actor.userId)) {
        throw new NotFoundError(`No history entry ${historyId}`);
      }
    }
    const newest = db
      .prepare(
        "SELECT MAX(id) AS id FROM history WHERE entity = ? AND entity_id = ? AND batch_id IS NOT ?",
      )
      .get(row.entity, row.entity_id, row.id) as { id: number | null };
    const changed = !evenIfNewer && (newest.id ?? 0) > row.id;
    if (changed || (entries.length > 1 && batchTouched(db, row.id))) {
      throw new UndoError("It changed again since. Undo the newer change first.");
    }

    const last = (db.prepare("SELECT MAX(id) AS id FROM history").get() as { id: number }).id;
    for (const entry of entries) revert(db, actor, timezone, entry);

    // Label the first replayed change as the undo, and link what it undid to it.
    const undoId = (
      db.prepare("SELECT MIN(id) AS id FROM history WHERE id > ?").get(last) as { id: number }
    ).id;
    db.prepare("UPDATE history SET summary = ? WHERE id = ?").run(`Undid: ${row.summary}`, undoId);
    const link = db.prepare("UPDATE history SET undone_by = ? WHERE id = ?");
    for (const entry of entries) link.run(undoId, entry.id);
  });
}

/**
 * Marks a chore not done after all, if somebody did it today. When two phones ticked it at
 * the same time, both ticks go. It works after another change to the chore too, such as a
 * new time for it, because taking a tick back touches nothing else.
 */
export function notDone(db: Db, actor: Actor, timezone: string, choreId: number): void {
  const { title } = getChore(db, choreId, timezone, actor.userId);
  const today = localDate(new Date(), timezone);
  const ticks = (
    db
      .prepare(
        `SELECT id, at FROM history WHERE entity = 'chore' AND entity_id = ?
         AND action = 'complete' AND undone_by IS NULL ORDER BY id DESC`,
      )
      .all(choreId) as Array<{ id: number; at: string }>
  ).filter((line) => localDate(new Date(line.at), timezone) === today);
  if (ticks.length === 0) throw new UndoError(`Nobody did "${title}" today.`);
  for (const { id } of ticks) undo(db, actor, timezone, id, { evenIfNewer: true });
}

/**
 * Takes back everything a Sunday reset saved, the last change first. A change that somebody
 * undid already, or that has changed again since, stays as it is.
 */
function undoReset(db: Db, actor: Actor, timezone: string, entries: readonly number[]): void {
  let done = 0;
  for (const id of [...entries].reverse()) {
    try {
      // In a transaction of its own, so one that fails halfway leaves nothing behind.
      transaction(db, () => undo(db, actor, timezone, id));
      done++;
    } catch (error) {
      if (!(error instanceof UndoError || error instanceof NotFoundError)) throw error;
    }
  }
  if (done === 0) throw new UndoError("Everything in it has changed since or is undone already.");
}

/** Replay the ordinary write that puts one entry's change back. */
function revert(db: Db, actor: Actor, timezone: string, row: HistoryRow): void {
  const id = row.entity_id as number;
  switch (`${row.entity}:${row.action}`) {
    case "chore:create":
      archiveChore(db, actor, timezone, id);
      break;
    case "chore:archive":
      restoreChore(db, actor, timezone, id);
      break;
    case "chore:update": {
      const before = parse<Chore>(row.before);
      const days = daysBefore(before, parse<Partial<Chore>>(row.after));
      const change: Partial<ChoreInput> = {
        title: before.title,
        areaId: before.areaId,
        assigneeId: before.assigneeId,
        // Entries from before turns carry none. Leave it alone.
        ...(before.whoDoes === undefined ? {} : { whoDoes: before.whoDoes }),
        cadence: before.cadence,
        // Entries from before issue 95 carry neither. Leave them alone.
        ...(before.everyDays === undefined ? {} : { everyDays: before.everyDays }),
        // Entries from before weekday chores carry none. Leave it alone.
        ...(before.weekday === undefined ? {} : { weekday: before.weekday }),
        ...days,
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
        // Entries from before descriptions carry none. Leave it alone.
        ...(before.description === undefined ? {} : { description: before.description }),
        // Entries from before issue 86 carry no typed estimate. Leave it alone.
        typedEstimateMinutes: before.typedEstimateMinutes,
      };
      // Entries from before issue 200 carry no waits. A new due day then starts
      // the count of late days again, as it does for any change.
      updateChore(db, actor, timezone, id, change, {
        keepTurns: true,
        ...(before.waitsFor === undefined
          ? {}
          : { lateDays: Object.fromEntries(before.waitsFor.map((w) => [w.id, w.lateDays])) }),
      });
      break;
    }
    case "chore:wait":
      removeWait(db, actor, timezone, id, parse<WaitLink>(row.after).waitsForId);
      break;
    case "chore:move":
      putRoundBack(db, actor, timezone, id, parse<RoundPlace>(row.before));
      break;
    case "chore:answer":
      takeBackAnswer(db, actor, id, parse<{ answerId: number }>(row.after).answerId);
      break;
    case "chore:unwait": {
      const { waitsForId, ...was } = parse<WaitLink>(row.before);
      addWait(db, actor, timezone, id, waitsForId, was);
      break;
    }
    case "plan:create":
      archivePlan(db, actor, timezone, id);
      break;
    case "plan:archive":
      restorePlan(db, actor, timezone, id, removedWith(db, row.id));
      break;
    case "plan:close":
      reopenPlan(db, actor, timezone, id, removedWith(db, row.id), keptWith(db, row.id));
      break;
    case "plan:update": {
      const { title, kind, eventOn, endsOn } = parse<Plan>(row.before);
      updatePlan(db, actor, timezone, id, { title, kind, eventOn, endsOn });
      break;
    }
    case "plan_template:create":
      archivePlanTemplate(db, actor, id);
      break;
    case "plan_template:archive":
      restorePlanTemplate(db, actor, id);
      break;
    case "plan_template:update": {
      const { title, kind, tasks } = parse<PlanTemplate>(row.before);
      updatePlanTemplate(db, actor, id, { title, kind, tasks });
      break;
    }
    case "handoff:agree":
      undoAgreedHandoff(db, actor, id);
      break;
    case "event_offer:hide":
      showOffers(db, actor, id, parse<unknown>(row.after));
      break;
    case "pause:create":
      putBackPause(db, actor, id, null);
      break;
    case "pause:update":
    case "pause:end":
      putBackPause(db, actor, id, parse(row.before));
      break;
    case "list_view:create":
      archiveListView(db, actor, id);
      break;
    case "list_view:archive":
      restoreListView(db, actor, id);
      break;
    case "list_view:update": {
      const { name, filters } = parse<ListView>(row.before);
      updateListView(db, actor, id, { name, filters });
      break;
    }
    case "grocery:create":
    case "grocery:add":
    case "grocery:check":
    case "grocery:uncheck":
    case "grocery:edit":
    case "grocery:remove":
    case "grocery:restore":
    case "grocery:clear":
    case "grocery:unclear":
    case "grocery:undo":
      putGroceryBack(db, actor, id, row.before === null ? null : parse<LoggedGrocery>(row.before));
      break;
    case "grocery_store:create":
      archiveStore(db, actor, id);
      break;
    case "grocery_store:archive":
      restoreStore(db, actor, id);
      break;
    case "grocery_store:update":
      renameStore(db, actor, id, parse<GroceryStore>(row.before).name);
      break;
    case "brief_form:update": {
      const { userId, kind } = formOwner(db, id);
      if (userId !== actor.userId) throw new UndoError("Only they can undo that.");
      saveForm(db, actor, kind, parse<BriefForm>(row.before));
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
      recordChange(db, actor, {
        entity: "chore",
        entityId: id,
        action: "uncomplete",
        summary: "Marked a chore not done",
      });
      // Its plan may have moved while it counted as done.
      followEvent(db, actor, timezone, id);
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
    case "area:archive":
      restoreArea(db, actor, id);
      break;
    case "area:check":
    case "chore:check":
    case "plan:check":
    case "note:check":
      uncheck(db, actor, row.entity as MadeKind, id, row.summary);
      break;
    case "meal:create":
      archiveMeal(db, actor, id);
      break;
    case "meal:archive":
      restoreMeal(db, actor, id);
      break;
    case "meal:update": {
      const { name, ingredients, minutes, effort, link, careful } = parse<Meal>(row.before);
      updateMeal(db, actor, id, { name, ingredients, minutes, effort, link, careful });
      break;
    }
    case "dinner:plan":
    case "dinner:clear": {
      const { day, pick } = parse<{ day: string; pick: LoggedDinner }>(row.before);
      setDinner(db, actor, day, pick);
      break;
    }
    case "food_rules:update":
      setAvoid(db, actor, parse<{ avoid: string }>(row.before).avoid);
      break;
    case "reset:finish":
      undoReset(db, actor, timezone, parse<{ entries: number[] }>(row.after).entries);
      break;
    case "tell:finish":
      undoTell(db, actor, timezone, id, parse<TellIds>(row.after));
      break;
    case "tell:undo":
      redoTell(db, actor, timezone, id, parse<TellIds>(row.after));
      break;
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
      if (row.after === null) throw new UndoError("This change didn't keep enough detail to undo.");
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
        // Entries from before own notes carry none of these. Leave them alone.
        ...(before.label === undefined ? {} : { label: before.label, pinned: before.pinned }),
        ...(before.backOn === undefined
          ? {}
          : { backOn: before.backOn, forReset: before.forReset }),
        ...(before.photos === undefined || before.ownerId === null
          ? {}
          : { photoIds: before.photos.map((p) => p.id), choreId: before.chore?.id ?? null }),
        ...(before.shared === undefined ? {} : { shared: before.shared }),
      });
      break;
    }
  }
}
