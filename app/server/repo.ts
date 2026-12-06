// Every read and write of family data goes through here.
//
// Each write does three things in one transaction: it checks free text with
// the never-store guard, it changes the row, and it appends a history entry.
// The history log is what makes undo, the history page and a year-end review
// possible, so a write that skips it is a bug.

import { guardWrite } from "../shared/neverStore.ts";
import {
  isSettingKey,
  isValidSettingValue,
  type ResolvedSetting,
  SETTINGS,
  type SettingDef,
  type SettingKey,
  type SettingValue,
} from "../shared/settings.ts";
import type {
  Area,
  Brief,
  BriefKind,
  BriefTrigger,
  Cadence,
  Chore,
  HistoryEntry,
  Summary,
  Timer,
  User,
  Via,
} from "../shared/types.ts";
import { isDue } from "./dates.ts";
import { type Db, transaction } from "./db.ts";

export interface Actor {
  userId: number | null;
  via: Via;
}

export class NotFoundError extends Error {
  override name = "NotFoundError";
}

type Row = Record<string, unknown>;

const now = () => new Date().toISOString();

function insertId(result: { lastInsertRowid: number | bigint }): number {
  return Number(result.lastInsertRowid);
}

/** Append a history entry. Call inside the same transaction as the change. */
export function recordChange(
  db: Db,
  actor: Actor,
  entry: { entity: string; entityId: number | null; action: string; summary: string },
  before: unknown = null,
  after: unknown = null,
): void {
  db.prepare(
    `INSERT INTO history (at, actor_id, via, entity, entity_id, action, summary, before, after)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    now(),
    actor.userId,
    actor.via,
    entry.entity,
    entry.entityId,
    entry.action,
    entry.summary,
    before === null ? null : JSON.stringify(before),
    after === null ? null : JSON.stringify(after),
  );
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

export function createUser(
  db: Db,
  actor: Actor,
  input: { name: string; tailscaleLogin?: string | null; color?: string },
): User {
  guardWrite(input.name);
  return transaction(db, () => {
    const id = insertId(
      db
        .prepare("INSERT INTO users (name, tailscale_login, color, created_at) VALUES (?, ?, ?, ?)")
        .run(input.name, input.tailscaleLogin ?? null, input.color ?? "#e4572e", now()),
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

function userName(db: Db, id: number | null): string {
  if (id === null) return "nobody";
  return getUser(db, id)?.name ?? "someone";
}

// ---------------------------------------------------------------- areas

function toArea(row: Row): Area {
  return {
    id: row.id as number,
    name: row.name as string,
    ownerId: (row.owner_id as number | null) ?? null,
  };
}

export function listAreas(db: Db): Area[] {
  return (db.prepare("SELECT * FROM areas ORDER BY name").all() as Row[]).map(toArea);
}

function getArea(db: Db, id: number): Area {
  const row = db.prepare("SELECT * FROM areas WHERE id = ?").get(id) as Row | undefined;
  if (!row) throw new NotFoundError(`No area ${id}`);
  return toArea(row);
}

export function createArea(
  db: Db,
  actor: Actor,
  input: { name: string; ownerId: number | null },
): Area {
  guardWrite(input.name);
  return transaction(db, () => {
    const id = insertId(
      db
        .prepare("INSERT INTO areas (name, owner_id, created_at) VALUES (?, ?, ?)")
        .run(input.name, input.ownerId, now()),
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
  input: { name?: string; ownerId?: number | null },
): Area {
  guardWrite(input.name);
  return transaction(db, () => {
    const before = getArea(db, id);
    const name = input.name ?? before.name;
    const ownerId = input.ownerId === undefined ? before.ownerId : input.ownerId;
    db.prepare("UPDATE areas SET name = ?, owner_id = ? WHERE id = ?").run(name, ownerId, id);
    const after = getArea(db, id);
    const summary =
      before.ownerId !== after.ownerId
        ? `${after.name} moved from ${userName(db, before.ownerId)} to ${userName(db, after.ownerId)}`
        : `Renamed ${before.name} to ${after.name}`;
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

// ---------------------------------------------------------------- chores

const CHORE_SELECT = `
  SELECT c.*, a.owner_id AS area_owner_id,
         (SELECT done_at FROM completions WHERE chore_id = c.id ORDER BY done_at DESC LIMIT 1) AS last_done_at,
         (SELECT user_id FROM completions WHERE chore_id = c.id ORDER BY done_at DESC LIMIT 1) AS last_done_by
  FROM chores c LEFT JOIN areas a ON a.id = c.area_id
`;

function toChore(row: Row, at: Date, timezone: string): Chore {
  const assigneeId = (row.assignee_id as number | null) ?? null;
  const cadence = row.cadence as Cadence;
  const lastDoneAt = (row.last_done_at as string | null) ?? null;
  return {
    id: row.id as number,
    title: row.title as string,
    areaId: (row.area_id as number | null) ?? null,
    assigneeId,
    effectiveAssigneeId: assigneeId ?? (row.area_owner_id as number | null) ?? null,
    cadence,
    minimum: row.minimum === 1,
    lastDoneAt,
    lastDoneBy: (row.last_done_by as number | null) ?? null,
    due: isDue(cadence, lastDoneAt, at, timezone),
  };
}

export function listChores(db: Db, timezone: string, at = new Date()): Chore[] {
  return (db.prepare(`${CHORE_SELECT} WHERE c.archived = 0 ORDER BY c.title`).all() as Row[]).map(
    (row) => toChore(row, at, timezone),
  );
}

function getChore(db: Db, id: number, timezone: string): Chore {
  const row = db.prepare(`${CHORE_SELECT} WHERE c.id = ? AND c.archived = 0`).get(id) as
    | Row
    | undefined;
  if (!row) throw new NotFoundError(`No chore ${id}`);
  return toChore(row, new Date(), timezone);
}

export interface ChoreInput {
  title: string;
  areaId: number | null;
  assigneeId: number | null;
  cadence: Cadence;
  minimum?: boolean;
}

export function createChore(db: Db, actor: Actor, timezone: string, input: ChoreInput): Chore {
  guardWrite(input.title);
  return transaction(db, () => {
    const id = insertId(
      db
        .prepare(
          "INSERT INTO chores (title, area_id, assignee_id, cadence, minimum, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run(
          input.title,
          input.areaId,
          input.assigneeId,
          input.cadence,
          input.minimum ? 1 : 0,
          now(),
        ),
    );
    const chore = getChore(db, id, timezone);
    recordChange(
      db,
      actor,
      {
        entity: "chore",
        entityId: id,
        action: "create",
        summary: `Added "${chore.title}" for ${userName(db, chore.effectiveAssigneeId)}`,
      },
      null,
      chore,
    );
    return chore;
  });
}

export function updateChore(
  db: Db,
  actor: Actor,
  timezone: string,
  id: number,
  input: Partial<ChoreInput>,
): Chore {
  guardWrite(input.title);
  return transaction(db, () => {
    const before = getChore(db, id, timezone);
    const next = {
      title: input.title ?? before.title,
      areaId: input.areaId === undefined ? before.areaId : input.areaId,
      assigneeId: input.assigneeId === undefined ? before.assigneeId : input.assigneeId,
      cadence: input.cadence ?? before.cadence,
      minimum: input.minimum ?? before.minimum,
    };
    db.prepare(
      "UPDATE chores SET title = ?, area_id = ?, assignee_id = ?, cadence = ?, minimum = ? WHERE id = ?",
    ).run(next.title, next.areaId, next.assigneeId, next.cadence, next.minimum ? 1 : 0, id);
    const after = getChore(db, id, timezone);
    let summary = `Changed "${after.title}"`;
    if (before.effectiveAssigneeId !== after.effectiveAssigneeId) {
      summary = `"${after.title}" moved to ${userName(db, after.effectiveAssigneeId)}`;
    } else if (before.minimum !== after.minimum) {
      summary = after.minimum
        ? `"${after.title}" is now part of the minimum evening`
        : `"${after.title}" is no longer part of the minimum evening`;
    }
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

export function completeChore(db: Db, actor: Actor, timezone: string, id: number): Chore {
  return transaction(db, () => {
    const before = getChore(db, id, timezone);
    const completion = insertId(
      db
        .prepare("INSERT INTO completions (chore_id, user_id, done_at) VALUES (?, ?, ?)")
        .run(id, actor.userId, now()),
    );
    recordChange(
      db,
      actor,
      {
        entity: "chore",
        entityId: id,
        action: "complete",
        summary: `${userName(db, actor.userId)} did "${before.title}"`,
      },
      null,
      { completionId: completion },
    );
    return getChore(db, id, timezone);
  });
}

export function archiveChore(db: Db, actor: Actor, timezone: string, id: number): void {
  transaction(db, () => {
    const before = getChore(db, id, timezone);
    db.prepare("UPDATE chores SET archived = 1 WHERE id = ?").run(id);
    recordChange(
      db,
      actor,
      { entity: "chore", entityId: id, action: "archive", summary: `Removed "${before.title}"` },
      before,
    );
  });
}

/** Bring back a removed chore. Used by undo. */
export function restoreChore(db: Db, actor: Actor, timezone: string, id: number): Chore {
  return transaction(db, () => {
    db.prepare("UPDATE chores SET archived = 0 WHERE id = ?").run(id);
    const chore = getChore(db, id, timezone);
    recordChange(db, actor, {
      entity: "chore",
      entityId: id,
      action: "restore",
      summary: `Brought back "${chore.title}"`,
    });
    return chore;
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

export function listHistory(db: Db, limit = 100): HistoryEntry[] {
  const rows = db.prepare("SELECT * FROM history ORDER BY id DESC LIMIT ?").all(limit) as Row[];
  // Only the newest change to a thing can be undone. Undoing an older one
  // would throw away everything that happened to it since.
  const seen = new Set<string>();
  return rows.map((row) => {
    const key = `${row.entity}:${row.entity_id}`;
    const newest = !seen.has(key);
    seen.add(key);
    const undone = row.undone_by !== null && row.undone_by !== undefined;
    return {
      id: row.id as number,
      at: row.at as string,
      actorId: (row.actor_id as number | null) ?? null,
      via: row.via as Via,
      entity: row.entity as string,
      entityId: (row.entity_id as number | null) ?? null,
      action: row.action as string,
      summary: row.summary as string,
      undone,
      undoable:
        newest &&
        !undone &&
        isUndoable(row.entity as string, row.action as string) &&
        // Undo needs the old state, or for a completion, which one to remove.
        (row.action === "create" || row.action === "archive" || hasDetail(row)),
    };
  });
}

const UNDOABLE = new Set([
  "chore:create",
  "chore:update",
  "chore:complete",
  "chore:archive",
  "area:update",
  "note:create",
  "note:update",
  "note:archive",
]);

function hasDetail(row: Row): boolean {
  return row.action === "complete" ? row.after !== null : row.before !== null;
}

export function isUndoable(entity: string, action: string): boolean {
  return UNDOABLE.has(`${entity}:${action}`);
}

// ---------------------------------------------------------------- summary

export function summary(db: Db, me: User, timezone: string, at = new Date()): Summary {
  const weekAgo = new Date(at.getTime() - 7 * 86_400_000).toISOString();
  const counts = db
    .prepare(
      `SELECT user_id, COUNT(*) AS count FROM completions
       WHERE done_at >= ? AND user_id IS NOT NULL GROUP BY user_id`,
    )
    .all(weekAgo) as Row[];
  const mine = listChores(db, timezone, at).filter((c) => c.effectiveAssigneeId === me.id);
  const minimum = mine.filter((c) => c.minimum);
  return {
    me,
    dueForMe: mine
      .filter((c) => c.due)
      .sort((a, b) => Number(b.minimum) - Number(a.minimum) || a.title.localeCompare(b.title)),
    minimum: { total: minimum.length, done: minimum.filter((c) => !c.due).length },
    doneThisWeek: counts.map((r) => ({ userId: r.user_id as number, count: r.count as number })),
    recent: listHistory(db, 8),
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

/** A setting value as a person reads it: a choice's label, not its stored value. */
function shown(key: SettingKey, value: SettingValue): string {
  const def: SettingDef<SettingValue> = SETTINGS[key];
  return def.options?.find((o) => o.value === value)?.label ?? String(value);
}

function readScope(db: Db, scope: string): Map<string, SettingValue> {
  const rows = db.prepare("SELECT key, value FROM settings WHERE scope = ?").all(scope) as Row[];
  return new Map(rows.map((r) => [r.key as string, JSON.parse(r.value as string) as SettingValue]));
}

export function resolveSettings(db: Db, userId: number): ResolvedSetting[] {
  const family = readScope(db, "family");
  const mine = readScope(db, `user:${userId}`);
  return (Object.keys(SETTINGS) as SettingKey[]).map((key) => {
    const familyValue = family.get(key) ?? SETTINGS[key].default;
    const mineValue = mine.get(key) ?? null;
    return { key, family: familyValue, mine: mineValue, effective: mineValue ?? familyValue };
  });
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
  if (value !== null && !isValidSettingValue(key, value)) {
    throw new TypeError(`${String(value)} isn't a value ${key} takes`);
  }
  if (typeof value === "string") guardWrite(value);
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
      summary: `${def.label} for ${who}: ${value === null ? "back to the family default" : shown(key, value)}`,
    });
  });
}

// ---------------------------------------------------------------- briefs

function toBrief(row: Row): Brief {
  return {
    id: row.id as number,
    userId: row.user_id as number,
    kind: row.kind as BriefKind,
    forDate: row.for_date as string,
    body: row.body as string,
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
  trigger: BriefTrigger;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

const BRIEF_NAME: Record<BriefKind, string> = { morning: "morning brief", weekly: "weekly brief" };

/**
 * Save a brief Cody wrote. The body is model output about the family, so it
 * passes the never-store guard like any other free text. A guard failure
 * saves nothing.
 */
export function saveBrief(db: Db, input: BriefInput): Brief {
  guardWrite(input.body);
  return transaction(db, () => {
    const id = insertId(
      db
        .prepare(
          `INSERT INTO briefs (user_id, kind, for_date, body, trigger, model, input_tokens,
             output_tokens, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
