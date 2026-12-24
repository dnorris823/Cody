// Pausing the house while you're away. shared/pause.ts has the shapes, and server/dates.ts
// says when a chore comes back. Writes follow the rule in repo.ts: change and record, in one
// transaction. A pause holds no free text, so there is nothing to guard.

import { addDays } from "../shared/calendarDates.ts";
import {
  canPause,
  type HousePause,
  type PauseInput,
  pauseProblem,
  pauseWords,
} from "../shared/pause.ts";
import { dayWord } from "../shared/tonightWords.ts";
import { localDate } from "./dates.ts";
import { type Db, transaction } from "./db.ts";
import { type Actor, listChores, NotFoundError, recordChange, userName } from "./repo.ts";

/** Days that don't fit, or a second pause. */
export class PauseError extends Error {
  override name = "PauseError";
}

type Row = Record<string, unknown>;

/** A pause and whether it still counts. Undo puts the whole of it back. */
interface Kept extends HousePause {
  archived: boolean;
}

function read(db: Db, id: number): Kept {
  const row = db.prepare("SELECT * FROM pauses WHERE id = ?").get(id) as Row | undefined;
  if (!row) throw new NotFoundError(`No pause ${id}`);
  const stopped = db
    .prepare("SELECT chore_id FROM pause_chores WHERE pause_id = ? ORDER BY chore_id")
    .all(id) as Row[];
  return {
    id,
    startsOn: row.starts_on as string,
    endsOn: row.ends_on as string,
    whoId: row.who_id as number | null,
    planId: row.plan_id as number | null,
    stopped: stopped.map((r) => r.chore_id as number),
    archived: row.archived === 1,
  };
}

/** The pause that is on now or still to come. There is one at most. */
export function currentPause(db: Db, timezone: string, at = new Date()): HousePause | null {
  const row = db
    .prepare("SELECT id FROM pauses WHERE archived = 0 AND ends_on >= ? ORDER BY starts_on LIMIT 1")
    .get(localDate(at, timezone)) as { id: number } | undefined;
  if (!row) return null;
  const { archived: _, ...pause } = read(db, row.id);
  return pause;
}

/** The pause in a sentence, for Cody. Null when there is none. */
export function pauseLine(db: Db, timezone: string, at = new Date()): string | null {
  const pause = currentPause(db, timezone, at);
  if (!pause) return null;
  const nameOf = (id: number) => userName(db, id);
  return pauseWords(pause, localDate(at, timezone), nameOf);
}

/** Everything that stands still: what a pause can stop, less what carries on. */
function stoppedBy(db: Db, actor: Actor, timezone: string, input: PauseInput, at: Date): number[] {
  const carry = new Set(input.carryOn);
  return listChores(db, timezone, actor.userId, at)
    .filter(
      (c) =>
        canPause(c) &&
        !carry.has(c.id) &&
        (!input.onlyMe || c.effectiveAssigneeId === actor.userId),
    )
    .map((c) => c.id);
}

export function createPause(
  db: Db,
  actor: Actor,
  timezone: string,
  input: PauseInput,
  at = new Date(),
): HousePause {
  return transaction(db, () => {
    const today = check(input, timezone, at);
    const other = currentPause(db, timezone, at);
    if (other) {
      throw new PauseError(`The house is paused ${days(other, today)} already. Change that one.`);
    }
    const { lastInsertRowid } = db
      .prepare("INSERT INTO pauses (starts_on, ends_on, who_id, plan_id) VALUES (?, ?, ?, ?)")
      .run(input.startsOn, input.endsOn, input.onlyMe ? actor.userId : null, input.planId);
    const id = Number(lastInsertRowid);
    keepStopped(db, id, stoppedBy(db, actor, timezone, input, at));
    const pause = read(db, id);
    record(db, actor, "create", `Paused the house ${days(pause, today)}`, null, pause);
    return pause;
  });
}

export function updatePause(
  db: Db,
  actor: Actor,
  timezone: string,
  id: number,
  input: PauseInput,
  at = new Date(),
): HousePause {
  return transaction(db, () => {
    const today = check(input, timezone, at);
    const before = live(db, id);
    const after: Kept = {
      ...before,
      startsOn: input.startsOn,
      endsOn: input.endsOn,
      whoId: input.onlyMe ? actor.userId : null,
      stopped: stoppedBy(db, actor, timezone, input, at),
    };
    write(db, after);
    record(db, actor, "update", `Changed the pause to ${days(after, today)}`, before, after);
    return after;
  });
}

/** Back home. A pause that has begun ends yesterday, and one still to come goes away. */
export function endPause(
  db: Db,
  actor: Actor,
  timezone: string,
  id: number,
  at = new Date(),
): void {
  transaction(db, () => {
    const before = live(db, id);
    const today = localDate(at, timezone);
    const after: Kept =
      before.startsOn < today
        ? { ...before, endsOn: addDays(today, -1) }
        : { ...before, archived: true };
    write(db, after);
    record(db, actor, "end", "The house carries on as usual", before, after);
  });
}

/** Puts a pause back as it was. Undo uses it. */
export function putBackPause(db: Db, actor: Actor, id: number, was: Kept | null): void {
  transaction(db, () => {
    const before = read(db, id);
    const after = was ?? { ...before, archived: true };
    write(db, after);
    record(db, actor, "restore", "Put the pause back", before, after);
  });
}

function check({ startsOn, endsOn }: PauseInput, timezone: string, at: Date): string {
  const today = localDate(at, timezone);
  const problem = pauseProblem(startsOn, endsOn, today);
  if (problem) throw new PauseError(problem);
  return today;
}

function live(db: Db, id: number): Kept {
  const pause = read(db, id);
  if (pause.archived) throw new NotFoundError(`No pause ${id}`);
  return pause;
}

function write(db: Db, { id, startsOn, endsOn, whoId, archived, stopped }: Kept): void {
  db.prepare(
    "UPDATE pauses SET starts_on = ?, ends_on = ?, who_id = ?, archived = ? WHERE id = ?",
  ).run(startsOn, endsOn, whoId, archived ? 1 : 0, id);
  db.prepare("DELETE FROM pause_chores WHERE pause_id = ?").run(id);
  keepStopped(db, id, stopped);
}

function keepStopped(db: Db, id: number, stopped: readonly number[]): void {
  const add = db.prepare(
    "INSERT INTO pause_chores (pause_id, chore_id) SELECT ?, id FROM chores WHERE id = ?",
  );
  for (const chore of stopped) add.run(id, chore);
}

const days = ({ startsOn, endsOn }: HousePause, today: string) =>
  startsOn === endsOn
    ? dayWord(startsOn, today)
    : `from ${dayWord(startsOn, today)} to ${dayWord(endsOn, today)}`;

function record(
  db: Db,
  actor: Actor,
  action: "create" | "update" | "end" | "restore",
  summary: string,
  before: HousePause | null,
  after: HousePause,
): void {
  recordChange(db, actor, { entity: "pause", entityId: after.id, action, summary }, before, after);
}
