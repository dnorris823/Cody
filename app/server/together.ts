// A chore that several people do, each for themselves (docs/DECISIONS.md, 2026-12-30). Each
// person has a copy: a chore of their own, with their own ticks, evenings and points. `shared_id`
// ties the copies together. What the chore is changes for everybody, and what somebody did with
// theirs stays theirs.
//
// repo.ts writes one chore at a time, and undo works with that. Everything here is one change
// with one undo.

import type { Chore } from "../shared/types.ts";
import type { Db } from "./db.ts";
import {
  type Actor,
  addWait,
  archiveChore,
  type ChoreInput,
  createChore,
  getChore,
  getUser,
  inBatch,
  NotFoundError,
  removeWait,
  saveChoreSteps,
  updateChore,
  updateChoreAndWaiting,
  userName,
} from "./repo.ts";

/** `assigneeIds` is everybody who does it. Two or more each get a copy. It wins over `assigneeId`. */
export type SharedInput = ChoreInput & { assigneeIds?: readonly number[] | undefined };

/** A chore somebody has now, and what it was, to tell them about it. */
export interface Given {
  before: Chore | null;
  after: Chore;
}
export interface Saved {
  /** The copy of the person who asked, or the first one. */
  chore: Chore;
  given: Given[];
}

interface Copy {
  id: number;
  userId: number | null;
}

/** Every copy of a chore that is still there, or the chore alone. */
function copiesOf(db: Db, id: number): Copy[] {
  const rows = db
    .prepare(
      `SELECT c.id, CASE WHEN c.who_does = 'owner' THEN COALESCE(c.assignee_id, a.owner_id) END AS user_id
       FROM chores c LEFT JOIN areas a ON a.id = c.area_id AND a.archived = 0
       WHERE c.archived = 0 AND (c.id = ? OR (c.who_does = 'owner'
         AND c.shared_id = (SELECT shared_id FROM chores WHERE id = ? AND who_does = 'owner')))
       ORDER BY c.id`,
    )
    .all(id, id) as Array<{ id: number; user_id: number | null }>;
  if (!rows.some((r) => r.id === id)) throw new NotFoundError(`No chore ${id}`);
  return rows.map((r) => ({ id: r.id, userId: r.user_id }));
}

/** Everybody once, in one order. Throws for somebody who isn't here. */
function people(db: Db, ids: readonly number[]): number[] {
  const all = [...new Set(ids)].sort((a, b) => a - b);
  for (const id of all) if (!getUser(db, id)) throw new NotFoundError(`No person ${id}`);
  return all;
}

/** "Alex and Sam", "Alex, Robin and Sam". */
function named(db: Db, ids: readonly number[]): string {
  const names = ids.map((id) => userName(db, id));
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

const tie = (db: Db, id: number, sharedId: number) =>
  db.prepare("UPDATE chores SET shared_id = ? WHERE id = ?").run(sharedId, id);

export function createForAll(
  db: Db,
  actor: Actor,
  timezone: string,
  { assigneeIds, ...input }: SharedInput,
): Saved {
  const all = assigneeIds ? people(db, assigneeIds) : null;
  if (all === null || all.length < 2) {
    const chore = createChore(db, actor, timezone, {
      ...input,
      ...(all === null ? {} : { assigneeId: all[0] ?? null }),
    });
    return { chore, given: [{ before: null, after: chore }] };
  }
  return inBatch(db, () => {
    const ids: number[] = [];
    for (const assigneeId of all) {
      const summary = `Added "${input.title}" for ${named(db, all)}`;
      const { id } = createChore(
        db,
        actor,
        timezone,
        { ...input, assigneeId, whoDoes: "owner" },
        ids.length === 0 ? { summary } : {},
      );
      tie(db, id, ids[0] ?? id);
      ids.push(id);
    }
    const copies = ids.map((id) => getChore(db, id, timezone, actor.userId));
    return {
      chore: copies.find((c) => c.assigneeId === actor.userId) ?? (copies[0] as Chore),
      given: copies.map((after) => ({ before: null, after })),
    };
  });
}

/** Who has it after a change. Null when the change says nothing about that. */
function peopleAfter(
  db: Db,
  { assigneeIds, assigneeId, whoDoes }: Partial<SharedInput>,
  copies: readonly Copy[],
): number[] | null {
  if (assigneeIds) return people(db, assigneeIds);
  // One copy is an ordinary chore, and repo.ts knows what to do with that.
  if (copies.length < 2 || (assigneeId === undefined && whoDoes === undefined)) return null;
  return assigneeId == null ? [] : [assigneeId];
}

/** Change a chore for everybody who has it, and who that is. */
export function changeForAll(
  db: Db,
  actor: Actor,
  timezone: string,
  id: number,
  { assigneeIds, ...input }: Partial<SharedInput>,
  { moveWaiting = false }: { moveWaiting?: boolean } = {},
): Saved {
  return inBatch(db, () => {
    const copies = copiesOf(db, id);
    const all = peopleAfter(db, { assigneeIds, ...input }, copies);
    const { assigneeId: _one, whoDoes, ...rest } = input;
    const has = (c: Copy) => c.userId !== null && all?.includes(c.userId) === true;
    // Somebody who keeps it keeps the copy they have, with what they did.
    const kept =
      all === null
        ? (copies.find((c) => c.id === id) as Copy)
        : (copies.find((c) => c.id === id && has(c)) ??
          copies.find(has) ??
          (copies.find((c) => c.id === id) as Copy));
    const before = getChore(db, kept.id, timezone, actor.userId);
    const several = all !== null && all.length > 1;
    const change =
      all === null
        ? input
        : {
            ...rest,
            assigneeId: has(kept) ? kept.userId : (all[0] ?? null),
            whoDoes: several ? "owner" : (whoDoes ?? "owner"),
          };
    const after = moveWaiting
      ? updateChoreAndWaiting(db, actor, timezone, kept.id, change)
      : updateChore(
          db,
          actor,
          timezone,
          kept.id,
          change,
          several ? { summary: `"${before.title}" is for ${named(db, all)} now` } : {},
        );
    const given: Given[] = [{ before, after }];
    for (const copy of copies) {
      if (copy.id === kept.id) continue;
      if (all !== null && !has(copy)) archiveChore(db, actor, timezone, copy.id);
      else if (Object.keys(rest).length > 0) updateChore(db, actor, timezone, copy.id, rest);
    }
    if (several) {
      const { shared_id } = db
        .prepare("SELECT shared_id FROM chores WHERE id = ?")
        .get(kept.id) as { shared_id: number | null };
      const sharedId = shared_id ?? kept.id;
      tie(db, kept.id, sharedId);
      const have = new Set([after.assigneeId, ...copies.filter(has).map((c) => c.userId)]);
      for (const userId of all.filter((u) => !have.has(u))) {
        const copy = copyFor(db, actor, timezone, after, userId);
        tie(db, copy, sharedId);
        given.push({ before: null, after: getChore(db, copy, timezone, actor.userId) });
      }
    }
    return { chore: getChore(db, kept.id, timezone, actor.userId), given };
  });
}

/** The same chore for somebody else, not done yet, with its steps and what it waits for. */
function copyFor(db: Db, actor: Actor, timezone: string, from: Chore, userId: number): number {
  const { plan } = from;
  const { id } = createChore(db, actor, timezone, {
    title: from.title,
    description: from.description,
    areaId: from.areaId,
    assigneeId: userId,
    cadence: from.cadence,
    everyDays: from.everyDays,
    weekday: from.weekday,
    flexible: from.flexible,
    tagIds: from.tags.map((t) => t.id),
    energy: from.energy,
    firstStep: from.firstStep,
    typedEstimateMinutes: from.typedEstimateMinutes,
    startsOn: from.startsOn,
    endsOn: from.endsOn,
    seasonFrom: from.seasonFrom,
    seasonTo: from.seasonTo,
    dueOn: from.dueOn,
    planId: plan?.id ?? null,
    dueOffset: plan?.dueOffset ?? null,
    showDays: plan?.showDays ?? null,
  });
  if (from.steps.length > 0) {
    const steps = from.steps.map((s) => s.text);
    saveChoreSteps(db, actor, timezone, id, steps, { setFirstStep: false });
  }
  for (const w of from.waitsFor) addWait(db, actor, timezone, id, w.id);
  for (const h of from.holdsUp) addWait(db, actor, timezone, h.id, id);
  return id;
}

/** Remove a chore for everybody who has it. */
export function removeForAll(db: Db, actor: Actor, timezone: string, id: number): void {
  inBatch(db, () => {
    // Theirs first, so the history names the one they tapped.
    archiveChore(db, actor, timezone, id);
    for (const copy of copiesLeft(db, id)) archiveChore(db, actor, timezone, copy);
  });
}

const copiesLeft = (db: Db, id: number): number[] =>
  (
    db
      .prepare(
        `SELECT id FROM chores WHERE archived = 0 AND who_does = 'owner'
         AND shared_id = (SELECT shared_id FROM chores WHERE id = ? AND who_does = 'owner')`,
      )
      .all(id) as Array<{ id: number }>
  ).map((r) => r.id);

/** Every copy waits for every copy, so the next thing starts once everybody is done. */
export function waitForAll(
  db: Db,
  actor: Actor,
  timezone: string,
  choreId: number,
  waitsForId: number,
  waits: boolean,
): Chore {
  const change = waits ? addWait : removeWait;
  return inBatch(db, () => {
    // The two that were asked for come first, and the history names those.
    const first = (id: number) =>
      copiesOf(db, id).sort((a, b) => Number(b.id === id) - Number(a.id === id));
    const behind = waits ? first(waitsForId) : onlyIfThere(() => first(waitsForId), waitsForId);
    for (const { id } of first(choreId)) {
      for (const w of behind) change(db, actor, timezone, id, w.id);
    }
    return getChore(db, choreId, timezone, actor.userId);
  });
}

/** What it waited for can be gone already. Its link still has to come off. */
function onlyIfThere(copies: () => Copy[], id: number): Copy[] {
  try {
    return copies();
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    return [{ id, userId: null }];
  }
}

/** The steps are the same for everybody, and each person ticks their own. */
export function saveStepsForAll(
  db: Db,
  actor: Actor,
  timezone: string,
  choreId: number,
  steps: string[],
): Chore {
  const others = copiesOf(db, choreId).filter((c) => c.id !== choreId);
  if (others.length === 0) return saveChoreSteps(db, actor, timezone, choreId, steps);
  return inBatch(db, () => {
    const after = saveChoreSteps(db, actor, timezone, choreId, steps);
    for (const { id } of others) saveChoreSteps(db, actor, timezone, id, steps);
    return after;
  });
}
