// Every read and write of family data goes through here.
//
// Each write does three things in one transaction: it checks free text with
// the never-store guard, it changes the row, and it appends a history entry.
// The history log is what makes undo, the history page and a year-end review
// possible, so a write that skips it is a bug.

import { type BriefBlock, textsIn } from "../shared/briefBlocks.ts";
import { BRIEF_NAME } from "../shared/briefs.ts";
import { isYmd } from "../shared/calendarDates.ts";
import {
  type ChoreDates,
  datesFor,
  isMonthDay,
  taskWhenLabel,
  whenLabel,
} from "../shared/choreDates.ts";
import { LEARN_FROM, learnedMinutes, minutesLabel } from "../shared/estimate.ts";
import { POINTS_ENTITIES, withoutPoints } from "../shared/history.ts";
import type { Guess, Made, MadeFrom, MadeKind } from "../shared/made.ts";
import { guardWrite } from "../shared/neverStore.ts";
import {
  daysFrom,
  isLeftover,
  PLAN_DAYS_MAX,
  SHOW_DAYS_DEFAULT,
  showsIn,
} from "../shared/plans.ts";
import {
  choiceLabel,
  isSettingKey,
  type ResolvedSetting,
  SETTINGS,
  type SettingDef,
  type SettingKey,
  type SettingValue,
} from "../shared/settings.ts";
import { countChoresAndTasks, isFinished, isTask, isUnowned, upForGrabs } from "../shared/tasks.ts";
import {
  type AgentSpend,
  type Area,
  type AreaWithHealth,
  type Brief,
  type BriefKind,
  type BriefSource,
  type BriefTrigger,
  type Cadence,
  type CalendarChores,
  type Chore,
  type ChoreHandoff,
  type ChorePlan,
  type ChoreSession,
  type ChoreStep,
  type CompletedChore,
  type DaySpan,
  type DoneTotals,
  type Energy,
  EVERY_DAYS_MAX,
  EVERY_DAYS_MIN,
  type HighFive,
  type HistoryEntry,
  type PointBalance,
  type PointEntry,
  type Points,
  type SessionOutcome,
  type Summary,
  type Tag,
  type Timer,
  type User,
  type Via,
  type WaitEnd,
  type WaitsFor,
  type WhoDoes,
  weekdayName,
} from "../shared/types.ts";
import { circleLabel, findCircle, type Move, movesBehind } from "../shared/waits.ts";
import { completionPoints, pointsInfo } from "./bounty.ts";
import {
  addDays,
  closedNow,
  closedSince,
  daysBetween,
  dueNow,
  freshness,
  freshnessOf,
  isOpen,
  localDate,
  localMidnight,
  nextDueOn,
  projectDue,
  weekStart,
} from "./dates.ts";
import { type Db, transaction } from "./db.ts";
import { isWelcomeBack } from "./welcomeBack.ts";

export interface Actor {
  userId: number | null;
  via: Via;
  /** Where Cody is working, for what it makes. Only with via "cody". Left out means the chat. */
  from?: MadeFrom;
}

/**
 * What a new row stores about who made it: the values for `MADE_COLUMNS`. Null for a
 * person's own work. A reset and a plan are approved on a screen before they are
 * saved, so what they make counts as checked by that person.
 */
export function madeValues(actor: Actor, at: string, guessed: readonly Guess[] = []) {
  if (actor.via !== "cody") return [null, null, null, null, null] as const;
  const from = actor.from ?? "chat";
  const seen = from === "reset" || from === "plan";
  return [
    from,
    actor.userId,
    guessed.length > 0 ? JSON.stringify(guessed) : null,
    seen ? at : null,
    seen ? actor.userId : null,
  ] as const;
}
export const MADE_COLUMNS = "made_from, made_by, made_guess, checked_at, checked_by";

/** Who made a row, as the API says it. Null for a person's own work. */
export function toMade(row: Row): Made | null {
  if (row.made_from === null || row.made_from === undefined) return null;
  return {
    from: row.made_from as MadeFrom,
    byId: (row.made_by as number | null) ?? null,
    at: row.created_at as string,
    guessed: row.made_guess === null ? [] : (JSON.parse(row.made_guess as string) as Guess[]),
    checkedAt: (row.checked_at as string | null) ?? null,
    checkedById: (row.checked_by as number | null) ?? null,
  };
}

const TABLE: Record<MadeKind, string> = {
  area: "areas",
  chore: "chores",
  plan: "plans",
  note: "notes",
};

/**
 * Note that a person has looked at something Cody made. A plan takes its tasks along.
 * It returns whether there was anything to check. Call it inside the transaction of
 * the change that shows it, because it records nothing on its own.
 */
export function markChecked(db: Db, actor: Actor, kind: MadeKind, id: number, at = now()): boolean {
  if (actor.via !== "app") return false;
  const set =
    "SET checked_at = ?, checked_by = ? WHERE made_from IS NOT NULL AND checked_at IS NULL";
  const { changes } = db
    .prepare(`UPDATE ${TABLE[kind]} ${set} AND id = ?`)
    .run(at, actor.userId, id);
  if (kind === "plan") db.prepare(`UPDATE chores ${set} AND plan_id = ?`).run(at, actor.userId, id);
  return Number(changes) > 0;
}

/** Take back a check, and the ones a plan's tasks got with it. Used by undo. */
export function markUnchecked(db: Db, kind: MadeKind, id: number): void {
  const row = db.prepare(`SELECT checked_at FROM ${TABLE[kind]} WHERE id = ?`).get(id) as
    | { checked_at: string | null }
    | undefined;
  const clear = "SET checked_at = NULL, checked_by = NULL WHERE made_from IS NOT NULL";
  db.prepare(`UPDATE ${TABLE[kind]} ${clear} AND id = ?`).run(id);
  if (kind === "plan") {
    db.prepare(`UPDATE chores ${clear} AND plan_id = ? AND checked_at IS ?`).run(
      id,
      row?.checked_at ?? null,
    );
  }
}

export class NotFoundError extends Error {
  override name = "NotFoundError";
}

/** A chore whose fields don't fit together. A TypeError, so the API answers 400. */
export class ChoreInputError extends TypeError {
  override name = "ChoreInputError";
}

/** A tag change that can't happen, such as a second tag with the same name. */
export class TagError extends Error {
  override name = "TagError";
}

/** An area with a name another one has. */
export class AreaError extends Error {
  override name = "AreaError";
}

/** A wait that can't be made, because it would go round in a circle. */
export class WaitError extends Error {
  override name = "WaitError";
}

/** A change to a plan that can't happen, such as closing one twice. */
export class PlanError extends Error {
  override name = "PlanError";
}

type Row = Record<string, unknown>;

const now = () => new Date().toISOString();

function insertId(result: { lastInsertRowid: number | bigint }): number {
  return Number(result.lastInsertRowid);
}

/** The batch each database is in the middle of. `lead` is its first history entry. */
const batches = new WeakMap<Db, { lead: number | null; size: number }>();

/**
 * Run several writes as one action, in one transaction. The history page shows
 * them as one line, the summary of the first entry they record, with one undo
 * for them all. So make the write that names the action first. A batch inside
 * another joins it. An action that records one entry is an ordinary change.
 */
export function inBatch<T>(db: Db, run: () => T): T {
  if (batches.has(db)) return run();
  return transaction(db, () => {
    const batch: { lead: number | null; size: number } = { lead: null, size: 0 };
    batches.set(db, batch);
    try {
      const result = run();
      if (batch.size === 1) {
        db.prepare("UPDATE history SET batch_id = NULL WHERE id = ?").run(batch.lead);
      }
      return result;
    } finally {
      batches.delete(db);
    }
  });
}

/** Run a change, and say which history line undoes it. Null when it changed nothing. */
export function withUndo(db: Db, run: () => void): { undoId: number | null } {
  const last = () =>
    (db.prepare("SELECT COALESCE(MAX(id), 0) AS id FROM history").get() as { id: number }).id;
  return inBatch(db, () => {
    const before = last();
    run();
    return { undoId: last() > before ? before + 1 : null };
  });
}

/** The first history line each actor object wrote. A request has an actor object of its own. */
const firstLines = new WeakMap<Actor, number>();

/**
 * The history line that undoes what a request changed, or null when it changed nothing that
 * undo knows. A bigger change is one batch, and its first line stands for all of it.
 */
export function undoFor(db: Db, actor: Actor): number | null {
  const id = firstLines.get(actor);
  if (id === undefined) return null;
  const row = db.prepare("SELECT entity, action FROM history WHERE id = ?").get(id) as
    | { entity: string; action: string }
    | undefined;
  return row && isUndoable(row.entity, row.action) ? id : null;
}

/** Append a history entry. Call inside the same transaction as the change. */
export function recordChange(
  db: Db,
  actor: Actor,
  entry: { entity: string; entityId: number | null; action: string; summary: string },
  before: unknown = null,
  after: unknown = null,
): void {
  const id = insertId(
    db
      .prepare(
        `INSERT INTO history (at, actor_id, via, entity, entity_id, action, summary, before, after)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        now(),
        actor.userId,
        actor.via,
        entry.entity,
        entry.entityId,
        entry.action,
        entry.summary,
        before === null ? null : JSON.stringify(before),
        after === null ? null : JSON.stringify(after),
      ),
  );
  if (!firstLines.has(actor)) firstLines.set(actor, id);
  const batch = batches.get(db);
  if (batch) {
    batch.lead ??= id;
    batch.size++;
    db.prepare("UPDATE history SET batch_id = ? WHERE id = ?").run(batch.lead, id);
  }
}

/**
 * Puts the newest history line in one group with this person's last lines like it, if the
 * latest of those is not older than `withinMs`. So a trip to the store is one line with one
 * undo, and every change still has an entry of its own. Returns the id of the group's first
 * line, for its summary. In a bigger change that is under way it does nothing.
 */
export function groupChange(
  db: Db,
  actor: Actor,
  entity: string,
  actions: readonly string[],
  withinMs: number,
): number | null {
  if (batches.has(db)) return null;
  const { id } = db.prepare("SELECT MAX(id) AS id FROM history").get() as { id: number };
  const marks = actions.map(() => "?").join(", ");
  const last = db
    .prepare(
      `SELECT h.at, lead.id AS lead FROM history h
       JOIN history lead ON lead.id = COALESCE(h.batch_id, h.id)
       WHERE h.id = (SELECT MAX(id) FROM history WHERE id < ? AND entity = ? AND actor_id IS ?
                       AND via = ? AND action IN (${marks}))
         AND lead.entity = h.entity AND lead.action IN (${marks}) AND lead.undone_by IS NULL`,
    )
    .get(id, entity, actor.userId, actor.via, ...actions, ...actions) as
    | { at: string; lead: number }
    | undefined;
  if (!last || Date.now() - Date.parse(last.at) > withinMs) return id;
  db.prepare("UPDATE history SET batch_id = ? WHERE id IN (?, ?)").run(last.lead, last.lead, id);
  return last.lead;
}

// ---------------------------------------------------------------- users

function toUser(row: Row): User {
  return {
    id: row.id as number,
    name: row.name as string,
    tailscaleLogin: (row.tailscale_login as string | null) ?? null,
    color: row.color as string,
  };
}

export function listUsers(db: Db): User[] {
  return (db.prepare("SELECT * FROM users ORDER BY id").all() as Row[]).map(toUser);
}

export function getUser(db: Db, id: number): User | null {
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as Row | undefined;
  return row ? toUser(row) : null;
}

export function getUserByLogin(db: Db, login: string): User | null {
  const row = db
    .prepare("SELECT * FROM users WHERE tailscale_login = ? COLLATE NOCASE")
    .get(login) as Row | undefined;
  return row ? toUser(row) : null;
}

/**
 * The colours a new person gets, in order. Each one carries a white initial.
 * A person's colour marks them in the split bar and on every avatar, so two
 * people must never share one.
 */
export const PERSON_COLORS = [
  "#e4572e",
  "#2e86ab",
  "#3f8f5a",
  "#8e5ac8",
  "#c2185b",
  "#1b7f79",
  "#a0522d",
  "#5c6bc0",
] as const;

/** The first colour in the list that nobody has yet. */
function nextPersonColor(db: Db): string {
  const taken = new Set(listUsers(db).map((u) => u.color.toLowerCase()));
  const free = PERSON_COLORS.find((c) => !taken.has(c));
  return free ?? PERSON_COLORS[taken.size % PERSON_COLORS.length] ?? PERSON_COLORS[0];
}

export function createUser(
  db: Db,
  actor: Actor,
  input: { name: string; tailscaleLogin?: string | null; color?: string },
): User {
  guardWrite(input.name);
  return transaction(db, () => {
    const color = input.color ?? nextPersonColor(db);
    const id = insertId(
      db
        .prepare("INSERT INTO users (name, tailscale_login, color, created_at) VALUES (?, ?, ?, ?)")
        .run(input.name, input.tailscaleLogin ?? null, color, now()),
    );
    recordChange(db, actor, {
      entity: "user",
      entityId: id,
      action: "create",
      summary: `Added ${input.name}`,
    });
    return getUser(db, id) as User;
  });
}

export function userName(db: Db, id: number | null): string {
  if (id === null) return "nobody";
  return getUser(db, id)?.name ?? "someone";
}

// ---------------------------------------------------------------- areas

function toArea(row: Row): Area {
  return {
    id: row.id as number,
    name: row.name as string,
    ownerId: (row.owner_id as number | null) ?? null,
    description: (row.description as string | null) ?? "",
    made: toMade(row),
  };
}

export function listAreas(db: Db): Area[] {
  return (db.prepare("SELECT * FROM areas WHERE archived = 0 ORDER BY name").all() as Row[]).map(
    toArea,
  );
}

/**
 * A name is unique in the table, and a removed area keeps its row. So a removed one
 * gives its name up to an area that needs it. One that is still there keeps it.
 */
function freeAreaName(db: Db, name: string, ownId: number | null = null): void {
  const key = name.toLowerCase();
  const taken = listAreas(db).find((a) => a.id !== ownId && a.name.toLowerCase() === key);
  if (taken) throw new AreaError(`There is already an area called ${taken.name}.`);
  db.prepare(
    "UPDATE areas SET name = name || ' (removed ' || id || ')' WHERE archived = 1 AND name = ?",
  ).run(name);
}

/** Every area with its health, worked out now from its chores. */
export function listAreasWithHealth(db: Db, timezone: string, at = new Date()): AreaWithHealth[] {
  const byArea = new Map<number, number[]>();
  for (const chore of listChores(db, timezone, null, at)) {
    // Nobody can do a chore that waits, so it doesn't count against its area.
    if (chore.waiting) continue;
    const fresh = freshness(chore, at, timezone);
    if (chore.areaId === null || fresh === null) continue;
    byArea.set(chore.areaId, [...(byArea.get(chore.areaId) ?? []), fresh]);
  }
  return listAreas(db).map((area) => {
    const values = byArea.get(area.id);
    const health = values ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
    return { ...area, health };
  });
}

function getArea(db: Db, id: number): Area {
  const row = db.prepare("SELECT * FROM areas WHERE id = ? AND archived = 0").get(id) as
    | Row
    | undefined;
  if (!row) throw new NotFoundError(`No area ${id}`);
  return toArea(row);
}

export function createArea(
  db: Db,
  actor: Actor,
  input: { name: string; ownerId: number | null; description?: string },
): Area {
  guardWrite(input.name, input.description);
  return transaction(db, () => {
    freeAreaName(db, input.name);
    const at = now();
    const id = insertId(
      db
        .prepare(
          `INSERT INTO areas (name, owner_id, description, created_at, ${MADE_COLUMNS})
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(input.name, input.ownerId, input.description ?? "", at, ...madeValues(actor, at)),
    );
    const area = getArea(db, id);
    recordChange(
      db,
      actor,
      {
        entity: "area",
        entityId: id,
        action: "create",
        summary: `Added the ${area.name} area, owned by ${userName(db, area.ownerId)}`,
      },
      null,
      area,
    );
    return area;
  });
}

export function updateArea(
  db: Db,
  actor: Actor,
  id: number,
  input: { name?: string; ownerId?: number | null; description?: string },
): Area {
  guardWrite(input.name, input.description);
  return transaction(db, () => {
    const before = getArea(db, id);
    const name = input.name ?? before.name;
    const ownerId = input.ownerId === undefined ? before.ownerId : input.ownerId;
    const description = input.description ?? before.description;
    if (name !== before.name) freeAreaName(db, name, id);
    markChecked(db, actor, "area", id);
    db.prepare("UPDATE areas SET name = ?, owner_id = ?, description = ? WHERE id = ?").run(
      name,
      ownerId,
      description,
      id,
    );
    const after = getArea(db, id);
    const summary =
      before.ownerId !== after.ownerId
        ? `${after.name} moved from ${userName(db, before.ownerId)} to ${userName(db, after.ownerId)}`
        : before.name !== after.name
          ? `Renamed ${before.name} to ${after.name}`
          : `Changed what ${after.name} covers`;
    recordChange(
      db,
      actor,
      { entity: "area", entityId: id, action: "update", summary },
      before,
      after,
    );
    return after;
  });
}

/**
 * Remove an area. Its chores stay, with no area. It is one line in the history, and
 * one undo puts them all back.
 */
export function archiveArea(db: Db, actor: Actor, timezone: string, id: number): void {
  inBatch(db, () => {
    const before = getArea(db, id);
    const chores = listChores(db, timezone, actor.userId).filter((c) => c.areaId === id);
    const stay = chores.length === 0 ? "" : ". Its chores and tasks stay, with no area";
    recordChange(
      db,
      actor,
      {
        entity: "area",
        entityId: id,
        action: "archive",
        summary: `Removed the ${before.name} area${stay}`,
      },
      before,
    );
    for (const chore of chores) {
      updateChore(db, actor, timezone, chore.id, { areaId: null }, { lateDays: "keep" });
    }
    db.prepare("UPDATE areas SET archived = 1 WHERE id = ?").run(id);
  });
}

/**
 * Bring back a removed area. Used by undo. If another area took its name meanwhile,
 * it comes back as "Garage (removed 4)".
 */
export function restoreArea(db: Db, actor: Actor, id: number): Area {
  return transaction(db, () => {
    db.prepare("UPDATE areas SET archived = 0 WHERE id = ?").run(id);
    const area = getArea(db, id);
    recordChange(db, actor, {
      entity: "area",
      entityId: id,
      action: "restore",
      summary: `Brought back the ${area.name} area`,
    });
    return area;
  });
}

// ---------------------------------------------------------------- chores

const CHORE_SELECT = `
  SELECT c.*, a.id AS live_area_id, a.owner_id AS area_owner_id,
         (SELECT done_at FROM completions WHERE chore_id = c.id ORDER BY done_at DESC LIMIT 1) AS last_done_at,
         (SELECT user_id FROM completions WHERE chore_id = c.id ORDER BY done_at DESC LIMIT 1) AS last_done_by,
         (SELECT p.id FROM points p JOIN completions k ON k.id = p.completion_id
          WHERE k.chore_id = c.id ORDER BY p.created_at DESC, p.id DESC LIMIT 1) AS last_paid_id,
         h.id AS handoff_id, h.from_id AS handoff_from, h.to_id AS handoff_to,
         h.state AS handoff_state,
         pl.id AS live_plan_id, pl.title AS plan_title, pl.event_on AS plan_event_on,
         pl.ends_on AS plan_ends_on
  FROM chores c LEFT JOIN areas a ON a.id = c.area_id AND a.archived = 0
  LEFT JOIN plans pl ON pl.id = c.plan_id AND pl.archived = 0
  LEFT JOIN handoffs h ON h.chore_id = c.id AND h.state IN ('asked', 'accepted')
`;

/** A chore row with its newest payment, for the once-per-window check and the receipt. */
const CHORE_WITH_PAID = `
  SELECT w.*, lp.user_id AS last_paid_by, lp.amount AS last_paid_amount,
         lp.created_at AS last_paid_at
  FROM (${CHORE_SELECT}) w LEFT JOIN points lp ON lp.id = w.last_paid_id
`;

interface StepRow {
  id: number;
  chore_id: number;
  text: string;
  done_at: string | null;
}

/** Each chore's steps in order, for one chore or for all of them. */
function stepRows(db: Db, choreId?: number): Map<number, StepRow[]> {
  const sql = "SELECT id, chore_id, text, done_at FROM chore_steps";
  const rows = (choreId === undefined
    ? db.prepare(`${sql} ORDER BY chore_id, position`).all()
    : db
        .prepare(`${sql} WHERE chore_id = ? ORDER BY position`)
        .all(choreId)) as unknown as StepRow[];
  const out = new Map<number, StepRow[]>();
  for (const row of rows) out.set(row.chore_id, [...(out.get(row.chore_id) ?? []), row]);
  return out;
}

/**
 * Whether a tick counts in the chore's current round. Ticks stay while the
 * chore is done. Once it comes due again, a tick from before its last
 * completion is a tick from the last round, so the step resets.
 */
function stepDone(doneAt: string | null, due: boolean, lastDoneAt: string | null): boolean {
  if (doneAt === null) return false;
  if (!due || lastDoneAt === null) return true;
  return doneAt > lastDoneAt;
}

/**
 * Each chore's learned estimate in whole minutes, keyed by chore id. Reads the
 * newest `LEARN_FROM` sessions that ended with done, in one query for every
 * chore. Stopped and expired sessions never count. A chore with too few done
 * sessions is left out.
 */
function learnedEstimates(db: Db, choreId?: number): Map<number, number> {
  const one = choreId === undefined ? "" : "AND chore_id = ?";
  const rows = db
    .prepare(
      `SELECT chore_id, started_at, ended_at FROM (
         SELECT chore_id, started_at, ended_at,
                ROW_NUMBER() OVER (PARTITION BY chore_id ORDER BY ended_at DESC, id DESC) AS n
         FROM chore_sessions WHERE outcome = 'done' ${one}
       ) WHERE n <= ? ORDER BY chore_id, n`,
    )
    .all(...(choreId === undefined ? [] : [choreId]), LEARN_FROM) as Row[];
  const lengths = new Map<number, number[]>();
  for (const row of rows) {
    const id = row.chore_id as number;
    const ms = Date.parse(row.ended_at as string) - Date.parse(row.started_at as string);
    lengths.set(id, [...(lengths.get(id) ?? []), ms]);
  }
  const estimates = new Map<number, number>();
  for (const [id, newestFirst] of lengths) {
    const minutes = learnedMinutes(newestFirst);
    if (minutes !== null) estimates.set(id, minutes);
  }
  return estimates;
}

/**
 * Everyone in order for each chore that takes turns, and whose turn it is comes first.
 * The turn goes to whoever did it longest ago, so doing someone's turn for them never
 * costs you yours. Until somebody has done it, its usual person goes first.
 */
function turnOrders(db: Db, choreId?: number): Map<number, number[]> {
  const one = choreId === undefined ? "" : "AND c.id = ?";
  const rows = db
    .prepare(
      `SELECT c.id AS chore_id, u.id AS user_id,
              (SELECT MAX(k.done_at) FROM completions k
               WHERE k.chore_id = c.id AND k.user_id = u.id AND k.done_at > c.turns_at) AS last_at
       FROM chores c CROSS JOIN users u
       LEFT JOIN areas a ON a.id = c.area_id AND a.archived = 0
       WHERE c.who_does = 'turns' AND c.archived = 0 ${one}
       ORDER BY c.id, last_at IS NOT NULL, last_at,
                u.id IS NOT COALESCE(c.assignee_id, a.owner_id), u.id`,
    )
    .all(...(choreId === undefined ? [] : [choreId])) as Row[];
  const orders = new Map<number, number[]>();
  for (const row of rows) {
    const id = row.chore_id as number;
    orders.set(id, [...(orders.get(id) ?? []), row.user_id as number]);
  }
  return orders;
}

/** Everybody who has a copy of a chore, by the id the copies share. One copy alone isn't shared. */
function peopleTogether(db: Db): Map<number, number[]> {
  const rows = db
    .prepare(
      `SELECT shared_id, assignee_id FROM chores
       WHERE shared_id IS NOT NULL AND archived = 0 AND who_does = 'owner' AND assignee_id IS NOT NULL
       ORDER BY assignee_id`,
    )
    .all() as Row[];
  const people = new Map<number, number[]>();
  for (const row of rows) {
    const id = row.shared_id as number;
    people.set(id, [...new Set([...(people.get(id) ?? []), row.assignee_id as number])]);
  }
  return people;
}

/** The people who each do this one for themselves. Null for a chore that is one person's. */
function togetherOf(row: Row, people: ReadonlyMap<number, number[]>): Chore["together"] {
  const id = (row.shared_id as number | null) ?? null;
  const all = id === null || row.who_does !== "owner" ? undefined : people.get(id);
  return id === null || all === undefined || all.length < 2 ? null : { id, people: all };
}

/** Who has this round when nobody took it over. */
function usualPerson(row: Row, turnOrder: readonly number[]): number | null {
  if (row.who_does === "either") return null;
  if (row.who_does === "turns") return turnOrder[0] ?? null;
  return (row.assignee_id as number | null) ?? (row.area_owner_id as number | null) ?? null;
}

/** The day someone moved this round to. Null once the chore was done after that. */
function movedDay(row: Row): string | null {
  const at = (row.moved_at as string | null) ?? null;
  const lastDoneAt = (row.last_done_at as string | null) ?? null;
  if (at === null || (lastDoneAt !== null && lastDoneAt >= at)) return null;
  return row.moved_to as string;
}

/** A chore from its row. Its waits are still empty: `withWaits` adds them. */
function toChore(
  row: Row,
  at: Date,
  timezone: string,
  viewerId: number | null,
  learned: number | null,
  steps: StepRow[],
  tags: Tag[],
  waited: readonly DaySpan[],
  paused: readonly DaySpan[],
  turnOrder: number[],
  together: Chore["together"],
): Chore {
  const assigneeId = (row.assignee_id as number | null) ?? null;
  const cadence = row.cadence as Cadence;
  const everyDays = (row.every_days as number | null) ?? null;
  const weekday = (row.weekday as number | null) ?? null;
  const lastDoneAt = (row.last_done_at as string | null) ?? null;
  const createdAt = row.created_at as string;
  const dates: ChoreDates = {
    startsOn: (row.starts_on as string | null) ?? null,
    endsOn: (row.ends_on as string | null) ?? null,
    seasonFrom: (row.season_from as string | null) ?? null,
    seasonTo: (row.season_to as string | null) ?? null,
    dueOn: (row.due_on as string | null) ?? null,
  };
  /** By its own rules, as if nobody had moved this round. */
  const ruled = {
    ...{ cadence, everyDays, weekday, lastDoneAt, createdAt, ...dates },
    ...(waited.length > 0 ? { waited: [...waited] } : {}),
    ...(paused.length > 0 ? { paused: [...paused] } : {}),
  };
  const movedTo = movedDay(row);
  const dated = { ...ruled, movedTo };
  const typed = (row.estimate_minutes as number | null) ?? null;
  const handoff: ChoreHandoff | null =
    row.handoff_id === null || row.handoff_id === undefined
      ? null
      : {
          id: row.handoff_id as number,
          fromId: (row.handoff_from as number | null) ?? null,
          toId: (row.handoff_to as number | null) ?? null,
          state: row.handoff_state as "asked" | "accepted",
        };
  // A task brought back while its plan is still removed stands on its own.
  const plan: ChorePlan | null =
    row.live_plan_id === null || row.live_plan_id === undefined
      ? null
      : {
          id: row.live_plan_id as number,
          title: row.plan_title as string,
          eventOn: row.plan_event_on as string,
          endsOn: row.plan_ends_on as string,
          dueOffset: (row.due_offset as number | null) ?? null,
          showDays: row.show_days as number,
        };
  const due =
    dueNow(dated, at, timezone) && !isLeftover({ ...dated, plan }, localDate(at, timezone));
  // Whoever accepted a handoff carries the chore until it is done.
  const coveredBy = handoff?.state === "accepted" ? handoff.toId : null;
  const effectiveAssigneeId = coveredBy ?? usualPerson(row, turnOrder);
  const energy = row.energy as Energy;
  // The learned number replaces a typed guess once there is enough data.
  const estimateMinutes = learned ?? typed;
  const estimateSource = learned !== null ? "learned" : typed !== null ? "typed" : null;
  const paidAt = (row.last_paid_at as string | null) ?? null;
  const lastPaid =
    paidAt === null
      ? null
      : {
          userId: (row.last_paid_by as number | null) ?? null,
          amount: row.last_paid_amount as number,
          at: paidAt,
        };
  return {
    id: row.id as number,
    title: row.title as string,
    // One brought back while its area is still removed has no area.
    areaId: (row.live_area_id as number | null) ?? null,
    assigneeId,
    effectiveAssigneeId,
    whoDoes: row.who_does as WhoDoes,
    turnOrder,
    cadence,
    everyDays,
    weekday,
    ...dates,
    flexible: row.flexible === 1,
    tags,
    energy,
    firstStep: (row.first_step as string | null) ?? null,
    description: (row.description as string | null) ?? null,
    together,
    steps: steps.map(
      (s): ChoreStep => ({ id: s.id, text: s.text, done: stepDone(s.done_at, due, lastDoneAt) }),
    ),
    lastDoneAt,
    lastDoneBy: (row.last_done_by as number | null) ?? null,
    due,
    waiting: false,
    ...(ruled.waited ? { waited: ruled.waited } : {}),
    ...(ruled.paused ? { paused: ruled.paused } : {}),
    movedTo,
    movedFrom: movedTo === null ? null : nextDueOn(ruled, timezone, at),
    waitsFor: [],
    holdsUp: [],
    // Someone can finish a task before its first day. Then it waits for nothing.
    closed: isFinished(dated) ? null : closedNow(ruled, at, timezone),
    freshness: freshnessOf(ruled, at, timezone),
    createdAt,
    points: pointsInfo(
      {
        ...dated,
        ...{ plan, lastPaid, energy, estimateMinutes, estimateSource, tags, effectiveAssigneeId },
      },
      viewerId,
      at,
      timezone,
    ),
    estimateMinutes,
    estimateSource,
    typedEstimateMinutes: typed,
    plan,
    handoff,
    made: toMade(row),
  };
}

/**
 * Every active chore. `viewerId` is the person looking: each chore's points
 * are what that person would earn, since only someone other than the owner
 * gets the rescue line. Null means nobody in particular.
 */
export function listChores(
  db: Db,
  timezone: string,
  viewerId: number | null,
  at = new Date(),
): Chore[] {
  const steps = stepRows(db);
  const tags = choreTags(db);
  const learned = learnedEstimates(db);
  const waited = waitedSpans(db, timezone, at);
  const paused = pausedSpans(db);
  const turns = turnOrders(db);
  const together = peopleTogether(db);
  const chores = (
    db.prepare(`${CHORE_WITH_PAID} WHERE w.archived = 0 ORDER BY w.title`).all() as Row[]
  ).map((row) =>
    toChore(
      row,
      at,
      timezone,
      viewerId,
      learned.get(row.id as number) ?? null,
      steps.get(row.id as number) ?? [],
      tags.get(row.id as number) ?? [],
      waited.get(row.id as number) ?? [],
      paused.get(row.id as number) ?? [],
      turns.get(row.id as number) ?? [],
      togetherOf(row, together),
    ),
  );
  const links = waitRows(db);
  const byId = new Map(chores.map((c) => [c.id, c]));
  return chores.map((chore) => withWaits(chore, links, byId));
}

/** Tasks, and weekly and every-N-days chores, on the days they fall due, for the Calendar page. */
export function choresByDay(
  db: Db,
  timezone: string,
  from: string,
  days: number,
  viewerId: number | null,
  at = new Date(),
): CalendarChores {
  const today = localDate(at, timezone);
  const chores = listChores(db, timezone, viewerId, at);
  // What is left of a plan that is over is not on any day. The plan's card asks about it.
  const dated = chores.filter((c) => !isLeftover(c, today));
  return {
    today,
    days: projectDue(dated, from, days, at, timezone).map(({ date, due }) => ({
      date,
      chores: due
        // One that waits for something can't be done yet, so it isn't overdue.
        .map(({ item, overdue }) => ({ chore: item, overdue: overdue && !item.waiting }))
        .sort((a, b) => Number(b.overdue) - Number(a.overdue)),
    })),
    dailyDue: chores.filter((c) => c.cadence === "daily" && c.due).length,
  };
}

/** One active chore, with its points for `viewerId`. */
export function getChore(
  db: Db,
  id: number,
  timezone: string,
  viewerId: number | null,
  at = new Date(),
): Chore {
  const row = db.prepare(`${CHORE_WITH_PAID} WHERE w.id = ? AND w.archived = 0`).get(id) as
    | Row
    | undefined;
  if (!row) throw new NotFoundError(`No chore ${id}`);
  const waited = waitedSpans(db, timezone, at);
  const paused = pausedSpans(db);
  const together = peopleTogether(db);
  const chore = toChore(
    row,
    at,
    timezone,
    viewerId,
    learnedEstimates(db, id).get(id) ?? null,
    stepRows(db, id).get(id) ?? [],
    choreTags(db, id).get(id) ?? [],
    waited.get(id) ?? [],
    paused.get(id) ?? [],
    turnOrders(db, id).get(id) ?? [],
    togetherOf(row, together),
  );
  const links = waitRows(db, id);
  if (links.length === 0) return chore;
  const others = links.map((l) => (l.chore_id === id ? l.waits_for_id : l.chore_id));
  const rows = db
    .prepare(
      `${CHORE_WITH_PAID} WHERE w.archived = 0 AND w.id IN (${others.map(() => "?").join(", ")})`,
    )
    .all(...others) as Row[];
  const turns = turnOrders(db);
  return withWaits(
    chore,
    links,
    new Map(
      rows.map((r) => {
        const otherId = r.id as number;
        const spans = waited.get(otherId) ?? [];
        const still = paused.get(otherId) ?? [];
        const order = turns.get(otherId) ?? [];
        const other = toChore(r, at, timezone, viewerId, null, [], [], spans, still, order, null);
        return [otherId, other] as const;
      }),
    ),
  );
}

interface WaitRow {
  chore_id: number;
  waits_for_id: number;
  late_days: number;
  created_at: string;
}

/** Every link, or the ones on either side of one chore. */
function waitRows(db: Db, choreId?: number): WaitRow[] {
  const sql = "SELECT chore_id, waits_for_id, late_days, created_at FROM chore_waits";
  return (choreId === undefined
    ? db.prepare(sql).all()
    : db
        .prepare(`${sql} WHERE chore_id = ? OR waits_for_id = ?`)
        .all(choreId, choreId)) as unknown as WaitRow[];
}

/** The spells each chore stood still, or will, because the house is paused. */
function pausedSpans(db: Db): Map<number, DaySpan[]> {
  const out = new Map<number, DaySpan[]>();
  const rows = db
    .prepare(
      `SELECT c.chore_id, p.starts_on, p.ends_on FROM pause_chores c
       JOIN pauses p ON p.id = c.pause_id WHERE p.archived = 0`,
    )
    .all() as Row[];
  for (const row of rows) {
    const span: DaySpan = [row.starts_on as string, addDays(row.ends_on as string, 1)];
    const id = row.chore_id as number;
    out.set(id, [...(out.get(id) ?? []), span]);
  }
  return out;
}

/**
 * The spells each chore spent waiting for another, so those days never count as late.
 * A spell starts when the link was made, and ends on the day the other chore was
 * done, was removed or stopped running, or when someone took the link off. One that
 * still holds the chore up lasts until today.
 *
 * Only the current round matters, so it reads what happened since the chore was last
 * done. History keeps the links that were taken off and the day a chore was removed.
 * Only chores have an "unwait", and naming the entity too would skip the index for it.
 */
function waitedSpans(db: Db, timezone: string, at: Date): Map<number, DaySpan[]> {
  const rows = db
    .prepare(
      `WITH links AS (
         SELECT chore_id, waits_for_id, created_at, NULL AS off_at FROM chore_waits
         UNION ALL
         SELECT entity_id, json_extract(before, '$.waitsForId'), json_extract(before, '$.createdAt'), at
         FROM history WHERE action = 'unwait'
       ), rounds AS (
         SELECT l.*, (SELECT MAX(done_at) FROM completions WHERE chore_id = l.chore_id) AS last_done
         FROM links l JOIN chores c ON c.id = l.chore_id AND c.archived = 0
       )
       SELECT r.chore_id, r.waits_for_id, r.created_at, r.off_at,
              f.cadence, f.starts_on, f.ends_on, f.season_from, f.season_to,
              (SELECT MIN(k.done_at) FROM completions k WHERE k.chore_id = f.id AND (
                 f.cadence = 'once' OR k.done_at > r.last_done
                 OR (r.last_done IS NULL AND k.done_at >= r.created_at))) AS done_since,
              CASE WHEN f.archived = 1 THEN
                (SELECT MAX(h.at) FROM history h
                 WHERE h.entity = 'chore' AND h.entity_id = f.id AND h.action = 'archive')
              END AS gone_at
       FROM rounds r JOIN chores f ON f.id = r.waits_for_id`,
    )
    .all() as Row[];
  const today = localDate(at, timezone);
  const paused = pausedSpans(db);
  const out = new Map<number, DaySpan[]>();
  for (const row of rows) {
    const from = localDate(new Date(row.created_at as string), timezone);
    const ends = [row.off_at, row.done_since, row.gone_at].flatMap((iso) =>
      iso === null ? [] : [localDate(new Date(iso as string), timezone)],
    );
    const runs = {
      startsOn: row.starts_on as string | null,
      endsOn: row.ends_on as string | null,
      seasonFrom: row.season_from as string | null,
      seasonTo: row.season_to as string | null,
      paused: paused.get(row.waits_for_id as number),
    };
    // A task that only doesn't show yet still holds things up.
    if (row.cadence !== "once" && !isOpen(runs, today)) ends.push(closedSince(runs, today) ?? from);
    const until = [today, ...ends].sort()[0] ?? today;
    if (until <= from) continue;
    const id = row.chore_id as number;
    out.set(id, [...(out.get(id) ?? []), [from, until]]);
  }
  return out;
}

/**
 * Whether `first` is done as far as `then` is concerned. A task is done once, for
 * good. A repeating chore must be done since `then` was last done, or since the
 * link was made if it never was.
 */
function doneFor(then: Chore, first: Chore, linkedAt: string): boolean {
  if (first.lastDoneAt === null) return false;
  if (isTask(first)) return true;
  return isTask(then) || then.lastDoneAt === null
    ? first.lastDoneAt >= linkedAt
    : first.lastDoneAt > then.lastDoneAt;
}

/** What is left first, then the soonest due, then by name. */
function byWaitOrder(a: WaitEnd, b: WaitEnd): number {
  return (
    Number(a.done) - Number(b.done) ||
    (a.dueOn ?? "~").localeCompare(b.dueOn ?? "~") ||
    a.title.localeCompare(b.title) ||
    a.id - b.id
  );
}

/**
 * A chore with both sides of its waits, and whether one of them holds it up
 * (issue 200). `byId` holds the chores at the other ends as `toChore` made them.
 * A removed one isn't there, so it shows nowhere and holds nothing up.
 */
function withWaits(
  chore: Chore,
  links: readonly WaitRow[],
  byId: ReadonlyMap<number, Chore>,
): Chore {
  const end = (other: Chore, done: boolean, holding: boolean): WaitEnd => ({
    id: other.id,
    title: other.title,
    effectiveAssigneeId: other.effectiveAssigneeId,
    cadence: other.cadence,
    startsOn: other.startsOn,
    closed: other.closed,
    dueOn: other.points.dueOn,
    done,
    holding,
  });
  // A chore that ended or is out of season holds nothing up. A task that only
  // doesn't show yet still has to be done.
  const holds = (first: Chore, then: Chore, linkedAt: string) =>
    !isFinished(then) &&
    !doneFor(then, first, linkedAt) &&
    (isTask(first) || first.closed === null);

  const waitsFor: WaitsFor[] = [];
  const holdsUp: WaitEnd[] = [];
  for (const link of links) {
    const at = link.created_at;
    if (link.chore_id === chore.id) {
      const first = byId.get(link.waits_for_id);
      if (!first) continue;
      const line = end(first, doneFor(chore, first, at), holds(first, chore, at));
      waitsFor.push({ ...line, lateDays: link.late_days });
    } else if (link.waits_for_id === chore.id) {
      const then = byId.get(link.chore_id);
      if (!then) continue;
      const done = then.lastDoneAt !== null && !then.due && (isTask(then) || then.closed === null);
      holdsUp.push(end(then, done, holds(chore, then, at)));
    }
  }
  // A task that doesn't show yet waits too. A repeating chore waits only once
  // its own dates say it is time.
  const waiting = waitsFor.some((w) => w.holding) && (isTask(chore) || chore.due);
  return {
    ...chore,
    waitsFor: waitsFor.sort(byWaitOrder),
    holdsUp: holdsUp.sort(byWaitOrder),
    waiting,
    due: chore.due && !waiting,
    freshness: waiting ? null : chore.freshness,
    // It gains nothing by waiting, so tomorrow pays what today does.
    points: waiting ? { ...chore.points, tomorrow: chore.points.now } : chore.points,
  };
}

/**
 * The days a chore runs, from `ChoreDates`, are optional here. Leaving one
 * out of a new chore means no limit.
 */
export interface ChoreInput extends Partial<ChoreDates> {
  title: string;
  areaId: number | null;
  assigneeId: number | null;
  /**
   * Who each round belongs to. The owner's unless set, and always for a task. Giving the
   * chore to another person ends turns, unless this says otherwise.
   */
  whoDoes?: WhoDoes;
  cadence: Cadence;
  /** Required for an `every` chore, from 2 to 30. Ignored for the others. */
  everyDays?: number | null;
  /**
   * The day a weekly chore falls on, 0 for Sunday. Null for a weekly chore
   * that counts 7 days from the last time. Ignored for the others.
   */
  weekday?: number | null;
  /** Only a repeating chore can be flexible. Ignored for a task. */
  flexible?: boolean;
  /** The chore's tags, all of them. Every id must be a tag that exists. */
  tagIds?: readonly number[];
  energy?: Energy;
  /** Up to 100 characters. Blank or null clears it. */
  firstStep?: string | null;
  /** Up to CHORE_DESCRIPTION_MAX characters, in lines. Blank or null clears it. */
  description?: string | null;
  /** A person's guess in whole minutes. Null clears it. */
  typedEstimateMinutes?: number | null;
  /**
   * The plan a task belongs to. Null for none. Ignored for a repeating chore. A
   * task in a plan always has a due day, and shows `showDays` before it, so
   * `startsOn` follows. With no date at all, it is due on the event's day.
   */
  planId?: number | null;
  /** Days from the event to the due day, negative for before. Null for an exact `dueOn`. */
  dueOffset?: number | null;
  /** How many days before its due day a plan's task first shows. 7 unless set. */
  showDays?: number | null;
  /** The fields Cody filled in without being told. Only for a new one that Cody makes. */
  guessed?: readonly Guess[];
}

/** Where a task sits in a plan, as `chores` stores it, and the days that follow from it. */
interface PlanFields {
  planId: number | null;
  dueOffset: number | null;
  showDays: number | null;
  startsOn?: string;
  dueOn?: string;
}

const NO_PLAN: PlanFields = { planId: null, dueOffset: null, showDays: null };

/**
 * Work out a plan task's dates. A `dueOffset` counts from the event, else
 * `dueOn` is an exact date. Throws a NotFoundError for a plan that is gone, and
 * a ChoreInputError for days that make no sense.
 */
function planFields(
  db: Db,
  cadence: Cadence,
  input: Pick<ChoreInput, "planId" | "dueOffset" | "showDays" | "startsOn" | "dueOn">,
  /** The plan it is in now. A task can stay in a closed plan, but not join one. */
  wasIn: number | null = null,
): PlanFields {
  const planId = input.planId ?? null;
  if (planId === null || cadence !== "once") return NO_PLAN;
  const plan = db
    .prepare("SELECT title, event_on, closed_at FROM plans WHERE id = ? AND archived = 0")
    .get(planId) as { title: string; event_on: string; closed_at: string | null } | undefined;
  if (plan?.closed_at && planId !== wasIn) {
    throw new PlanError(`${plan.title} is closed, so nothing can be added to it.`);
  }
  if (!plan) throw new NotFoundError("That plan isn't here any more.");
  const exact = input.dueOn ?? null;
  const dueOffset = input.dueOffset ?? (exact === null ? 0 : null);
  if (
    dueOffset !== null &&
    !(Number.isInteger(dueOffset) && Math.abs(dueOffset) <= PLAN_DAYS_MAX)
  ) {
    throw new ChoreInputError(`A plan's task is at most ${PLAN_DAYS_MAX} days from the event.`);
  }
  if (dueOffset === null && (exact === null || !isYmd(exact))) {
    throw new ChoreInputError('"Due by" is a real day, written YYYY-MM-DD.');
  }
  const dueOn = dueOffset === null ? (exact as string) : addDays(plan.event_on, dueOffset);
  const showDays =
    input.showDays ??
    (input.startsOn && isYmd(input.startsOn) ? daysFrom(input.startsOn, dueOn) : SHOW_DAYS_DEFAULT);
  if (!Number.isInteger(showDays) || showDays < 0 || showDays > PLAN_DAYS_MAX) {
    throw new ChoreInputError(
      `A plan's task shows from 0 to ${PLAN_DAYS_MAX} days before it is due.`,
    );
  }
  return { planId, dueOffset, showDays, startsOn: addDays(dueOn, -showDays), dueOn };
}

/**
 * The interval, weekday and flexible flag a chore stores for its cadence.
 * Only an `every` chore keeps an interval, only a weekly chore keeps a
 * weekday, and a task is never flexible. Throws a ChoreInputError
 * for a missing or out-of-range interval, or a weekday that isn't 0 to 6.
 */
function repeatFields(
  cadence: Cadence,
  everyDays: number | null | undefined,
  weekday: number | null | undefined,
  flexible: boolean | undefined,
): { everyDays: number | null; weekday: number | null; flexible: boolean } {
  if (cadence === "once") return { everyDays: null, weekday: null, flexible: false };
  if (cadence === "weekly") {
    if (weekday != null && !(Number.isInteger(weekday) && weekday >= 0 && weekday <= 6)) {
      throw new ChoreInputError("A weekly chore's day is 0 for Sunday to 6 for Saturday.");
    }
    return { everyDays: null, weekday: weekday ?? null, flexible: flexible ?? false };
  }
  if (cadence !== "every") return { everyDays: null, weekday: null, flexible: flexible ?? false };
  if (
    typeof everyDays !== "number" ||
    !Number.isInteger(everyDays) ||
    everyDays < EVERY_DAYS_MIN ||
    everyDays > EVERY_DAYS_MAX
  ) {
    throw new ChoreInputError(
      `A chore that repeats every few days needs a number of days from ${EVERY_DAYS_MIN} to ${EVERY_DAYS_MAX}.`,
    );
  }
  return { everyDays, weekday: null, flexible: flexible ?? false };
}

/**
 * The dates a chore stores: "Show from" and "Due by" for a task, and the days
 * it runs for a repeating chore. Throws a ChoreInputError for a day that
 * doesn't exist, a due day or an end before the start, half a season, or exact
 * dates and a season together.
 */
function dateFields(cadence: Cadence, input: Partial<ChoreDates>): ChoreDates {
  const dates = datesFor(cadence, input);
  const { startsOn, endsOn, seasonFrom, seasonTo, dueOn } = dates;
  if (cadence === "once") {
    if ([startsOn, dueOn].some((d) => d !== null && !isYmd(d))) {
      throw new ChoreInputError('"Show from" and "Due by" are real days, written YYYY-MM-DD.');
    }
    if (startsOn !== null && dueOn !== null && dueOn < startsOn) {
      throw new ChoreInputError("A task can't be due before the day it first shows.");
    }
    return dates;
  }
  if ([startsOn, endsOn].some((d) => d !== null && !isYmd(d))) {
    throw new ChoreInputError("A start or end date is a real day, written YYYY-MM-DD.");
  }
  if ([seasonFrom, seasonTo].some((d) => d !== null && !isMonthDay(d))) {
    throw new ChoreInputError("A season's first and last day are real days, written MM-DD.");
  }
  if (startsOn !== null && endsOn !== null && endsOn < startsOn) {
    throw new ChoreInputError("A chore can't end before it starts.");
  }
  if ((seasonFrom === null) !== (seasonTo === null)) {
    throw new ChoreInputError("A season needs a first day and a last day.");
  }
  if (seasonFrom !== null && (startsOn !== null || endsOn !== null)) {
    throw new ChoreInputError("A chore has exact dates or a season, not both.");
  }
  return dates;
}

/**
 * "now runs April 1 to October 31", "now has no start or end date". For a task,
 * "now shows from June 1, 2027, due by June 5, 2027", "is now due by June 5,
 * 2027" or "now has no dates". For history summaries.
 */
function whenItRuns(chore: Chore): string {
  if (isTask(chore)) {
    const label = taskWhenLabel(chore);
    if (label === "No dates") return "now has no dates";
    return label.replace(/^Show /, "now shows ").replace(/^Due /, "is now due ");
  }
  const label = whenLabel(chore);
  if (label === "Always") return "now has no start or end date";
  return `now runs ${label.replace(/^(From|Until)/, (word) => word.toLowerCase())}`;
}

/** "every 3 days", "every week", "every Tuesday". For history summaries. */
function howOften(chore: Pick<Chore, "cadence" | "everyDays" | "weekday" | "flexible">): string {
  const base = {
    daily: "every day",
    weekly: chore.weekday === null ? "every week" : `every ${weekdayName(chore.weekday)}`,
    every: `every ${chore.everyDays} days`,
    once: "once",
  }[chore.cadence];
  return chore.flexible ? `${base} or so` : base;
}

/** A blank first step or description means none. */
function cleanText(step: string | null | undefined): string | null {
  const trimmed = step?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

export function createChore(
  db: Db,
  actor: Actor,
  timezone: string,
  input: ChoreInput,
  /** The history line, in place of the usual one. */
  options: { summary?: string } = {},
): Chore {
  guardWrite(input.title, input.firstStep, input.description);
  const repeat = repeatFields(input.cadence, input.everyDays, input.weekday, input.flexible);
  const whoDoes = input.cadence === "once" ? "owner" : (input.whoDoes ?? "owner");
  return transaction(db, () => {
    const plan = planFields(db, input.cadence, input);
    const dates = dateFields(input.cadence, { ...input, ...plan });
    const at = now();
    const id = insertId(
      db
        .prepare(
          "INSERT INTO chores (title, area_id, assignee_id, cadence, every_days, weekday, flexible, energy, first_step, estimate_minutes, starts_on, ends_on, season_from, season_to, due_on, plan_id, due_offset, show_days, created_at, " +
            `who_does, turns_at, description, ${MADE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          input.title,
          input.areaId,
          input.assigneeId,
          input.cadence,
          repeat.everyDays,
          repeat.weekday,
          repeat.flexible ? 1 : 0,
          input.energy ?? "medium",
          cleanText(input.firstStep),
          input.typedEstimateMinutes ?? null,
          dates.startsOn,
          dates.endsOn,
          dates.seasonFrom,
          dates.seasonTo,
          dates.dueOn,
          plan.planId,
          plan.dueOffset,
          plan.showDays,
          at,
          whoDoes,
          whoDoes === "turns" ? at : null,
          cleanText(input.description),
          ...madeValues(actor, at, input.guessed),
        ),
    );
    if (input.tagIds) setChoreTags(db, id, input.tagIds);
    const chore = getChore(db, id, timezone, actor.userId);
    recordChange(
      db,
      actor,
      {
        entity: "chore",
        entityId: id,
        action: "create",
        summary:
          options.summary ??
          (chore.plan === null
            ? `Added "${chore.title}" for ${userName(db, chore.effectiveAssigneeId)}`
            : chore.effectiveAssigneeId === null
              ? `Added "${chore.title}" to ${chore.plan.title}`
              : `Added "${chore.title}" to ${chore.plan.title}, for ${userName(db, chore.effectiveAssigneeId)}`),
      },
      null,
      chore,
    );
    return chore;
  });
}

/** What only this file and undo say about a change. */
export interface UpdateOptions {
  /**
   * How many days late each thing it waits for has run, by id. Left out, a new
   * due day starts the count again, because a person just picked the day.
   */
  lateDays?: Readonly<Record<number, number>> | "keep";
  /** The history line, in place of the usual one. */
  summary?: string;
  /** Going back to turns: whose turn it was still counts. Left out, turns start again. */
  keepTurns?: boolean;
}

/** What decides the day a round falls on. A change to one of them ends a move. */
const SCHEDULE = [
  "cadence",
  "everyDays",
  "weekday",
  "startsOn",
  "endsOn",
  "seasonFrom",
  "seasonTo",
  "dueOn",
] as const satisfies ReadonlyArray<keyof Chore>;

/** Who the chore's rounds belong to after a change. */
function whoDoesAfter(before: Chore, cadence: Cadence, input: Partial<ChoreInput>): WhoDoes {
  if (cadence === "once") return "owner";
  const given = input.assigneeId !== undefined && input.assigneeId !== before.assigneeId;
  return input.whoDoes ?? (given ? "owner" : before.whoDoes);
}

export function updateChore(
  db: Db,
  actor: Actor,
  timezone: string,
  id: number,
  input: Partial<ChoreInput>,
  options: UpdateOptions = {},
): Chore {
  guardWrite(input.title, input.firstStep, input.description);
  return transaction(db, () => {
    const before = getChore(db, id, timezone, actor.userId);
    const cadence = input.cadence ?? before.cadence;
    const plan = planAfter(db, cadence, before, input);
    const next = {
      title: input.title ?? before.title,
      areaId: input.areaId === undefined ? before.areaId : input.areaId,
      assigneeId: input.assigneeId === undefined ? before.assigneeId : input.assigneeId,
      cadence,
      ...repeatFields(
        cadence,
        input.everyDays === undefined ? before.everyDays : input.everyDays,
        input.weekday === undefined ? before.weekday : input.weekday,
        input.flexible ?? before.flexible,
      ),
      ...dateFields(cadence, {
        startsOn: input.startsOn === undefined ? before.startsOn : input.startsOn,
        endsOn: input.endsOn === undefined ? before.endsOn : input.endsOn,
        seasonFrom: input.seasonFrom === undefined ? before.seasonFrom : input.seasonFrom,
        seasonTo: input.seasonTo === undefined ? before.seasonTo : input.seasonTo,
        dueOn: input.dueOn === undefined ? before.dueOn : input.dueOn,
        ...plan,
      }),
      energy: input.energy ?? before.energy,
      firstStep: input.firstStep === undefined ? before.firstStep : cleanText(input.firstStep),
      description:
        input.description === undefined ? before.description : cleanText(input.description),
      typedEstimateMinutes:
        input.typedEstimateMinutes === undefined
          ? before.typedEstimateMinutes
          : input.typedEstimateMinutes,
    };
    db.prepare(
      "UPDATE chores SET title = ?, area_id = ?, assignee_id = ?, cadence = ?, every_days = ?, weekday = ?, flexible = ?, energy = ?, first_step = ?, description = ?, estimate_minutes = ?, starts_on = ?, ends_on = ?, season_from = ?, season_to = ?, due_on = ?, plan_id = ?, due_offset = ?, show_days = ? WHERE id = ?",
    ).run(
      next.title,
      next.areaId,
      next.assigneeId,
      next.cadence,
      next.everyDays,
      next.weekday,
      next.flexible ? 1 : 0,
      next.energy,
      next.firstStep,
      next.description,
      next.typedEstimateMinutes,
      next.startsOn,
      next.endsOn,
      next.seasonFrom,
      next.seasonTo,
      next.dueOn,
      plan.planId,
      plan.dueOffset,
      plan.showDays,
      id,
    );
    const whoDoes = whoDoesAfter(before, cadence, input);
    if (whoDoes !== before.whoDoes) {
      db.prepare("UPDATE chores SET who_does = ? WHERE id = ?").run(whoDoes, id);
      if (whoDoes === "turns" && !options.keepTurns) {
        db.prepare("UPDATE chores SET turns_at = ? WHERE id = ?").run(now(), id);
      }
    }
    if (SCHEDULE.some((field) => next[field] !== before[field])) {
      db.prepare("UPDATE chores SET moved_to = NULL, moved_at = NULL WHERE id = ?").run(id);
    }
    if (input.tagIds) setChoreTags(db, id, input.tagIds);
    // Set by hand, unlike a move that some other change brought about.
    if (options.lateDays === undefined) markChecked(db, actor, "chore", id);
    const late = options.lateDays ?? (next.dueOn === before.dueOn ? "keep" : {});
    if (late !== "keep") {
      const set = db.prepare(
        "UPDATE chore_waits SET late_days = ? WHERE chore_id = ? AND waits_for_id = ?",
      );
      for (const w of before.waitsFor) set.run(late[w.id] ?? 0, id, w.id);
    }
    const after = getChore(db, id, timezone, actor.userId);
    const tagged = tagChange(before, after);
    let summary = `Changed "${after.title}"`;
    if (before.whoDoes !== after.whoDoes) {
      summary = {
        owner: `"${after.title}" is ${userName(db, after.effectiveAssigneeId)}'s now`,
        turns: `"${after.title}" takes turns now`,
        either: `"${after.title}" goes to whoever gets to it now`,
      }[after.whoDoes];
    } else if (before.effectiveAssigneeId !== after.effectiveAssigneeId) {
      summary = `"${after.title}" moved to ${userName(db, after.effectiveAssigneeId)}`;
    } else if (howOften(before) !== howOften(after)) {
      summary = isTask(after)
        ? `"${after.title}" is now a task, done once`
        : `"${after.title}" now repeats ${howOften(after)}`;
    } else if (before.plan?.id !== after.plan?.id) {
      summary = after.plan
        ? `"${after.title}" is now part of ${after.plan.title}`
        : `"${after.title}" is no longer part of ${before.plan?.title}`;
    } else if (whenItRuns(before) !== whenItRuns(after)) {
      summary = `"${after.title}" ${whenItRuns(after)}`;
    } else if (tagged !== null) {
      summary = tagged;
    } else if (before.energy !== after.energy) {
      summary = `"${after.title}" is now ${after.energy} energy`;
    } else if (before.firstStep !== after.firstStep) {
      summary = after.firstStep
        ? `"${after.title}" starts with: ${after.firstStep}`
        : `"${after.title}" has no first step now`;
    } else if (before.description !== after.description) {
      summary = after.description
        ? `"${after.title}" has a new description`
        : `"${after.title}" has no description now`;
    } else if (before.typedEstimateMinutes !== after.typedEstimateMinutes) {
      summary =
        after.typedEstimateMinutes === null
          ? `"${after.title}" has no typed estimate now`
          : `"${after.title}" takes about ${minutesLabel(after.typedEstimateMinutes)}`;
    } else if (before.title !== after.title) {
      summary = `Renamed "${before.title}" to "${after.title}"`;
    }
    summary = options.summary ?? summary;
    recordChange(
      db,
      actor,
      { entity: "chore", entityId: id, action: "update", summary },
      before,
      after,
    );
    return after;
  });
}

/** A task that can't be taken. The message says why, such as who has it. */
export class TakeError extends Error {
  override name = "TakeError";
}

/**
 * "I'll take it" (issue 198): give a task nobody owns to the person asking.
 * When two people tap at once, the first one gets it and the second hears who
 * has it. A second tap from the person who has it changes nothing.
 */
export function takeTask(db: Db, actor: Actor, timezone: string, id: number): Chore {
  return transaction(db, () => {
    const task = getChore(db, id, timezone, actor.userId);
    if (actor.userId === null) throw new TakeError("Only a person can take a task.");
    if (!isTask(task)) throw new TakeError(`"${task.title}" repeats. Only a task can be taken.`);
    if (isFinished(task)) {
      const by = task.lastDoneBy === null ? "Someone" : userName(db, task.lastDoneBy);
      throw new TakeError(`${by} already did "${task.title}".`);
    }
    if (task.effectiveAssigneeId === actor.userId) return task;
    if (!isUnowned(task)) {
      throw new TakeError(`${userName(db, task.effectiveAssigneeId)} already has "${task.title}".`);
    }
    return updateChore(db, actor, timezone, id, { assigneeId: actor.userId });
  });
}

/**
 * The plan fields a change leaves a chore with. A change that touches no date
 * keeps the days it has, so editing a finished task never moves it to where the
 * event has gone since.
 */
function planAfter(
  db: Db,
  cadence: Cadence,
  before: Chore,
  input: Partial<ChoreInput>,
): PlanFields {
  const was = before.plan;
  const planId = input.planId === undefined ? (was?.id ?? null) : input.planId;
  const redated =
    planId !== (was?.id ?? null) ||
    [input.dueOffset, input.showDays, input.startsOn, input.dueOn].some((v) => v !== undefined);
  if (was && !redated && cadence === "once") {
    return { planId, dueOffset: was.dueOffset, showDays: was.showDays };
  }
  // A new due day, or no say about it: an exact day replaces a count, and a
  // task new to a plan keeps the days it had on its own.
  const dueOffset =
    input.dueOffset !== undefined ? input.dueOffset : input.dueOn ? null : was?.dueOffset;
  const fields = {
    planId,
    dueOffset: dueOffset ?? null,
    dueOn: input.dueOn === undefined ? before.dueOn : input.dueOn,
    startsOn:
      input.startsOn === undefined && !was && before.dueOn !== null
        ? before.startsOn
        : (input.startsOn ?? null),
    showDays: input.showDays ?? (input.startsOn ? null : (was?.showDays ?? null)),
  };
  return planFields(db, cadence, fields, was?.id ?? null);
}

/**
 * Take a task out of its plan, to stand on its own with no due day (issue 204). It
 * shows from today, so the weeks it spent in the plan don't make it late.
 */
export function leavePlan(db: Db, actor: Actor, timezone: string, id: number): void {
  const { title, plan } = getChore(db, id, timezone, actor.userId);
  if (!plan) return;
  const startsOn = localDate(new Date(), timezone);
  updateChore(
    db,
    actor,
    timezone,
    id,
    { planId: null, startsOn, dueOn: null },
    { summary: `Kept "${title}" from ${plan.title}, with no due day` },
  );
}

/**
 * Move an unfinished task that counts from its plan's event to where the event
 * is now. If the plan closed meanwhile, it leaves the plan instead, because nothing
 * shows what is left in a closed one. Does nothing to any other chore, or to one
 * already in place.
 */
export function followEvent(db: Db, actor: Actor, timezone: string, id: number): void {
  const chore = getChore(db, id, timezone, actor.userId);
  const { plan } = chore;
  if (!plan || isFinished(chore)) return;
  const { closed_at } = db.prepare("SELECT closed_at FROM plans WHERE id = ?").get(plan.id) as Row;
  if (closed_at !== null) {
    leavePlan(db, actor, timezone, id);
    return;
  }
  if (plan.dueOffset === null) return;
  if (chore.dueOn === addDays(plan.eventOn, plan.dueOffset)) return;
  updateChore(db, actor, timezone, id, { dueOffset: plan.dueOffset }, { lateDays: "keep" });
}

/**
 * Mark a chore done, and pay the person doing it (issue 135). The points
 * row holds the total, and the history entry holds the lines, so undo can
 * take both back. A chore pays once per window, so a second completion in the
 * same window pays nothing.
 */
export function completeChore(db: Db, actor: Actor, timezone: string, id: number): CompletedChore {
  const when = new Date();
  // Before the batch, so the completion is the first entry in it and names it.
  expireSessions(db, when);
  return inBatch(db, () => {
    // Done closes the person's open session on this chore. The completion's
    // history entry records it, so undo can take the session back out of timing.
    const at = when.toISOString();
    const before = getChore(db, id, timezone, actor.userId, when);
    // Read before the insert, so the gap is the one before this chore.
    const welcomeBack =
      actor.userId !== null && isWelcomeBack(lastDoneBy(db, actor.userId), when, timezone);
    const open = actor.userId === null ? null : openSessionFor(db, actor.userId, when);
    const session = open?.choreId === id ? endSession(db, open.id, "done", at) : null;
    const together = session !== null && sessionHadCompany(db, session);
    const completion = insertId(
      db
        .prepare("INSERT INTO completions (chore_id, user_id, done_at) VALUES (?, ?, ?)")
        .run(id, actor.userId, at),
    );
    // Done ends the round, so an open handoff closes and the chore goes back
    // to its usual person. The history entry keeps it, so undo can reopen it.
    const handoff = before.handoff;
    if (handoff) {
      db.prepare("UPDATE handoffs SET state = 'done', closed_at = ? WHERE id = ?").run(
        at,
        handoff.id,
      );
    }
    // The points go to whoever marks it done, even on someone else's chore.
    const paid = completionPoints(
      { ...before, lastPaid: before.points.paid },
      actor.userId,
      when,
      timezone,
      { together, welcomeBack },
    );
    if (paid.total > 0) {
      db.prepare(
        "INSERT INTO points (user_id, amount, reason, completion_id, created_at) VALUES (?, ?, 'bounty', ?, ?)",
      ).run(actor.userId, paid.total, completion, at);
    }
    // A task done after its due day moves the ones that wait for it (issue 200).
    const late =
      before.lastDoneAt === null && before.dueOn !== null
        ? daysBetween(before.dueOn, localDate(when, timezone))
        : 0;
    const moves =
      late > 0 && before.holdsUp.length > 0
        ? movesBehind(listChores(db, timezone, actor.userId, when), id, late)
        : [];
    const moved = moves.filter((m) => m.days > 0).map((m) => m.chore);
    const name = userName(db, actor.userId);
    recordChange(
      db,
      actor,
      {
        entity: "chore",
        entityId: id,
        action: "complete",
        summary:
          (paid.total > 0
            ? `${name} did "${before.title}" for ${paid.total === 1 ? "1 point" : `${paid.total} points`}`
            : `${name} did "${before.title}"`) +
          (moved.length > 0 ? `. ${countChoresAndTasks(moved)} waiting for it moved later` : ""),
      },
      null,
      {
        completionId: completion,
        points: paid.total,
        lines: paid.lines,
        sessionId: session?.id ?? null,
        handoff: handoff ? { id: handoff.id, state: handoff.state } : null,
      },
    );
    makeMoves(db, actor, timezone, moves);
    return {
      ...getChore(db, id, timezone, actor.userId),
      welcomeBack,
      pointsEarned: paid.total,
      pointsLines: paid.lines,
    };
  });
}

export function archiveChore(db: Db, actor: Actor, timezone: string, id: number): void {
  transaction(db, () => {
    const before = getChore(db, id, timezone, actor.userId);
    db.prepare("UPDATE chores SET archived = 1 WHERE id = ?").run(id);
    recordChange(
      db,
      actor,
      { entity: "chore", entityId: id, action: "archive", summary: `Removed "${before.title}"` },
      before,
    );
  });
}

// ---------------------------------------------------------------- waits

const dayCount = (n: number) => (Math.abs(n) === 1 ? "1 day" : `${Math.abs(n)} days`);

/** Move each waiting task, and count its delay. Call inside the batch that caused it. */
function makeMoves(db: Db, actor: Actor, timezone: string, moves: readonly Move[]): void {
  for (const { chore, days, lateDays } of moves) {
    const { plan, startsOn, dueOn, title } = chore;
    const later = (day: string) => addDays(day, days);
    const input: Partial<ChoreInput> =
      days === 0 || dueOn === null
        ? {}
        : plan === null
          ? { dueOn: later(dueOn), ...(startsOn === null ? {} : { startsOn: later(startsOn) }) }
          : plan.dueOffset === null
            ? { dueOn: later(dueOn) }
            : { dueOffset: plan.dueOffset + days };
    updateChore(db, actor, timezone, chore.id, input, {
      lateDays,
      summary:
        days === 0
          ? `"${title}" keeps its dates after a delay`
          : `"${title}" moved ${dayCount(days)} ${days > 0 ? "later" : "earlier"}`,
    });
  }
}

/**
 * Change a task's due day by hand and take along every task that waits for it, by
 * the same number of days. It is one change, with one undo. The other changes in
 * `input` go through too.
 */
export function updateChoreAndWaiting(
  db: Db,
  actor: Actor,
  timezone: string,
  id: number,
  input: Partial<ChoreInput>,
): Chore {
  return inBatch(db, () => {
    const before = getChore(db, id, timezone, actor.userId);
    const after = updateChore(db, actor, timezone, id, input);
    if (before.dueOn !== null && after.dueOn !== null && before.dueOn !== after.dueOn) {
      const days = daysBetween(before.dueOn, after.dueOn);
      const chores = listChores(db, timezone, actor.userId);
      makeMoves(db, actor, timezone, movesBehind(chores, id, days, true));
    }
    return getChore(db, id, timezone, actor.userId);
  });
}

/** What a link's history entry keeps, so undo can put it back as it was. */
export interface WaitLink {
  waitsForId: number;
  lateDays: number;
  /** When the link was made. A repeating chore done since then counts. */
  createdAt: string;
}

/**
 * Make `choreId` wait for `waitsForId`. Does nothing if it already does. Throws a
 * WaitError that names the chores if it would make a circle. Works inside
 * `inBatch`, so a list of new tasks and their waits can be one change. `was` is
 * the link undo puts back.
 */
export function addWait(
  db: Db,
  actor: Actor,
  timezone: string,
  choreId: number,
  waitsForId: number,
  was: Omit<WaitLink, "waitsForId"> = { lateDays: 0, createdAt: now() },
): Chore {
  return transaction(db, () => {
    const chore = getChore(db, choreId, timezone, actor.userId);
    const first = getChore(db, waitsForId, timezone, actor.userId);
    if (chore.waitsFor.some((w) => w.id === waitsForId)) return chore;
    if (choreId === waitsForId) throw new WaitError(`"${chore.title}" can't wait for itself.`);
    const circle = findCircle(listChores(db, timezone, actor.userId), choreId, waitsForId);
    if (circle) throw new WaitError(`That would make a circle: ${circleLabel(circle)}.`);
    db.prepare(
      "INSERT INTO chore_waits (chore_id, waits_for_id, late_days, created_at) VALUES (?, ?, ?, ?)",
    ).run(choreId, waitsForId, was.lateDays, was.createdAt);
    const link: WaitLink = { waitsForId, ...was };
    recordChange(
      db,
      actor,
      {
        entity: "chore",
        entityId: choreId,
        action: "wait",
        summary: `"${chore.title}" now waits for "${first.title}"`,
      },
      null,
      link,
    );
    return getChore(db, choreId, timezone, actor.userId);
  });
}

/** Stop `choreId` waiting for `waitsForId`. Does nothing if it doesn't. */
export function removeWait(
  db: Db,
  actor: Actor,
  timezone: string,
  choreId: number,
  waitsForId: number,
): Chore {
  return transaction(db, () => {
    const chore = getChore(db, choreId, timezone, actor.userId);
    const row = waitRows(db, choreId).find(
      (l) => l.chore_id === choreId && l.waits_for_id === waitsForId,
    );
    if (!row) return chore;
    // Read it straight, because someone may have removed that chore since.
    const first = db.prepare("SELECT title FROM chores WHERE id = ?").get(waitsForId) as Row;
    db.prepare("DELETE FROM chore_waits WHERE chore_id = ? AND waits_for_id = ?").run(
      choreId,
      waitsForId,
    );
    const link: WaitLink = { waitsForId, lateDays: row.late_days, createdAt: row.created_at };
    recordChange(
      db,
      actor,
      {
        entity: "chore",
        entityId: choreId,
        action: "unwait",
        summary: `"${chore.title}" no longer waits for "${first.title}"`,
      },
      link,
    );
    return getChore(db, choreId, timezone, actor.userId);
  });
}

/**
 * Bring back a removed chore, with its waits. Used by undo. A plan's task goes to
 * where its event is now, or out of the plan if that closed. Throws a WaitError if
 * links made in the meantime would now make a circle through it.
 */
export function restoreChore(db: Db, actor: Actor, timezone: string, id: number): Chore {
  return inBatch(db, () => {
    db.prepare("UPDATE chores SET archived = 0 WHERE id = ?").run(id);
    const chore = getChore(db, id, timezone, actor.userId);
    if (chore.waitsFor.length > 0 && chore.holdsUp.length > 0) {
      const chores = listChores(db, timezone, actor.userId);
      for (const w of chore.waitsFor) {
        const circle = findCircle(chores, id, w.id);
        if (circle) {
          throw new WaitError(
            `Bringing it back would make a circle: ${circleLabel(circle)}. Remove one of those waits first.`,
          );
        }
      }
    }
    recordChange(db, actor, {
      entity: "chore",
      entityId: id,
      action: "restore",
      summary: `Brought back "${chore.title}"`,
    });
    followEvent(db, actor, timezone, id);
    return getChore(db, id, timezone, actor.userId);
  });
}

// ---------------------------------------------------------------- tags

// The order tags show in everywhere: the built-in one first, then by name.
const TAG_ORDER = "t.builtin DESC, t.name COLLATE NOCASE, t.id";

function toTag(row: Row): Tag {
  return {
    id: row.id as number,
    name: row.name as string,
    color: row.color as string,
    points: row.points as number,
    goesFirst: row.goes_first === 1,
    builtin: row.builtin === 1,
  };
}

/** Every tag nobody has deleted. */
export function listTags(db: Db): Tag[] {
  return (
    db.prepare(`SELECT t.* FROM tags t WHERE t.archived = 0 ORDER BY ${TAG_ORDER}`).all() as Row[]
  ).map(toTag);
}

function getTag(db: Db, id: number): Tag {
  const tag = listTags(db).find((t) => t.id === id);
  if (!tag) throw new NotFoundError(`No tag ${id}`);
  return tag;
}

/** Each chore's tags in order, for one chore or for all of them. */
function choreTags(db: Db, choreId?: number): Map<number, Tag[]> {
  const rows = db
    .prepare(
      `SELECT ct.chore_id, t.* FROM chore_tags ct JOIN tags t ON t.id = ct.tag_id
       WHERE t.archived = 0 ${choreId === undefined ? "" : "AND ct.chore_id = ?"}
       ORDER BY ${TAG_ORDER}`,
    )
    .all(...(choreId === undefined ? [] : [choreId])) as Row[];
  const out = new Map<number, Tag[]>();
  for (const row of rows) {
    const id = row.chore_id as number;
    out.set(id, [...(out.get(id) ?? []), toTag(row)]);
  }
  return out;
}

/**
 * Give a chore exactly these tags. Call inside the write that records it. A
 * link to a deleted tag stays, so undoing the delete still finds it.
 */
function setChoreTags(db: Db, choreId: number, tagIds: readonly number[]): void {
  const live = new Set(listTags(db).map((t) => t.id));
  const wanted = new Set(tagIds);
  for (const id of wanted) {
    if (!live.has(id)) throw new ChoreInputError(`There is no tag ${id}.`);
  }
  db.prepare(
    `DELETE FROM chore_tags WHERE chore_id = ?
     AND tag_id IN (SELECT id FROM tags WHERE archived = 0)`,
  ).run(choreId);
  const add = db.prepare("INSERT INTO chore_tags (chore_id, tag_id) VALUES (?, ?)");
  for (const id of wanted) add.run(choreId, id);
}

/** "Outside", "Outside and Errand". */
function tagNames(tags: Tag[]): string {
  const names = tags.map((t) => t.name);
  return names.length <= 1
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** What changed about a chore's tags, for the history. Null if nothing did. */
function tagChange(before: Chore, after: Chore): string | null {
  const gained = after.tags.filter((t) => !before.tags.some((b) => b.id === t.id));
  const lost = before.tags.filter((t) => !after.tags.some((a) => a.id === t.id));
  if (gained.length > 0) {
    const instead = lost.length > 0 ? `, and no longer ${tagNames(lost)}` : "";
    return `"${after.title}" is now tagged ${tagNames(gained)}${instead}`;
  }
  return lost.length > 0 ? `"${after.title}" is no longer tagged ${tagNames(lost)}` : null;
}

/** Throw if another tag already has this name, whatever its case. */
function checkTagName(db: Db, name: string, ownId: number | null): void {
  const key = name.toLowerCase();
  const taken = listTags(db).find((t) => t.id !== ownId && t.name.toLowerCase() === key);
  if (taken) throw new TagError(`There is already a tag called ${taken.name}.`);
}

export interface TagInput {
  name: string;
  color: string;
  /** From 0 to 3. */
  points: number;
  goesFirst: boolean;
}

export function createTag(db: Db, actor: Actor, input: TagInput): Tag {
  const name = input.name.trim();
  guardWrite(name);
  return transaction(db, () => {
    checkTagName(db, name, null);
    const id = insertId(
      db
        .prepare("INSERT INTO tags (name, color, points, goes_first) VALUES (?, ?, ?, ?)")
        .run(name, input.color, input.points, input.goesFirst ? 1 : 0),
    );
    const tag = getTag(db, id);
    recordChange(
      db,
      actor,
      { entity: "tag", entityId: id, action: "create", summary: `Added the ${tag.name} tag` },
      null,
      tag,
    );
    return tag;
  });
}

/**
 * Change a tag. Its chores pay the new points from now on, and points already
 * earned stay. The built-in tag keeps its name and goes first, because the
 * nudge and the first page call it the minimum.
 */
export function updateTag(db: Db, actor: Actor, id: number, input: Partial<TagInput>): Tag {
  const newName = input.name?.trim();
  guardWrite(newName);
  return transaction(db, () => {
    const before = getTag(db, id);
    const next = {
      name: newName ?? before.name,
      color: input.color ?? before.color,
      points: input.points ?? before.points,
      goesFirst: input.goesFirst ?? before.goesFirst,
    };
    if (before.builtin && (next.name !== before.name || !next.goesFirst)) {
      throw new TagError(`The ${before.name} tag keeps its name and always goes first.`);
    }
    checkTagName(db, next.name, id);
    db.prepare("UPDATE tags SET name = ?, color = ?, points = ?, goes_first = ? WHERE id = ?").run(
      next.name,
      next.color,
      next.points,
      next.goesFirst ? 1 : 0,
      id,
    );
    const after = getTag(db, id);
    let summary = `Changed the ${after.name} tag`;
    if (before.name !== after.name) {
      summary = `Renamed the ${before.name} tag to ${after.name}`;
    } else if (before.points !== after.points) {
      summary =
        after.points === 0
          ? `The ${after.name} tag no longer adds points`
          : `The ${after.name} tag now adds ${after.points === 1 ? "1 point" : `${after.points} points`}`;
    } else if (before.goesFirst !== after.goesFirst) {
      summary = after.goesFirst
        ? `Chores tagged ${after.name} now go first`
        : `Chores tagged ${after.name} no longer go first`;
    }
    recordChange(
      db,
      actor,
      { entity: "tag", entityId: id, action: "update", summary },
      before,
      after,
    );
    return after;
  });
}

/** Delete a tag. It comes off every chore, and undo puts it back on them. */
export function archiveTag(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const before = getTag(db, id);
    if (before.builtin) throw new TagError(`The ${before.name} tag can't be deleted.`);
    db.prepare("UPDATE tags SET archived = 1 WHERE id = ?").run(id);
    recordChange(
      db,
      actor,
      { entity: "tag", entityId: id, action: "archive", summary: `Deleted the ${before.name} tag` },
      before,
    );
  });
}

/** Bring back a deleted tag, on the chores it had. Used by undo. */
export function restoreTag(db: Db, actor: Actor, id: number): Tag {
  return transaction(db, () => {
    const row = db.prepare("SELECT * FROM tags WHERE id = ?").get(id) as Row | undefined;
    if (!row) throw new NotFoundError(`No tag ${id}`);
    checkTagName(db, row.name as string, id);
    db.prepare("UPDATE tags SET archived = 0 WHERE id = ?").run(id);
    const tag = getTag(db, id);
    recordChange(db, actor, {
      entity: "tag",
      entityId: id,
      action: "restore",
      summary: `Brought back the ${tag.name} tag`,
    });
    return tag;
  });
}

// ---------------------------------------------------------------- steps

/**
 * Replace a chore's steps with the ones the person accepted (issue 90). Blank
 * steps drop out. A step whose text is unchanged keeps its tick. An empty list
 * clears the steps.
 *
 * The first step also becomes the chore's first step, unless one is already
 * set. Undo passes `setFirstStep: false`, so it puts back only the steps.
 */
export function saveChoreSteps(
  db: Db,
  actor: Actor,
  timezone: string,
  choreId: number,
  texts: string[],
  options: { setFirstStep?: boolean } = {},
): Chore {
  const steps = texts.map((t) => t.trim()).filter((t) => t !== "");
  guardWrite(...steps);
  return transaction(db, () => {
    const before = getChore(db, choreId, timezone, actor.userId);
    // The first step's own update goes first, so the steps entry is the newest and can be undone.
    if ((options.setFirstStep ?? true) && before.firstStep === null && steps[0]) {
      updateChore(db, actor, timezone, choreId, { firstStep: steps[0] });
    }
    const ticks = new Map(
      (stepRows(db, choreId).get(choreId) ?? []).map((s) => [s.text, s.done_at] as const),
    );
    db.prepare("DELETE FROM chore_steps WHERE chore_id = ?").run(choreId);
    const insert = db.prepare(
      "INSERT INTO chore_steps (chore_id, position, text, done_at) VALUES (?, ?, ?, ?)",
    );
    steps.forEach((text, position) => {
      insert.run(choreId, position, text, ticks.get(text) ?? null);
    });
    const after = getChore(db, choreId, timezone, actor.userId);
    recordChange(
      db,
      actor,
      {
        entity: "chore",
        entityId: choreId,
        action: "steps",
        summary:
          steps.length === 0
            ? `Cleared the steps on "${after.title}"`
            : `"${after.title}" has ${steps.length === 1 ? "1 step" : `${steps.length} steps`}`,
      },
      before.steps.map((s) => s.text),
      steps,
    );
    return after;
  });
}

/** Tick or untick one step. It never completes the chore: the person marks that done. */
export function tickChoreStep(
  db: Db,
  actor: Actor,
  timezone: string,
  choreId: number,
  stepId: number,
  done: boolean,
): Chore {
  return transaction(db, () => {
    const chore = getChore(db, choreId, timezone, actor.userId);
    const step = chore.steps.find((s) => s.id === stepId);
    if (!step) throw new NotFoundError(`No step ${stepId} on chore ${choreId}`);
    if (step.done === done) return chore;
    db.prepare("UPDATE chore_steps SET done_at = ? WHERE id = ?").run(done ? now() : null, stepId);
    const name = userName(db, actor.userId);
    recordChange(db, actor, {
      entity: "chore_step",
      entityId: stepId,
      action: done ? "tick" : "untick",
      summary: done
        ? `${name} ticked "${step.text}" on "${chore.title}"`
        : `${name} unticked "${step.text}" on "${chore.title}"`,
    });
    return getChore(db, choreId, timezone, actor.userId);
  });
}

/** Every chore done since `since`, oldest first. */
export function completionsSince(
  db: Db,
  since: Date,
): Array<{ userId: number | null; title: string; doneAt: string }> {
  const rows = db
    .prepare(
      `SELECT c.user_id, ch.title, c.done_at FROM completions c
       JOIN chores ch ON ch.id = c.chore_id WHERE c.done_at >= ? ORDER BY c.done_at`,
    )
    .all(since.toISOString()) as Row[];
  return rows.map((r) => ({
    userId: (r.user_id as number | null) ?? null,
    title: r.title as string,
    doneAt: r.done_at as string,
  }));
}

// ---------------------------------------------------------------- history

/** Narrows the history list. Every field is optional. */
export interface HistoryFilter {
  actorId?: number;
  via?: Via;
  /** Only changes to these entities. */
  entities?: readonly string[];
  /** Only changes at or after this instant. */
  since?: Date;
  /** Words to find in the summary, ignoring case. */
  search?: string;
  order?: "newest" | "oldest";
  /** Only changes to this one thing, such as one chore on its details page. */
  thing?: { entity: string; id: number };
}

/**
 * Whether anything in the batch that entry `h` leads changed again after it.
 * Later entries of the same batch don't count.
 */
const BATCH_TOUCHED = `EXISTS (
  SELECT 1 FROM history b JOIN history n
    ON n.entity = b.entity AND n.entity_id IS b.entity_id AND n.id > b.id
  WHERE b.batch_id = h.batch_id AND n.batch_id IS NOT b.batch_id)`;

/** Whether a batch can still be undone as it was, from its first entry's id. */
export function batchTouched(db: Db, leadId: number): boolean {
  const row = db
    .prepare(`SELECT ${BATCH_TOUCHED} AS touched FROM history h WHERE h.id = ?`)
    .get(leadId) as { touched: number };
  return row.touched === 1;
}

/** `%`, `_` and `\` match literally in a LIKE pattern built from this. */
function likeEscape(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * History entries, newest first unless the filter says otherwise. `viewerId`
 * is the person reading, so each completion's high fives can say whether that
 * person already gave one.
 *
 * A batch shows as its first entry alone. It shows if the filter finds any entry
 * in it, so a search for one task finds the plan it came with. The changes to
 * one thing show every entry about it, because there the batch's own line would
 * be missing.
 *
 * For a reader who has points off, no line says what anything paid.
 */
/** A line about somebody's own note that the person looking can't see. Its one value is that person. */
const HIDDEN_NOTE = `h.entity = 'note' AND EXISTS (SELECT 1 FROM notes v WHERE v.id = h.entity_id
  AND v.owner_id IS NOT NULL AND v.shared = 0 AND v.owner_id IS NOT ?)`;

export function listHistory(
  db: Db,
  limit = 100,
  viewerId: number | null = null,
  filter: HistoryFilter = {},
): HistoryEntry[] {
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (filter.actorId !== undefined) {
    where.push("h.actor_id = ?");
    params.push(filter.actorId);
  }
  if (filter.via !== undefined) {
    where.push("h.via = ?");
    params.push(filter.via);
  }
  if (filter.entities !== undefined) {
    where.push(`h.entity IN (${filter.entities.map(() => "?").join(", ") || "NULL"})`);
    params.push(...filter.entities);
  }
  if (filter.since !== undefined) {
    where.push("h.at >= ?");
    params.push(filter.since.toISOString());
  }
  if (filter.thing !== undefined) {
    where.push("h.entity = ? AND h.entity_id = ?");
    params.push(filter.thing.entity, filter.thing.id);
  }
  const search = filter.search?.trim();
  if (search) {
    where.push("h.summary LIKE ? ESCAPE '\\'");
    params.push(`%${likeEscape(search)}%`);
  }
  const undoable = [...UNDOABLE].map((kind) => `'${kind}'`).join(", ");
  const order = filter.order === "oldest" ? "ASC" : "DESC";
  const found = where.join(" AND ");
  const matching =
    filter.thing !== undefined
      ? found
      : found === ""
        ? "(h.batch_id IS NULL OR h.batch_id = h.id)"
        : `h.id IN (SELECT COALESCE(h.batch_id, h.id) FROM history h WHERE ${found})`;
  const plain = viewerId !== null && !showsPoints(db, viewerId);
  const left = plain ? POINTS_ENTITIES.map((entity) => `'${entity}'`).join(", ") : "";

  // A completion's entry holds its completion id. The join finds the
  // completion only while it stands: undo deletes the row.
  //
  // Only the newest change to a thing can be undone. Undoing an older one
  // would throw away everything that happened to it since. The check runs
  // over the whole table, not the filtered rows, so a filter never makes an
  // older change look like the newest.
  //
  // A batch needs every thing in it untouched since, and every change in it to be
  // one that undo knows. One that starts with a plan needs only the plan
  // untouched, because removing or moving a plan back is the same whatever its
  // tasks did in between (see undo.ts). So does one that starts with a talk that
  // someone saved: undo takes what nobody has touched and leaves the rest.
  const rows = db
    .prepare(
      `SELECT h.*, k.id AS hf_completion_id, k.user_id AS hf_doer_id,
              (SELECT COUNT(*) FROM high_fives f WHERE f.completion_id = k.id) AS hf_count,
              EXISTS (SELECT 1 FROM high_fives f
                      WHERE f.completion_id = k.id AND f.from_user_id = ?) AS hf_mine,
              NOT EXISTS (SELECT 1 FROM history n
                          WHERE n.entity = h.entity AND n.entity_id IS h.entity_id
                            AND n.id > h.id AND n.batch_id IS NOT h.id) AS is_newest,
              h.entity NOT IN ('plan', 'tell') AND h.batch_id = h.id AND (${BATCH_TOUCHED}
                OR EXISTS (SELECT 1 FROM history b WHERE b.batch_id = h.id
                           AND b.entity || ':' || b.action NOT IN (${undoable}))) AS batch_stuck,
              (SELECT COUNT(*) FROM chores t
               WHERE h.entity = 'plan' AND t.plan_id = h.entity_id AND t.archived = 0) AS plan_tasks,
              (SELECT COUNT(*) FROM chores t
               WHERE h.entity = 'plan' AND t.plan_id = h.entity_id AND t.archived = 0
                 AND EXISTS (SELECT 1 FROM completions d WHERE d.chore_id = t.id)) AS plan_done,
              EXISTS (SELECT 1 FROM points u
                      WHERE h.entity = 'purchase' AND u.id = h.entity_id
                        AND u.used_at IS NOT NULL) AS purchase_used
       FROM history h
       LEFT JOIN completions k
         ON h.entity = 'chore' AND h.action = 'complete' AND h.after IS NOT NULL
        AND k.id = json_extract(h.after, '$.completionId')
       WHERE ${matching} AND h.entity NOT IN (${left}) AND NOT (${HIDDEN_NOTE})
       ORDER BY h.id ${order} LIMIT ?`,
    )
    .all(viewerId, ...params, viewerId, limit) as Row[];
  const dropped = db.prepare(
    `SELECT json_extract(before, '$.title') AS title FROM history
     WHERE batch_id = ? AND entity = 'chore' AND action = 'archive' ORDER BY id`,
  );
  return rows.map((row) => {
    const line = {
      entity: row.entity as string,
      action: row.action as string,
      summary: row.summary as string,
    };
    const inside = row.batch_id !== null && row.batch_id !== row.id;
    const newest = row.is_newest === 1 && row.batch_stuck !== 1 && !inside;
    const undone = row.undone_by !== null && row.undone_by !== undefined;
    return {
      id: row.id as number,
      at: row.at as string,
      actorId: (row.actor_id as number | null) ?? null,
      via: row.via as Via,
      entity: line.entity,
      entityId: (row.entity_id as number | null) ?? null,
      action: line.action,
      summary: plain ? withoutPoints(line) : line.summary,
      undone,
      undoable:
        newest &&
        !undone &&
        // A used perk can't be refunded until its use is undone (issue 174).
        row.purchase_used !== 1 &&
        isUndoable(row.entity as string, row.action as string) &&
        // Someone's own brief is theirs to put back, and they made every change to it.
        (row.entity !== "brief_form" || row.actor_id === viewerId) &&
        // Undo needs the old state, or for a completion, which one to remove.
        (row.action === "create" || row.action === "archive" || hasDetail(row)),
      removesPlan:
        row.entity === "plan" && row.action === "create"
          ? { tasks: row.plan_tasks as number, done: row.plan_done as number }
          : null,
      // app.ts fills this in, because it takes a look at everything the talk made.
      removesTell: null,
      dropped:
        row.entity === "plan" && row.action === "close"
          ? (dropped.all(row.id as number) as Array<{ title: string }>).map((d) => d.title)
          : [],
      highFives:
        row.hf_completion_id === null || row.hf_doer_id === null
          ? null
          : {
              completionId: row.hf_completion_id as number,
              doerId: row.hf_doer_id as number,
              count: row.hf_count as number,
              fromMe: row.hf_mine === 1,
            },
    };
  });
}

const UNDOABLE = new Set([
  "chore:create",
  "chore:update",
  "chore:complete",
  "chore:archive",
  "chore:steps",
  "chore:wait",
  "chore:unwait",
  "chore:move",
  "chore:answer",
  "plan:create",
  "plan:update",
  "plan:archive",
  "plan:close",
  "plan_template:create",
  "plan_template:update",
  "plan_template:archive",
  "pause:create",
  "pause:update",
  "pause:end",
  "list_view:create",
  "list_view:archive",
  "list_view:update",
  "tag:create",
  "tag:update",
  "tag:archive",
  "area:update",
  "area:archive",
  "area:check",
  "chore:check",
  "plan:check",
  "note:check",
  "tell:finish",
  "tell:undo",
  "note:create",
  "note:update",
  "note:archive",
  "perk:create",
  "perk:update",
  "perk:archive",
  "purchase:buy",
  "perk_use:use",
  "offer:create",
  "event_offer:hide",
  "handoff:agree",
  "grocery:create",
  "grocery:add",
  "grocery:check",
  "grocery:uncheck",
  "grocery:edit",
  "grocery:remove",
  "grocery:restore",
  "grocery:clear",
  "grocery:unclear",
  "grocery:undo",
  "grocery_store:create",
  "grocery_store:update",
  "grocery_store:archive",
  "meal:create",
  "meal:update",
  "meal:archive",
  "dinner:plan",
  "dinner:clear",
  "food_rules:update",
  "brief_form:update",
  "reset:finish",
]);

function hasDetail(row: Row): boolean {
  // These name what to take back in `after`.
  if ((row.action as string) === "check") return true;
  return ["complete", "buy", "wait", "hide", "agree", "finish", "undo", "answer"].includes(
    row.action as string,
  )
    ? row.after !== null
    : row.before !== null;
}

export function isUndoable(entity: string, action: string): boolean {
  return UNDOABLE.has(`${entity}:${action}`);
}

// ---------------------------------------------------------------- high fives

/** A high five that can't happen, such as one for your own chore. */
export class HighFiveError extends Error {
  override name = "HighFiveError";
}

function toHighFive(row: Row): HighFive {
  return {
    id: row.id as number,
    completionId: row.completion_id as number,
    fromUserId: row.from_user_id as number,
    createdAt: row.created_at as string,
  };
}

/**
 * High-five someone for a chore they did. One per person per completion, so a
 * second one returns the first with `created` false and records nothing.
 */
export function highFive(
  db: Db,
  actor: Actor,
  completionId: number,
  at = new Date(),
): { highFive: HighFive; created: boolean; doerId: number; choreTitle: string } {
  const from = actor.userId;
  if (from === null) throw new HighFiveError("Only a person can give a high five.");
  return transaction(db, () => {
    const done = db
      .prepare(
        `SELECT k.user_id, c.title FROM completions k JOIN chores c ON c.id = k.chore_id
         WHERE k.id = ?`,
      )
      .get(completionId) as Row | undefined;
    if (!done) throw new NotFoundError(`No completion ${completionId}`);
    const doerId = (done.user_id as number | null) ?? null;
    if (doerId === null) throw new HighFiveError("Nobody to high-five for that one.");
    if (doerId === from) throw new HighFiveError("You can't high-five yourself.");
    const choreTitle = done.title as string;

    const existing = db
      .prepare("SELECT * FROM high_fives WHERE completion_id = ? AND from_user_id = ?")
      .get(completionId, from) as Row | undefined;
    if (existing) return { highFive: toHighFive(existing), created: false, doerId, choreTitle };

    const id = insertId(
      db
        .prepare(
          "INSERT INTO high_fives (completion_id, from_user_id, created_at) VALUES (?, ?, ?)",
        )
        .run(completionId, from, at.toISOString()),
    );
    const row = toHighFive(db.prepare("SELECT * FROM high_fives WHERE id = ?").get(id) as Row);
    recordChange(
      db,
      actor,
      {
        entity: "high_five",
        entityId: id,
        action: "create",
        summary: `${userName(db, from)} high-fived ${userName(db, doerId)} for "${choreTitle}"`,
      },
      null,
      row,
    );
    return { highFive: row, created: true, doerId, choreTitle };
  });
}

/** High fives this person got since Monday, in the family's timezone. */
export function highFivesThisWeek(
  db: Db,
  userId: number,
  timezone: string,
  at = new Date(),
): number {
  const monday = localMidnight(weekStart(localDate(at, timezone)), timezone).toISOString();
  const row = db
    .prepare(
      `SELECT COUNT(*) AS count FROM high_fives f JOIN completions k ON k.id = f.completion_id
       WHERE k.user_id = ? AND f.created_at >= ?`,
    )
    .get(userId, monday) as Row;
  return row.count as number;
}

// ---------------------------------------------------------------- points

/** Each person's balance: the sum of their rows. People with no rows are left out. */
export function pointBalances(db: Db): PointBalance[] {
  const rows = db
    .prepare("SELECT user_id, SUM(amount) AS points FROM points GROUP BY user_id ORDER BY user_id")
    .all() as Row[];
  return rows.map((r) => ({ userId: r.user_id as number, points: r.points as number }));
}

/** Every balance, and the newest rows for one person. */
export function points(db: Db, userId: number, limit = 10): Points {
  const rows = db
    .prepare(
      `SELECT p.*, c.title AS chore_title, k2.title AS perk_title FROM points p
       LEFT JOIN completions k ON k.id = p.completion_id
       LEFT JOIN chores c ON c.id = k.chore_id
       LEFT JOIN perks k2 ON k2.id = p.perk_id
       WHERE p.user_id = ? ORDER BY p.id DESC LIMIT ?`,
    )
    .all(userId, limit) as Row[];
  const recent: PointEntry[] = rows.map((r) => ({
    id: r.id as number,
    amount: r.amount as number,
    reason: r.reason as string,
    choreTitle: (r.chore_title as string | null) ?? null,
    perkTitle: (r.perk_title as string | null) ?? null,
    createdAt: r.created_at as string,
  }));
  return { balances: pointBalances(db), recent };
}

// ---------------------------------------------------------------- summary

/** What the first page shows besides the evening. plans.ts adds the plan lines. */
export function summary(
  db: Db,
  me: User,
  timezone: string,
  at = new Date(),
): Omit<Summary, "plans"> {
  const chores = listChores(db, timezone, me.id, at);
  return { upForGrabs: upForGrabs(chores.filter((c) => showsIn("upForGrabs", c))) };
}

// ---------------------------------------------------------------- done totals

/** When this person last finished any chore, or null if never. */
export function lastDoneBy(db: Db, userId: number): string | null {
  const row = db
    .prepare("SELECT MAX(done_at) AS at FROM completions WHERE user_id = ?")
    .get(userId) as Row | undefined;
  return (row?.at as string | null | undefined) ?? null;
}

/**
 * How many chores this person has done this month and in all. Months are
 * calendar months in the family's timezone. These are totals that only go up
 * within their period. Cody never counts what was missed (see DECISIONS.md).
 */
export function doneTotals(db: Db, userId: number, timezone: string, at = new Date()): DoneTotals {
  const allTime = db
    .prepare("SELECT COUNT(*) AS count FROM completions WHERE user_id = ?")
    .get(userId) as Row;
  const month = localDate(at, timezone).slice(0, 7);
  // A day of slack covers any timezone, then the local month decides.
  const from = new Date(Date.parse(`${month}-01T00:00:00Z`) - 86_400_000).toISOString();
  const recent = db
    .prepare("SELECT done_at FROM completions WHERE user_id = ? AND done_at >= ?")
    .all(userId, from) as Row[];
  const thisMonth = recent.filter(
    (r) => localDate(new Date(r.done_at as string), timezone).slice(0, 7) === month,
  ).length;
  return { thisMonth, allTime: allTime.count as number };
}

// ---------------------------------------------------------------- agent spend

/**
 * What Cody's agent runs cost this calendar month, in the family's timezone.
 * Failed runs count, since they can spend money too.
 */
export function agentSpend(db: Db, timezone: string, at = new Date()): AgentSpend {
  const month = localDate(at, timezone).slice(0, 7);
  const from = localMidnight(`${month}-01`, timezone).toISOString();
  // Day 32 always lands in the next month.
  const next = addDays(`${month}-01`, 32).slice(0, 7);
  const until = localMidnight(`${next}-01`, timezone).toISOString();
  const rows = db
    .prepare(
      `SELECT kind, COUNT(*) AS runs, COALESCE(SUM(cost_usd), 0) AS cost FROM agent_runs
       WHERE started_at >= ? AND started_at < ?
       GROUP BY kind ORDER BY cost DESC, kind`,
    )
    .all(from, until) as Row[];
  const byKind = rows.map((r) => ({
    kind: r.kind as string,
    costUsd: r.cost as number,
    runs: r.runs as number,
  }));
  return {
    month,
    costUsd: byKind.reduce((sum, k) => sum + k.costUsd, 0),
    runs: byKind.reduce((sum, k) => sum + k.runs, 0),
    byKind,
  };
}

// ---------------------------------------------------------------- timer

function toTimer(row: Row): Timer {
  return {
    id: row.id as number,
    startedBy: (row.started_by as number | null) ?? null,
    minutes: row.minutes as number,
    startedAt: row.started_at as string,
    endsAt: row.ends_at as string,
    stoppedAt: (row.stopped_at as string | null) ?? null,
  };
}

/** The most recent tidy timer, running or not. */
export function latestTimer(db: Db): Timer | null {
  const row = db.prepare("SELECT * FROM timers ORDER BY id DESC LIMIT 1").get() as Row | undefined;
  return row ? toTimer(row) : null;
}

export function isRunning(timer: Timer | null, at = new Date()): timer is Timer {
  return timer !== null && timer.stoppedAt === null && Date.parse(timer.endsAt) > at.getTime();
}

/** Start a shared tidy timer. Returns the running one if there already is one. */
export function startTimer(db: Db, actor: Actor, minutes: number, at = new Date()): Timer {
  return transaction(db, () => {
    const current = latestTimer(db);
    if (isRunning(current, at)) return current;
    const endsAt = new Date(at.getTime() + minutes * 60_000).toISOString();
    const id = insertId(
      db
        .prepare(
          "INSERT INTO timers (started_by, minutes, started_at, ends_at) VALUES (?, ?, ?, ?)",
        )
        .run(actor.userId, minutes, at.toISOString(), endsAt),
    );
    recordChange(db, actor, {
      entity: "timer",
      entityId: id,
      action: "start",
      summary: `${userName(db, actor.userId)} started a ${minutes}-minute tidy`,
    });
    return latestTimer(db) as Timer;
  });
}

export function stopTimer(db: Db, actor: Actor, at = new Date()): Timer | null {
  return transaction(db, () => {
    const current = latestTimer(db);
    if (!isRunning(current, at)) return current;
    db.prepare("UPDATE timers SET stopped_at = ? WHERE id = ?").run(at.toISOString(), current.id);
    recordChange(db, actor, {
      entity: "timer",
      entityId: current.id,
      action: "stop",
      summary: `${userName(db, actor.userId)} stopped the tidy early`,
    });
    return latestTimer(db);
  });
}

// ---------------------------------------------------------------- settings

function readScope(db: Db, scope: string): Map<string, SettingValue> {
  const rows = db.prepare("SELECT key, value FROM settings WHERE scope = ?").all(scope) as Row[];
  return new Map(rows.map((r) => [r.key as string, JSON.parse(r.value as string) as SettingValue]));
}

/** Whoever was added first set Cody up. That stays true when others join. */
function isFirstPerson(db: Db, userId: number): boolean {
  const { first } = db.prepare("SELECT MIN(id) AS first FROM users").get() as { first: number };
  return first === userId;
}

export function resolveSettings(db: Db, userId: number): ResolvedSetting[] {
  const family = readScope(db, "family");
  const mine = readScope(db, `user:${userId}`);
  return (Object.keys(SETTINGS) as SettingKey[]).map((key) => {
    const def: SettingDef<SettingValue> = SETTINGS[key];
    const familyValue =
      family.get(key) ?? (def.onForFirstPerson ? isFirstPerson(db, userId) : def.default);
    const mineValue = mine.get(key) ?? null;
    return { key, family: familyValue, mine: mineValue, effective: mineValue ?? familyValue };
  });
}

/**
 * Whether this person wants to see points and perks. The one check on the
 * server: ask it before anything says a word about either to someone. Points
 * are earned and kept whatever it returns.
 */
export function showsPoints(db: Db, userId: number): boolean {
  return resolveSettings(db, userId).find((s) => s.key === "showPoints")?.effective === true;
}

/** Set a family default (`userId` null) or a personal override. `null` clears an override. */
export function setSetting(
  db: Db,
  actor: Actor,
  target: { userId: number | null },
  key: string,
  value: SettingValue | null,
): void {
  if (!isSettingKey(key)) throw new NotFoundError(`No setting ${key}`);
  const def = SETTINGS[key];
  if (target.userId === null && "personal" in def) {
    throw new TypeError(`${key} is for each person to set, so it has no family default`);
  }
  if (target.userId !== null && "familyOnly" in def) {
    throw new TypeError(`${key} is one value for the whole family`);
  }
  if (value !== null && typeof value !== typeof def.default) {
    throw new TypeError(`${key} takes a ${typeof def.default}`);
  }
  if (typeof value === "string") guardWrite(value);
  if (def.kind === "time" && value !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value))) {
    throw new TypeError(`${key} takes a time as HH:MM`);
  }
  if (
    def.kind === "hour" &&
    value !== null &&
    !/^(clock|([01]\d|2[0-3]):[0-5]\d)$/.test(String(value))
  ) {
    throw new TypeError(`${key} takes a time as HH:MM, or "clock"`);
  }
  if (value !== null && "choices" in def && !def.choices.some((c) => c.value === value)) {
    throw new TypeError(`${key} takes one of ${def.choices.map((c) => c.value).join(", ")}`);
  }
  if (typeof value === "number") {
    const range = "range" in def ? def.range : undefined;
    if (!Number.isInteger(value) || (range && (value < range.min || value > range.max))) {
      throw new TypeError(
        range
          ? `${key} takes a whole number from ${range.min} to ${range.max}`
          : `${key} takes a whole number`,
      );
    }
  }
  const scope = target.userId === null ? "family" : `user:${target.userId}`;
  transaction(db, () => {
    if (value === null) {
      db.prepare("DELETE FROM settings WHERE scope = ? AND key = ?").run(scope, key);
    } else {
      db.prepare(
        "INSERT INTO settings (scope, key, value) VALUES (?, ?, ?) ON CONFLICT (scope, key) DO UPDATE SET value = excluded.value",
      ).run(scope, key, JSON.stringify(value));
    }
    const who = target.userId === null ? "the family default" : userName(db, target.userId);
    recordChange(db, actor, {
      entity: "setting",
      entityId: null,
      action: "update",
      // What somebody chose about their own brief is nobody else's business.
      summary:
        def.group === "briefs" && target.userId !== null
          ? `Changed how ${who}'s briefs work`
          : `${def.label} for ${who}: ${value === null ? "back to the family default" : choiceLabel(key, value)}`,
    });
  });
}

// ---------------------------------------------------------------- briefs

export function toBrief(row: Row): Brief {
  return {
    id: row.id as number,
    userId: row.user_id as number,
    kind: row.kind as BriefKind,
    forDate: row.for_date as string,
    body: row.body as string,
    blocks: row.blocks ? (JSON.parse(row.blocks as string) as BriefBlock[]) : null,
    sources: row.sources ? (JSON.parse(row.sources as string) as BriefSource[]) : [],
    trigger: row.trigger as BriefTrigger,
    createdAt: row.created_at as string,
  };
}

export interface BriefInput {
  userId: number;
  kind: BriefKind;
  /** The family date the brief is for, YYYY-MM-DD. */
  forDate: string;
  body: string;
  /** Null for a plain brief. */
  blocks?: readonly BriefBlock[] | null;
  sources?: readonly BriefSource[];
  trigger: BriefTrigger;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

/**
 * Save a brief Cody wrote. The body is model output about the family, so it
 * passes the never-store guard like any other free text. So does every word in
 * its blocks. A guard failure saves nothing.
 */
export function saveBrief(db: Db, input: BriefInput): Brief {
  const sources = input.sources ?? [];
  guardWrite(input.body, ...textsIn(input.blocks), ...sources.flatMap((s) => [s.title, s.url]));
  return transaction(db, () => {
    const id = insertId(
      db
        .prepare(
          `INSERT INTO briefs (user_id, kind, for_date, body, trigger, model, input_tokens,
             output_tokens, sources, blocks, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          input.userId,
          input.kind,
          input.forDate,
          input.body,
          input.trigger,
          input.model,
          input.inputTokens,
          input.outputTokens,
          sources.length > 0 ? JSON.stringify(sources) : null,
          input.blocks ? JSON.stringify(input.blocks) : null,
          now(),
        ),
    );
    recordChange(
      db,
      { userId: input.userId, via: "cody" },
      {
        entity: "brief",
        entityId: id,
        action: "create",
        summary: `Wrote ${userName(db, input.userId)}'s ${BRIEF_NAME[input.kind]}`,
      },
    );
    return toBrief(db.prepare("SELECT * FROM briefs WHERE id = ?").get(id) as Row);
  });
}

export function latestBrief(db: Db, userId: number, kind: BriefKind): Brief | null {
  const row = db
    .prepare("SELECT * FROM briefs WHERE user_id = ? AND kind = ? ORDER BY id DESC LIMIT 1")
    .get(userId, kind) as Row | undefined;
  return row ? toBrief(row) : null;
}

/** How many briefs a person asked for since `since`. Bounds the spend on the button. */
export function onDemandBriefsSince(db: Db, userId: number, since: Date): number {
  const row = db
    .prepare(
      "SELECT COUNT(*) AS n FROM briefs WHERE user_id = ? AND trigger = 'on-demand' AND created_at >= ?",
    )
    .get(userId, since.toISOString()) as { n: number };
  return row.n;
}

// ---------------------------------------------------------------- chore sessions
//
// A session is one person working on one chore, from Start until done, stop
// or expiry. Later features read them: learned estimates and best times use
// `listDoneSessions`, and the "who's tidying now" view uses `listOpenSessions`.

/** A session open this long closes as expired. Expired sessions never count for timing. */
export const SESSION_LIMIT_MS = 2 * 3_600_000;

/** A session change that can't happen, such as joining one that already finished. */
export class SessionError extends Error {
  override name = "SessionError";
}

const SESSION_SELECT = `
  SELECT s.*, c.title AS chore_title, c.area_id AS chore_area_id
  FROM chore_sessions s JOIN chores c ON c.id = s.chore_id
`;

function toSession(row: Row): ChoreSession {
  const startedAt = row.started_at as string;
  const endedAt = (row.ended_at as string | null) ?? null;
  return {
    id: row.id as number,
    choreId: row.chore_id as number,
    choreTitle: row.chore_title as string,
    areaId: (row.chore_area_id as number | null) ?? null,
    userId: row.user_id as number,
    joinedSessionId: (row.joined_session_id as number | null) ?? null,
    startedAt,
    endedAt,
    outcome: (row.outcome as SessionOutcome | null) ?? null,
    durationMs: endedAt === null ? null : Date.parse(endedAt) - Date.parse(startedAt),
  };
}

export function getSession(db: Db, id: number): ChoreSession {
  const row = db.prepare(`${SESSION_SELECT} WHERE s.id = ?`).get(id) as Row | undefined;
  if (!row) throw new NotFoundError(`No session ${id}`);
  return toSession(row);
}

/** Sessions started at or before this instant are past the limit. */
const limitCutoff = (at: Date) => new Date(at.getTime() - SESSION_LIMIT_MS).toISOString();

/**
 * Every open session, oldest first. A session past the limit is left out even
 * before `expireSessions` closes it, so it never shows as running.
 */
export function listOpenSessions(db: Db, at = new Date()): ChoreSession[] {
  return (
    db
      .prepare(
        `${SESSION_SELECT} WHERE s.ended_at IS NULL AND s.started_at > ? ORDER BY s.started_at`,
      )
      .all(limitCutoff(at)) as Row[]
  ).map(toSession);
}

/** The person's open session, if they have one. */
export function openSessionFor(db: Db, userId: number, at = new Date()): ChoreSession | null {
  return listOpenSessions(db, at).find((s) => s.userId === userId) ?? null;
}

/**
 * Sessions that ended with the chore done, newest first. These are the only
 * sessions that count for timing. Stopped and expired ones never do.
 */
export function listDoneSessions(
  db: Db,
  filter: { choreId?: number; userId?: number; limit?: number } = {},
): ChoreSession[] {
  const where = ["s.outcome = 'done'"];
  const params: number[] = [];
  if (filter.choreId !== undefined) {
    where.push("s.chore_id = ?");
    params.push(filter.choreId);
  }
  if (filter.userId !== undefined) {
    where.push("s.user_id = ?");
    params.push(filter.userId);
  }
  params.push(filter.limit ?? -1);
  return (
    db
      .prepare(`${SESSION_SELECT} WHERE ${where.join(" AND ")} ORDER BY s.ended_at DESC LIMIT ?`)
      .all(...params) as Row[]
  ).map(toSession);
}

/**
 * Whether a session was part of a joined group: it joined someone, or someone
 * joined it. Joining needs the other session open at the time, so the people
 * worked at the same time.
 */
function sessionHadCompany(db: Db, session: ChoreSession): boolean {
  const root = session.joinedSessionId ?? session.id;
  const row = db
    .prepare(
      `SELECT COUNT(DISTINCT user_id) AS people FROM chore_sessions
       WHERE (id = ? OR joined_session_id = ?) AND user_id != ?`,
    )
    .get(root, root, session.userId) as Row;
  return (row.people as number) > 0;
}

function sessionLength(ms: number | null): string {
  const minutes = Math.round((ms ?? 0) / 60_000);
  return minutes < 1 ? "under a minute" : `${minutes} min`;
}

/** Close a session's row. The caller records the history entry. */
function endSession(db: Db, id: number, outcome: SessionOutcome, endedAt: string): ChoreSession {
  db.prepare("UPDATE chore_sessions SET ended_at = ?, outcome = ? WHERE id = ?").run(
    endedAt,
    outcome,
    id,
  );
  return getSession(db, id);
}

/**
 * Close every session open longer than the limit, as expired. The end time is
 * the moment it reached the limit. Returns how many it closed.
 */
export function expireSessions(db: Db, at = new Date()): number {
  const system: Actor = { userId: null, via: "system" };
  return transaction(db, () => {
    const stale = (
      db
        .prepare(`${SESSION_SELECT} WHERE s.ended_at IS NULL AND s.started_at <= ?`)
        .all(limitCutoff(at)) as Row[]
    ).map(toSession);
    for (const before of stale) {
      const endedAt = new Date(Date.parse(before.startedAt) + SESSION_LIMIT_MS).toISOString();
      const after = endSession(db, before.id, "expired", endedAt);
      recordChange(
        db,
        system,
        {
          entity: "session",
          entityId: before.id,
          action: "expire",
          summary: `${userName(db, before.userId)}'s "${before.choreTitle}" ran past 2 hours and closed`,
        },
        before,
        after,
      );
    }
    return stale.length;
  });
}

function stopOpenSession(db: Db, actor: Actor, before: ChoreSession, at: Date): ChoreSession {
  const after = endSession(db, before.id, "stopped", at.toISOString());
  recordChange(
    db,
    actor,
    {
      entity: "session",
      entityId: before.id,
      action: "stop",
      summary: `${userName(db, before.userId)} stopped "${before.choreTitle}" after ${sessionLength(after.durationMs)}`,
    },
    before,
    after,
  );
  return after;
}

/**
 * Start a chore. Starting the chore you are already on returns that session.
 * Starting a different one stops the session you had open, so each person has
 * one at a time. `joinSessionId` links the new session to a running one, and
 * the link always points at the first session of the group.
 */
export function startSession(
  db: Db,
  actor: Actor,
  timezone: string,
  choreId: number,
  options: { joinSessionId?: number | null } = {},
  at = new Date(),
): ChoreSession {
  const userId = actor.userId;
  if (userId === null) throw new SessionError("Only a person can start a chore.");
  return transaction(db, () => {
    expireSessions(db, at);
    const chore = getChore(db, choreId, timezone, actor.userId);
    const current = openSessionFor(db, userId, at);
    if (current?.choreId === choreId) return current;

    let joined: ChoreSession | null = null;
    if (options.joinSessionId) {
      const target = getSession(db, options.joinSessionId);
      if (target.userId === userId) throw new SessionError("That's your own session.");
      if (target.endedAt !== null) {
        throw new SessionError(
          `${userName(db, target.userId)} already finished "${target.choreTitle}".`,
        );
      }
      joined = target.joinedSessionId === null ? target : getSession(db, target.joinedSessionId);
    }

    if (current) stopOpenSession(db, actor, current, at);
    const id = insertId(
      db
        .prepare(
          "INSERT INTO chore_sessions (chore_id, user_id, joined_session_id, started_at) VALUES (?, ?, ?, ?)",
        )
        .run(choreId, userId, joined?.id ?? null, at.toISOString()),
    );
    const session = getSession(db, id);
    const name = userName(db, userId);
    recordChange(
      db,
      actor,
      {
        entity: "session",
        entityId: id,
        action: "start",
        summary: joined
          ? `${name} joined ${userName(db, joined.userId)} and started "${chore.title}"`
          : `${name} started "${chore.title}"`,
      },
      null,
      session,
    );
    return session;
  });
}

/** Stop a session without finishing the chore. Only the person doing it can stop it. */
export function stopSession(db: Db, actor: Actor, id: number, at = new Date()): ChoreSession {
  return transaction(db, () => {
    expireSessions(db, at);
    const session = getSession(db, id);
    if (session.userId !== actor.userId) {
      throw new SessionError(`Only ${userName(db, session.userId)} can stop that.`);
    }
    if (session.endedAt !== null) return session;
    return stopOpenSession(db, actor, session, at);
  });
}
