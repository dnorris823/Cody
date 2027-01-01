// The Sunday reset (issue 110): what to talk about, saving what people approved,
// and the nudge on Sunday. Cody's questions and proposals are in agent/planWeek.ts.
//
// What people said never reaches this file. It gets the changes they ticked and a
// short note, and writes them through repo.ts, plans.ts, handoffs.ts and notes.ts
// like any other change. Each one has its own history entry and its own undo.

import { type ApprovedDinner, longDay, type Meal, planDays } from "../shared/meals.ts";
import { guardWrite, NeverStoreError } from "../shared/neverStore.ts";
import {
  changedFields,
  changeSentence,
  fieldsOf,
  type ResetAgenda,
  type ResetFields,
  type ResetNames,
  type ResetSaved,
  type ResetState,
  resetDays,
  resetWeekOf,
  weekName,
} from "../shared/reset.ts";
import { isFinished, isLate, isTask } from "../shared/tasks.ts";
import type { Chore, PlanKind, User } from "../shared/types.ts";
import type { Calendar } from "./calendar.ts";
import { addDays, localDate, localMidnight } from "./dates.ts";
import { type Db, transaction } from "./db.ts";
import { agreeHandoff, HandoffError } from "./handoffs.ts";
import { dinnerOn, mealById, planDinners } from "./meals.ts";
import { createNote, ideasForReset, settleIdeas } from "./notes.ts";
import { type NewPlanTask, savePlan } from "./plans.ts";
import { type Notifier, notifyUser } from "./push.ts";
import * as repo from "./repo.ts";
import { lastWeeklySlot } from "./schedule.ts";
import { type Job, weekly } from "./scheduler.ts";
import { answeredOn, lessOften, slipAsks } from "./slips.ts";

const SUNDAY = 0;
/** A nudge this late is noise. The scheduler catches up, so skip it. */
const NUDGE_LATE_MS = 3 * 3600_000;
/** How many of last week's wins the agenda names. */
const NAMED_WINS = 6;

/** An approved change that no longer fits, such as one to a chore someone did meanwhile. */
export class ResetError extends Error {
  override name = "ResetError";
}

type Row = Record<string, unknown>;

// ---------------------------------------------------------------- what to talk about

/** A few things that got done since `since`, the rarest first. It doesn't say who or how many. */
function winsSince(db: Db, since: Date): string[] {
  const times = new Map<string, number>();
  for (const { title } of repo.completionsSince(db, since)) {
    times.set(title, (times.get(title) ?? 0) + 1);
  }
  // Everyone unloads the dishwasher. The oven is the one worth a mention.
  const titles = [...times].sort((a, b) => a[1] - b[1]).map(([title]) => title);
  return titles.slice(0, NAMED_WINS);
}

export async function resetAgenda(
  deps: { db: Db; timezone: string; calendar: Calendar },
  me: User,
  now = new Date(),
): Promise<ResetAgenda> {
  const { db, timezone, calendar } = deps;
  const today = localDate(now, timezone);
  const lastWeek = addDays(resetWeekOf(today), -7);
  const { from, days } = resetDays(today);
  const chores = repo.listChores(db, timezone, me.id, now);
  const slips = slipAsks(db, timezone, chores, now);
  const asks = chores.flatMap((c) => {
    const ask = slips.find((a) => a.choreId === c.id);
    if (!ask) return [];
    return [{ ...ask, title: c.title, task: isTask(c), lessOften: lessOften(c) }];
  });
  const settled = answeredOn(db, today);
  return {
    wins: winsSince(db, localMidnight(lastWeek, timezone)),
    asks,
    waiting: chores
      .filter(
        (c) => isLate(c, today) && !settled.has(c.id) && !asks.some((a) => a.choreId === c.id),
      )
      .map(({ id, title, effectiveAssigneeId }) => ({ id, title, effectiveAssigneeId })),
    calendar: await calendar.range(from, days, now),
    dinners: planDays(from, days).map((day) => ({ day, dinner: dinnerOn(db, day) })),
    ideas: ideasForReset(db),
  };
}

/** The latest reset for a week, or null. */
export function lastReset(db: Db, weekOf: string): ResetState["done"] {
  const row = db
    .prepare(
      "SELECT done_at, done_by FROM weekly_resets WHERE week_of = ? ORDER BY id DESC LIMIT 1",
    )
    .get(weekOf) as Row | undefined;
  return row ? { at: row.done_at as string, userId: (row.done_by as number | null) ?? null } : null;
}

// ---------------------------------------------------------------- saving

/** One change someone ticked, as the page sends it. */
export type ApprovedChange =
  | { kind: "add"; to: ResetFields; planId: number | null }
  | { kind: "change"; choreId: number; from: ResetFields; to: ResetFields }
  | { kind: "round"; choreId: number; fromId: number | null; toId: number }
  | { kind: "drop"; choreId: number }
  | {
      kind: "plan";
      plan: {
        title: string;
        kind: PlanKind;
        eventOn: string;
        endsOn?: string | null | undefined;
        tasks: NewPlanTask[];
      };
    }
  | ({ kind: "dinner" } & ApprovedDinner);

export interface FinishInput {
  /** A random id the browser made for this session. */
  session: string;
  summary: string;
  changes: ApprovedChange[];
}

const names = (db: Db): ResetNames => {
  const people = new Map(repo.listUsers(db).map((u) => [u.id, u.name]));
  const areas = new Map(repo.listAreas(db).map((a) => [a.id, a.name]));
  return {
    person: (id) => people.get(id ?? 0),
    area: (id) => areas.get(id ?? 0),
  };
};

const moved = (title: string) =>
  new ResetError(
    `"${title}" changed since Cody looked, so nothing was saved. Untick it and save again.`,
  );

/** The chore as it is now. Refuses one that someone finished or removed meanwhile. */
function current(db: Db, actor: repo.Actor, timezone: string, id: number, title: string): Chore {
  let chore: Chore;
  try {
    chore = repo.getChore(db, id, timezone, actor.userId);
  } catch (error) {
    if (error instanceof repo.NotFoundError) throw moved(title);
    throw error;
  }
  if (isFinished(chore)) throw moved(chore.title);
  return chore;
}

/** Save one change. Returns its line for the note, and the chores it gave someone. */
function save(
  db: Db,
  actor: repo.Actor,
  timezone: string,
  change: ApprovedChange,
  name: ResetNames,
): { line: string; given: Chore[]; dinners?: Meal[] } {
  switch (change.kind) {
    case "add": {
      const added = repo.createChore(db, actor, timezone, { ...change.to, planId: change.planId });
      const says = { ...change, looksLike: null, note: null };
      return { line: changeSentence(says, name), given: [added] };
    }
    case "change": {
      const was = current(db, actor, timezone, change.choreId, change.from.title);
      if (Object.keys(changedFields(change.from, was)).length > 0) throw moved(was.title);
      // Only what differs, so a plan's task keeps counting from its event.
      const fields = changedFields(change.from, change.to);
      const after = repo.updateChore(db, actor, timezone, was.id, fields);
      return {
        line: changeSentence({ ...change, to: fieldsOf(after), note: null }, name),
        given: was.effectiveAssigneeId === after.effectiveAssigneeId ? [] : [after],
      };
    }
    case "round": {
      const was = current(db, actor, timezone, change.choreId, "A chore");
      if (was.effectiveAssigneeId !== change.fromId) throw moved(was.title);
      agreeHandoff(db, actor, timezone, was.id, change.toId);
      return {
        line: changeSentence({ ...change, title: was.title, note: null }, name),
        given: [repo.getChore(db, was.id, timezone, actor.userId)],
      };
    }
    case "drop": {
      const was = current(db, actor, timezone, change.choreId, "Something to drop");
      repo.archiveChore(db, actor, timezone, was.id);
      return { line: `Dropped: ${was.title}`, given: [] };
    }
    case "plan": {
      const { plan, tasks } = savePlan(db, actor, timezone, change.plan);
      const count = tasks.length === 1 ? "1 task" : `${tasks.length} tasks`;
      return { line: `New plan: ${plan.title}, with ${count}`, given: tasks };
    }
    case "dinner": {
      const { meals } = planDinners(db, actor, timezone, [change]);
      const [meal] = meals;
      if (!meal) {
        throw new ResetError(
          `${longDay(change.day)} has a dinner by now, so nothing was saved. Untick it and save again.`,
        );
      }
      return { line: `Dinner on ${longDay(change.day)}: ${meal.name}`, given: [], dinners: meals };
    }
  }
}

/** The dinners a reset planned, and its line in the history. The same after a second save. */
function whatItMade(db: Db, resetId: number): Pick<ResetSaved, "dinners" | "undoId"> {
  const line = db
    .prepare(
      `SELECT id, after FROM history WHERE entity = 'reset' AND action = 'finish'
       AND entity_id = ? AND after IS NOT NULL`,
    )
    .get(resetId) as { id: number; after: string } | undefined;
  if (!line) return { dinners: [], undoId: null };
  const { meals } = JSON.parse(line.after) as { meals: number[] };
  return { dinners: meals.map((id) => mealById(db, id)), undoId: line.id };
}

/** The note: what they said about the week, then what changed. */
function noteBody(summary: string, lines: string[]): string {
  const parts = [summary.trim()];
  if (lines.length > 0) parts.push(["Changes:", ...lines.map((l) => `- ${l}`)].join("\n"));
  return parts.filter(Boolean).join("\n\n");
}

/**
 * Save everything they approved and the week's note, as Cody working for `me`. It
 * is all or nothing. Each change has its own line in the history, so one can be
 * undone without the rest. The reset's own line undoes all that is left of it. The same
 * session saved twice is saved once.
 */
export function finishReset(
  db: Db,
  me: User,
  timezone: string,
  input: FinishInput,
  now = new Date(),
): ResetSaved & { given: Chore[] } {
  const actor: repo.Actor = { userId: me.id, via: "cody", from: "reset" };
  const weekOf = resetWeekOf(localDate(now, timezone));
  return transaction(db, () => {
    const before = db
      .prepare("SELECT id, week_of, changes, note_id FROM weekly_resets WHERE session = ?")
      .get(input.session) as Row | undefined;
    if (before) {
      return {
        weekOf: before.week_of as string,
        changes: before.changes as number,
        noteId: (before.note_id as number | null) ?? null,
        given: [],
        ...whatItMade(db, before.id as number),
      };
    }
    const newest = () =>
      (db.prepare("SELECT COALESCE(MAX(id), 0) AS id FROM history").get() as { id: number }).id;
    const start = newest();
    try {
      guardWrite(input.summary);
    } catch (error) {
      if (!(error instanceof NeverStoreError)) throw error;
      throw new NeverStoreError(`Nothing was saved. The note: ${error.message}`);
    }
    const name = names(db);
    const saved = input.changes.map((change, i) => {
      try {
        return save(db, actor, timezone, change, name);
      } catch (error) {
        // Say which one, and never repeat the words.
        if (error instanceof NeverStoreError) {
          throw new NeverStoreError(`Nothing was saved. Change ${i + 1}: ${error.message}`);
        }
        if (error instanceof HandoffError) {
          throw new ResetError(`Nothing was saved. ${error.message} Untick it and save again.`);
        }
        throw error;
      }
    });
    const body = noteBody(
      input.summary,
      saved.map((s) => s.line),
    );
    const note = body
      ? createNote(db, actor, {
          title: `Week of ${weekName(weekOf)}`,
          body,
          aboutUserId: null,
          sensitive: false,
        })
      : null;
    const id = Number(
      db
        .prepare(
          `INSERT INTO weekly_resets (session, week_of, done_by, done_at, changes, note_id)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(input.session, weekOf, me.id, now.toISOString(), saved.length, note?.id ?? null)
        .lastInsertRowid,
    );
    settleIdeas(db);
    // What undo takes back: each change by its own line. A change of several parts has one.
    const entries = (
      db
        .prepare("SELECT id FROM history WHERE id > ? AND (batch_id IS NULL OR batch_id = id)")
        .all(start) as Array<{ id: number }>
    ).map((line) => line.id);
    const line = { entity: "reset", entityId: id, action: "finish" };
    repo.recordChange(
      db,
      actor,
      { ...line, summary: `Planned the week of ${weekName(weekOf)}` },
      null,
      entries.length > 0
        ? { entries, meals: saved.flatMap((s) => s.dinners ?? []).map((m) => m.id) }
        : null,
    );
    return {
      weekOf,
      changes: saved.length,
      noteId: note?.id ?? null,
      given: saved.flatMap((s) => s.given),
      ...whatItMade(db, id),
    };
  });
}

/**
 * Tell each other person what the reset gave them, in one push each. They were
 * most likely at the table, so nobody gets one for every chore.
 */
export async function resetAssigned(
  db: Db,
  notifier: Notifier,
  me: User,
  given: readonly Chore[],
): Promise<void> {
  for (const to of new Set(given.map((c) => c.effectiveAssigneeId))) {
    if (to === null || to === me.id) continue;
    const wants = repo.resolveSettings(db, to).find((s) => s.key === "notifyOnAssign");
    if (wants?.effective !== true) continue;
    const titles = given.filter((c) => c.effectiveAssigneeId === to).map((c) => c.title);
    const more = titles.length - 2;
    await notifyUser(db, notifier, to, {
      title: "Your week is planned",
      body: `New for you: ${titles.slice(0, 2).join(", ")}${more > 0 ? ` and ${more} more` : ""}.`,
      url: "/list?view=mine",
      tag: "reset",
    });
  }
}

// ---------------------------------------------------------------- the nudge

const setting = (db: Db, userId: number, key: string) =>
  repo.resolveSettings(db, userId).find((s) => s.key === key)?.effective;

const nudgeTime = (db: Db, userId: number) => String(setting(db, userId, "resetNudgeTime"));

/** One nudge for each person, on Sunday at their own time. */
export function resetNudgeJobs(db: Db, notifier: Notifier, timezone: string): Job[] {
  return repo.listUsers(db).map((user) =>
    weekly(
      `reset:${user.id}`,
      SUNDAY,
      () => nudgeTime(db, user.id),
      async ({ now }) => {
        if (setting(db, user.id, "resetNudge") !== true) return;
        const slot = lastWeeklySlot(SUNDAY, nudgeTime(db, user.id), now, timezone);
        if (now.getTime() - slot.getTime() > NUDGE_LATE_MS) return;
        // The week that Sunday was for, even when this runs after midnight.
        const weekOf = resetWeekOf(localDate(slot, timezone));
        if (lastReset(db, weekOf)) return;
        await notifyUser(db, notifier, user.id, {
          title: "Plan the week together?",
          body: "Sit down, talk it through, and Cody writes it up.",
          url: "/reset",
          tag: "reset",
        });
      },
    ),
  );
}
