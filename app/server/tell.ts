// Saving what came out of a long talk with Cody (issue 109), and taking it back.
// Cody's questions and its answer are in agent/tellCody.ts.
//
// What people said never reaches this file. It gets areas, chores, plans and notes,
// and writes them through repo.ts, plans.ts and notes.ts like any other change. They
// go in at once, as one line in the history. People check them later (check.ts).

import { whenLabel } from "../shared/choreDates.ts";
import { groceryWord } from "../shared/groceries.ts";
import { type Guess, needsCheck } from "../shared/made.ts";
import { NeverStoreError } from "../shared/neverStore.ts";
import type { ResetFields } from "../shared/reset.ts";
import { sameTask, sameWords } from "../shared/sameTitle.ts";
import { isFinished, isTask } from "../shared/tasks.ts";
import { type TellGrocery, type TellSaved, tellCount } from "../shared/tell.ts";
import type { HistoryEntry, PlanKind, User } from "../shared/types.ts";
import { addDays, localDate } from "./dates.ts";
import type { Db } from "./db.ts";
import {
  addGroceries,
  openGroceries,
  putGroceryBack,
  reopenGroceries,
  untouchedGroceries,
} from "./groceries.ts";
import { archiveNote, createNote, listNotes, type NoteInput, restoreNote } from "./notes.ts";
import { archivePlan, listPlans, type NewPlanTask, restorePlan, savePlan } from "./plans.ts";
import * as repo from "./repo.ts";

type Row = Record<string, unknown>;

export interface TellInput {
  /** A random id the browser made for this session. */
  session: string;
  areas: Array<{ name: string; ownerId: number | null; description: string }>;
  chores: Array<ResetFields & { newArea: string | null; guessed: Guess[] }>;
  plans: Array<{
    title: string;
    kind: PlanKind;
    eventOn: string;
    endsOn?: string | null | undefined;
    tasks: NewPlanTask[];
  }>;
  notes: NoteInput[];
  groceries: TellGrocery[];
}

/** What a save made, by id, so undo knows what to look at. */
export interface TellIds {
  areas: number[];
  chores: number[];
  plans: number[];
  notes: number[];
  /** The new ones. Something that was on the list already isn't in here. */
  groceries?: number[];
  /** Only on an undo: the tasks each plan took along. */
  tasks?: Record<number, number[]>;
}

/** Rethrow the guard's refusal with which one it was, never the words themselves. */
function numbered<T>(what: string, i: number, save: () => T): T {
  try {
    return save();
  } catch (error) {
    if (error instanceof NeverStoreError) {
      throw new NeverStoreError(`Nothing was saved. ${what} ${i + 1}: ${error.message}`);
    }
    throw error;
  }
}

/**
 * The first day of each chore, or null to leave it alone. A new chore is due at once,
 * so 40 of them would all land on tonight's list. Weekly ones start over the next
 * week, and the ones that come every N days over the next N. A daily chore starts
 * today, and one with a day or dates of its own keeps them.
 */
export function spreadStarts(
  chores: ReadonlyArray<ResetFields>,
  today: string,
): Array<string | null> {
  const every = (c: ResetFields): number | null => {
    if (whenLabel(c) !== "Always" || c.weekday !== null) return null;
    if (c.cadence === "weekly") return 7;
    return c.cadence === "every" ? c.everyDays : null;
  };
  const totals = new Map<number, number>();
  for (const c of chores) {
    const days = every(c);
    if (days !== null) totals.set(days, (totals.get(days) ?? 0) + 1);
  }
  const seen = new Map<number, number>();
  return chores.map((c) => {
    const days = every(c);
    if (days === null) return null;
    const place = seen.get(days) ?? 0;
    seen.set(days, place + 1);
    const later = Math.floor((place * days) / (totals.get(days) ?? 1));
    return later === 0 ? null : addDays(today, later);
  });
}

/**
 * Save it all as Cody working for `me`, or none of it. Something that is in Cody by
 * now is skipped, so two people telling it the same thing make one copy. The same
 * session saved twice is saved once.
 */
export function finishTell(db: Db, me: User, timezone: string, input: TellInput): TellSaved {
  const actor: repo.Actor = { userId: me.id, via: "cody", from: "tell" };
  return repo.inBatch(db, () => {
    const before = db
      .prepare("SELECT saved FROM tell_sessions WHERE session = ?")
      .get(input.session) as Row | undefined;
    if (before) return JSON.parse(before.saved as string) as TellSaved;

    const at = new Date().toISOString();
    const id = Number(
      db
        .prepare(
          "INSERT INTO tell_sessions (session, done_by, done_at, saved) VALUES (?, ?, ?, '{}')",
        )
        .run(input.session, me.id, at).lastInsertRowid,
    );
    // First, so it is the one line the history shows. What it says comes at the end.
    repo.recordChange(db, actor, { entity: "tell", entityId: id, action: "finish", summary: "" });
    const undoId = (db.prepare("SELECT MAX(id) AS id FROM history").get() as { id: number }).id;

    const ids: TellIds = { areas: [], chores: [], plans: [], notes: [] };
    let skipped = 0;
    const areaIds = new Map(repo.listAreas(db).map((a) => [sameTask(a.name), a.id]));
    for (const [i, area] of input.areas.entries()) {
      const key = sameTask(area.name);
      if (areaIds.has(key)) {
        skipped++;
        continue;
      }
      const made = numbered("Area", i, () => repo.createArea(db, actor, area));
      areaIds.set(key, made.id);
      ids.areas.push(made.id);
    }

    const place = (title: string, areaId: number | null) => `${sameWords(title)}|${areaId}`;
    const open = repo.listChores(db, timezone, me.id).filter((c) => !isFinished(c));
    const taken = new Set(open.map((c) => place(c.title, c.areaId)));
    let tasks = 0;
    const firstDays = spreadStarts(input.chores, localDate(new Date(at), timezone));
    for (const [i, { newArea, ...chore }] of input.chores.entries()) {
      const areaId = newArea === null ? chore.areaId : (areaIds.get(sameTask(newArea)) ?? null);
      const key = place(chore.title, areaId);
      if (taken.has(key)) {
        skipped++;
        continue;
      }
      taken.add(key);
      const made = numbered("Chore", i, () =>
        repo.createChore(db, actor, timezone, {
          ...chore,
          areaId,
          startsOn: firstDays[i] ?? chore.startsOn,
        }),
      );
      ids.chores.push(made.id);
      if (isTask(made)) tasks++;
    }

    for (const [i, plan] of input.plans.entries()) {
      const same = listPlans(db).some(
        (p) => p.eventOn === plan.eventOn && sameTask(p.title) === sameTask(plan.title),
      );
      if (same) {
        skipped++;
        continue;
      }
      const made = numbered("Plan", i, () => savePlan(db, actor, timezone, plan));
      ids.plans.push(made.plan.id);
    }

    for (const [i, note] of input.notes.entries()) {
      if (listNotes(db).some((n) => sameTask(n.title) === sameTask(note.title))) {
        skipped++;
        continue;
      }
      ids.notes.push(numbered("Note", i, () => createNote(db, actor, note)).id);
    }

    const onList = new Set(openGroceries(db).map((i) => groceryWord(i.name)));
    const buy = input.groceries.filter((g) => g.amount || !onList.has(groceryWord(g.name)));
    skipped += input.groceries.length - buy.length;
    const bought = buy.flatMap((item, i) =>
      numbered("Grocery", i, () => addGroceries(db, actor, timezone, [item])),
    );
    ids.groceries = untouchedGroceries(db, bought);

    const counts = {
      areas: ids.areas.length,
      chores: ids.chores.length - tasks,
      tasks,
      plans: ids.plans.length,
      notes: ids.notes.length,
      groceries: new Set(bought).size,
    };
    const nothing = Object.values(counts).every((n) => n === 0);
    const saved: TellSaved = { ...counts, skipped, undoId: nothing ? null : undoId };
    db.prepare("UPDATE history SET summary = ?, after = ? WHERE id = ?").run(
      `Told Cody about the house, which made ${tellCount(counts)}`,
      JSON.stringify(ids),
      undoId,
    );
    db.prepare("UPDATE tell_sessions SET saved = ? WHERE id = ?").run(JSON.stringify(saved), id);
    return saved;
  });
}

/**
 * What undo would take back now: what nobody has checked, changed or done. An area
 * goes only when everything in it goes.
 */
function untouched(db: Db, timezone: string, ids: TellIds): { going: TellIds; staying: number } {
  const from = <T extends { id: number }>(all: readonly T[], some: readonly number[]) => {
    const wanted = new Set(some);
    return all.filter((x) => wanted.has(x.id));
  };
  const all = repo.listChores(db, timezone, null);
  const chores = from(all, ids.chores);
  const goingChores = chores.filter((c) => needsCheck(c) && c.lastDoneAt === null);
  const gone = new Set(goingChores.map((c) => c.id));
  const plans = from(listPlans(db), ids.plans);
  const goingPlans = plans.filter(
    (p) =>
      needsCheck(p) &&
      p.closedAt === null &&
      all.every((c) => c.plan?.id !== p.id || (needsCheck(c) && c.lastDoneAt === null)),
  );
  const notes = from(listNotes(db), ids.notes);
  const goingNotes = notes.filter(needsCheck);
  const areas = from(repo.listAreas(db), ids.areas);
  const goingAreas = areas.filter(
    (a) => needsCheck(a) && all.every((c) => c.areaId !== a.id || gone.has(c.id)),
  );
  const goingGroceries = untouchedGroceries(db, ids.groceries ?? []);
  const idsOf = (list: ReadonlyArray<{ id: number }>) => list.map((x) => x.id);
  const going: TellIds = {
    areas: idsOf(goingAreas),
    chores: idsOf(goingChores),
    plans: idsOf(goingPlans),
    notes: idsOf(goingNotes),
    groceries: goingGroceries,
  };
  return {
    going,
    staying:
      areas.length +
      chores.length +
      plans.length +
      notes.length +
      (ids.groceries ?? []).length -
      (goingGroceries.length +
        goingAreas.length +
        goingChores.length +
        goingPlans.length +
        goingNotes.length),
  };
}

const size = (ids: TellIds) =>
  ids.areas.length +
  ids.chores.length +
  ids.plans.length +
  ids.notes.length +
  (ids.groceries ?? []).length;

/** Fill in what undo would take back, on each long talk in a list of history. */
export function withTellUndo(db: Db, timezone: string, entries: HistoryEntry[]): HistoryEntry[] {
  return entries.map((entry) => {
    if (entry.entity !== "tell" || entry.action !== "finish" || !entry.undoable) return entry;
    const row = db.prepare("SELECT after FROM history WHERE id = ?").get(entry.id) as Row;
    const { going, staying } = untouched(db, timezone, JSON.parse(row.after as string));
    if (size(going) === 0) return { ...entry, undoable: false };
    return { ...entry, removesTell: { going: size(going), staying } };
  });
}

/** Take back what nobody has touched since. Undo calls this. */
export function undoTell(
  db: Db,
  actor: repo.Actor,
  timezone: string,
  id: number,
  ids: TellIds,
): void {
  const { going } = untouched(db, timezone, ids);
  const tasks: Record<number, number[]> = {};
  for (const c of repo.listChores(db, timezone, null)) {
    if (c.plan && going.plans.includes(c.plan.id)) {
      tasks[c.plan.id] = [...(tasks[c.plan.id] ?? []), c.id];
    }
  }
  const entry = { entity: "tell", entityId: id, action: "undo", summary: "Took it back" };
  repo.recordChange(db, actor, entry, null, { ...going, tasks });
  for (const chore of going.chores) repo.archiveChore(db, actor, timezone, chore);
  for (const plan of going.plans) archivePlan(db, actor, timezone, plan);
  for (const note of going.notes) archiveNote(db, actor, note);
  for (const grocery of going.groceries ?? []) putGroceryBack(db, actor, grocery, null);
  for (const area of going.areas) repo.archiveArea(db, actor, timezone, area);
}

/** Bring back what an undo took. Undoing the undo calls this. */
export function redoTell(
  db: Db,
  actor: repo.Actor,
  timezone: string,
  id: number,
  ids: TellIds,
): void {
  const entry = { entity: "tell", entityId: id, action: "redo", summary: "Brought it back" };
  repo.recordChange(db, actor, entry);
  for (const area of ids.areas) repo.restoreArea(db, actor, area);
  for (const chore of ids.chores) repo.restoreChore(db, actor, timezone, chore);
  for (const plan of ids.plans) restorePlan(db, actor, timezone, plan, ids.tasks?.[plan] ?? []);
  for (const note of ids.notes) restoreNote(db, actor, note);
  reopenGroceries(db, actor, ids.groceries ?? []);
}
