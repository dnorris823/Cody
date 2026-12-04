// Every read and write of family data goes through here.
//
// Each write does three things in one transaction: it checks free text with
// the never-store guard, it changes the row, and it appends a history entry.
// The history log is what makes undo, the history page and a year-end review
// possible, so a write that skips it is a bug.

import { guardWrite } from "../shared/neverStore.ts";
import {
  isSettingKey,
  type ResolvedSetting,
  SETTINGS,
  type SettingKey,
  type SettingValue,
} from "../shared/settings.ts";
import type { Area, Cadence, Chore, HistoryEntry, Summary, User, Via } from "../shared/types.ts";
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

function record(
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
    record(db, actor, {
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
    record(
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
    record(db, actor, { entity: "area", entityId: id, action: "update", summary }, before, after);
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
}

export function createChore(db: Db, actor: Actor, timezone: string, input: ChoreInput): Chore {
  guardWrite(input.title);
  return transaction(db, () => {
    const id = insertId(
      db
        .prepare(
          "INSERT INTO chores (title, area_id, assignee_id, cadence, created_at) VALUES (?, ?, ?, ?, ?)",
        )
        .run(input.title, input.areaId, input.assigneeId, input.cadence, now()),
    );
    const chore = getChore(db, id, timezone);
    record(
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
    };
    db.prepare(
      "UPDATE chores SET title = ?, area_id = ?, assignee_id = ?, cadence = ? WHERE id = ?",
    ).run(next.title, next.areaId, next.assigneeId, next.cadence, id);
    const after = getChore(db, id, timezone);
    const summary =
      before.effectiveAssigneeId !== after.effectiveAssigneeId
        ? `"${after.title}" moved to ${userName(db, after.effectiveAssigneeId)}`
        : `Changed "${after.title}"`;
    record(db, actor, { entity: "chore", entityId: id, action: "update", summary }, before, after);
    return after;
  });
}

export function completeChore(db: Db, actor: Actor, timezone: string, id: number): Chore {
  return transaction(db, () => {
    const before = getChore(db, id, timezone);
    db.prepare("INSERT INTO completions (chore_id, user_id, done_at) VALUES (?, ?, ?)").run(
      id,
      actor.userId,
      now(),
    );
    record(db, actor, {
      entity: "chore",
      entityId: id,
      action: "complete",
      summary: `${userName(db, actor.userId)} did "${before.title}"`,
    });
    return getChore(db, id, timezone);
  });
}

export function archiveChore(db: Db, actor: Actor, timezone: string, id: number): void {
  transaction(db, () => {
    const before = getChore(db, id, timezone);
    db.prepare("UPDATE chores SET archived = 1 WHERE id = ?").run(id);
    record(
      db,
      actor,
      { entity: "chore", entityId: id, action: "archive", summary: `Removed "${before.title}"` },
      before,
    );
  });
}

// ---------------------------------------------------------------- history

export function listHistory(db: Db, limit = 100): HistoryEntry[] {
  return (db.prepare("SELECT * FROM history ORDER BY id DESC LIMIT ?").all(limit) as Row[]).map(
    (row) => ({
      id: row.id as number,
      at: row.at as string,
      actorId: (row.actor_id as number | null) ?? null,
      via: row.via as Via,
      entity: row.entity as string,
      entityId: (row.entity_id as number | null) ?? null,
      action: row.action as string,
      summary: row.summary as string,
    }),
  );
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
  return {
    me,
    dueForMe: listChores(db, timezone, at).filter((c) => c.due && c.effectiveAssigneeId === me.id),
    doneThisWeek: counts.map((r) => ({ userId: r.user_id as number, count: r.count as number })),
    recent: listHistory(db, 8),
  };
}

// ---------------------------------------------------------------- settings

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
  if (value !== null && typeof value !== typeof def.default) {
    throw new TypeError(`${key} takes a ${typeof def.default}`);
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
    record(db, actor, {
      entity: "setting",
      entityId: null,
      action: "update",
      summary: `${def.label} for ${who}: ${value === null ? "back to the family default" : String(value)}`,
    });
  });
}
