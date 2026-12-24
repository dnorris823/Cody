// Each person's list for one evening (docs/redesign/PLAN.md). Cody picks it from their
// time and shared/tonight.ts, once a day, and keeps it. So ticking one off never brings
// another, and two people who look at the same evening see the same chores.
//
// The list is worked out the first time anyone asks for that day. Picking it writes no
// history, because nobody did anything. What a person changes does write one. Minutes are
// never in it: everyone can read the History page, and your time is only yours.

import { minutesFor } from "../shared/load.ts";
import { isLeftover } from "../shared/plans.ts";
import { isFinished } from "../shared/tasks.ts";
import {
  byTonight,
  EVENING_MAX,
  EVENING_MIN,
  fitEvening,
  isForTonight,
  USUAL_EVENINGS,
  whyTonight,
} from "../shared/tonight.ts";
import type { Chore, Tonight, TonightChore } from "../shared/types.ts";
import { dayOfWeek, localDate } from "./dates.ts";
import { type Db, transaction } from "./db.ts";
import {
  type Actor,
  getChore,
  getUser,
  listChores,
  listUsers,
  NotFoundError,
  recordChange,
} from "./repo.ts";

/** A change to tonight's list that doesn't fit, such as adding someone else's chore. */
export class TonightError extends Error {
  override name = "TonightError";
}

type Row = Record<string, unknown>;
interface Kept {
  choreId: number;
  how: "picked" | "added";
}

// ---------------------------------------------------------------- a person's time

/** Their usual minutes for each weekday, Sunday first. */
export function usualEvenings(db: Db, userId: number): number[] {
  const usual = [...USUAL_EVENINGS];
  const rows = db
    .prepare("SELECT weekday, minutes FROM usual_evenings WHERE user_id = ?")
    .all(userId) as Row[];
  for (const r of rows) usual[r.weekday as number] = r.minutes as number;
  return usual;
}

function checkMinutes(minutes: number): void {
  if (!Number.isInteger(minutes) || minutes < EVENING_MIN || minutes > EVENING_MAX) {
    throw new TypeError(`An evening takes ${EVENING_MIN} to ${EVENING_MAX} minutes`);
  }
}

// ---------------------------------------------------------------- the list

/** Every chore as it is now, without what is left of a plan that is over. */
function chores(db: Db, timezone: string, viewerId: number, at: Date): Chore[] {
  const today = localDate(at, timezone);
  return listChores(db, timezone, viewerId, at).filter((c) => !isLeftover(c, today));
}

/** Who did it today. Null when nobody has. */
function doneOn(chore: Chore, today: string, timezone: string): TonightChore["done"] {
  if (chore.lastDoneAt === null) return null;
  return localDate(new Date(chore.lastDoneAt), timezone) === today
    ? { byId: chore.lastDoneBy, at: chore.lastDoneAt }
    : null;
}

function keptFor(db: Db, userId: number, today: string): Kept[] {
  const rows = db
    .prepare(
      "SELECT chore_id, how FROM evening_chores WHERE user_id = ? AND date = ? ORDER BY place",
    )
    .all(userId, today) as Row[];
  return rows.map((r) => ({ choreId: r.chore_id as number, how: r.how as Kept["how"] }));
}

function append(db: Db, userId: number, today: string, ids: number[], how: Kept["how"]): void {
  const { next } = db
    .prepare(
      "SELECT COALESCE(MAX(place), 0) + 1 AS next FROM evening_chores WHERE user_id = ? AND date = ?",
    )
    .get(userId, today) as { next: number };
  const add = db.prepare(
    `INSERT INTO evening_chores (user_id, date, chore_id, how, place) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id, date, chore_id) DO UPDATE SET how = excluded.how`,
  );
  for (const [i, id] of ids.entries()) add.run(userId, today, id, how, next + i);
}

interface Evening {
  minutes: number;
  kept: Kept[];
}

/**
 * This person's evening, picked now if nobody has asked for it yet. With nothing due
 * there is nothing to keep, so a chore that turns up later still gets its chance.
 */
function eveningFor(db: Db, userId: number, all: readonly Chore[], today: string): Evening {
  const usual = usualEvenings(db, userId)[dayOfWeek(today)] as number;
  const row = db
    .prepare("SELECT minutes, picked FROM evenings WHERE user_id = ? AND date = ?")
    .get(userId, today) as { minutes: number; picked: number } | undefined;
  const minutes = row?.minutes ?? usual;
  const kept = keptFor(db, userId, today);
  if (row?.picked) return { minutes, kept };
  const picked = fitEvening(mineTonight(all, userId, today, kept), minutes, today, used(all, kept));
  if (picked.length === 0) return { minutes, kept };
  transaction(db, () => {
    db.prepare(
      `INSERT INTO evenings (user_id, date, minutes, picked) VALUES (?, ?, ?, 1)
       ON CONFLICT (user_id, date) DO UPDATE SET picked = 1`,
    ).run(userId, today, minutes);
    append(
      db,
      userId,
      today,
      picked.map((c) => c.id),
      "picked",
    );
  });
  return { minutes, kept: keptFor(db, userId, today) };
}

/** Theirs and due by tonight, and not on the list already. */
function mineTonight(
  all: readonly Chore[],
  userId: number,
  today: string,
  kept: readonly Kept[],
): Chore[] {
  const on = new Set(kept.map((k) => k.choreId));
  return all.filter(
    (c) => c.effectiveAssigneeId === userId && isForTonight(c, today) && !on.has(c.id),
  );
}

/** The minutes that chores on the list take. */
function used(all: readonly Chore[], kept: readonly Kept[]): number {
  const on = new Set(kept.map((k) => k.choreId));
  return all.filter((c) => on.has(c.id)).reduce((sum, c) => sum + minutesFor(c), 0);
}

/**
 * One person's list and what can wait. A chore on the list leaves it when it is removed,
 * goes to someone else, or starts to wait for another. It stays when it is done.
 */
function listFor(
  db: Db,
  timezone: string,
  userId: number,
  all: readonly Chore[],
  today: string,
): { minutes: number; list: TonightChore[]; rest: TonightChore[] } {
  const { minutes, kept } = eveningFor(db, userId, all, today);
  const byId = new Map(all.map((c) => [c.id, c]));
  const list: TonightChore[] = [];
  for (const { choreId, how } of kept) {
    const chore = byId.get(choreId);
    if (!chore) continue;
    const done = doneOn(chore, today, timezone);
    // What Cody picked goes when its day moves. What they added stays, due or not.
    const open = how === "added" ? !isFinished(chore) : chore.due;
    const still = chore.effectiveAssigneeId === userId && !chore.waiting && open;
    if (!done && !still) continue;
    const why = how === "added" ? { kind: "added" as const } : whyTonight(chore, today);
    list.push({ choreId, why, done });
  }
  // One they took over for this round is theirs tonight. They just said so.
  const on = new Set(list.map((t) => t.choreId));
  const rest: TonightChore[] = [];
  for (const chore of mineTonight(all, userId, today, kept).sort(byTonight(today))) {
    if (chore.handoff?.state === "accepted" && chore.handoff.toId === userId) {
      const why = { kind: "took" as const, fromId: chore.handoff.fromId };
      list.push({ choreId: chore.id, why, done: null });
      on.add(chore.id);
    } else {
      rest.push({ choreId: chore.id, why: whyTonight(chore, today), done: null });
    }
  }
  // What they did today without it being on the list still counts.
  for (const chore of all) {
    const done = doneOn(chore, today, timezone);
    if (done?.byId === userId && !on.has(chore.id))
      list.push({ choreId: chore.id, why: { kind: "today" }, done });
  }
  return { minutes, list, rest };
}

/** The evening as `meId` sees it: their own in full, and the names on everyone else's. */
export function tonight(db: Db, timezone: string, meId: number, at = new Date()): Tonight {
  const date = localDate(at, timezone);
  const all = chores(db, timezone, meId, at);
  const { minutes, list, rest } = listFor(db, timezone, meId, all, date);
  const others = listUsers(db)
    .filter((u) => u.id !== meId)
    .map((u) => ({
      userId: u.id,
      list: listFor(db, timezone, u.id, all, date).list.map(({ choreId, done }) => ({
        choreId,
        done: done !== null,
      })),
    }));
  const named = new Set([...list, ...rest, ...others.flatMap((o) => o.list)].map((t) => t.choreId));
  return {
    date,
    minutes,
    usual: usualEvenings(db, meId),
    list,
    rest,
    others,
    chores: all.filter((c) => named.has(c.id)),
  };
}

/** The minutes left on a person's list tonight. */
export function minutesLeft(
  db: Db,
  timezone: string,
  userId: number,
  all: readonly Chore[],
  today: string,
): number {
  const byId = new Map(all.map((c) => [c.id, c]));
  return listFor(db, timezone, userId, all, today)
    .list.filter((t) => t.done === null)
    .reduce((sum, t) => sum + minutesFor(byId.get(t.choreId) as Chore), 0);
}

// ---------------------------------------------------------------- what a person changes

/** Drops what Cody picked and nobody has done, so the next look picks the evening again. */
function pickAgain(db: Db, timezone: string, userId: number, at: Date): void {
  const today = localDate(at, timezone);
  const all = new Map(chores(db, timezone, userId, at).map((c) => [c.id, c]));
  const drop = db.prepare(
    "DELETE FROM evening_chores WHERE user_id = ? AND date = ? AND chore_id = ?",
  );
  for (const { choreId, how } of keptFor(db, userId, today)) {
    const chore = all.get(choreId);
    if (how === "picked" && !(chore && doneOn(chore, today, timezone))) {
      drop.run(userId, today, choreId);
    }
  }
  db.prepare("UPDATE evenings SET picked = 0 WHERE user_id = ? AND date = ?").run(userId, today);
}

/** Sets their time for tonight only, and picks the list again. */
export function setTonightMinutes(
  db: Db,
  actor: Actor,
  timezone: string,
  userId: number,
  minutes: number,
  at = new Date(),
): void {
  checkMinutes(minutes);
  const user = getUser(db, userId);
  if (!user) throw new NotFoundError(`No person ${userId}`);
  transaction(db, () => {
    db.prepare(
      `INSERT INTO evenings (user_id, date, minutes, changed) VALUES (?, ?, ?, 1)
       ON CONFLICT (user_id, date) DO UPDATE SET minutes = excluded.minutes, changed = 1`,
    ).run(userId, localDate(at, timezone), minutes);
    pickAgain(db, timezone, userId, at);
    recordChange(db, actor, {
      entity: "evening",
      entityId: null,
      action: "update",
      summary: `${user.name} changed their time for tonight`,
    });
  });
}

/** Sets their usual time for each weekday. Tonight follows, unless they set it by hand. */
export function setUsualEvenings(
  db: Db,
  actor: Actor,
  timezone: string,
  userId: number,
  usual: readonly number[],
  at = new Date(),
): void {
  if (usual.length !== 7) throw new TypeError("A week has seven evenings");
  usual.forEach(checkMinutes);
  const user = getUser(db, userId);
  if (!user) throw new NotFoundError(`No person ${userId}`);
  const today = localDate(at, timezone);
  const weekday = dayOfWeek(today);
  transaction(db, () => {
    const before = usualEvenings(db, userId);
    if (before.every((m, day) => m === usual[day])) return;
    const set = db.prepare(
      `INSERT INTO usual_evenings (user_id, weekday, minutes) VALUES (?, ?, ?)
       ON CONFLICT (user_id, weekday) DO UPDATE SET minutes = excluded.minutes`,
    );
    for (const [day, minutes] of usual.entries()) set.run(userId, day, minutes);
    if (before[weekday] !== usual[weekday]) {
      const { changes } = db
        .prepare("UPDATE evenings SET minutes = ? WHERE user_id = ? AND date = ? AND changed = 0")
        .run(usual[weekday] as number, userId, today);
      if (changes) pickAgain(db, timezone, userId, at);
    }
    recordChange(db, actor, {
      entity: "evening",
      entityId: null,
      action: "update",
      summary: `${user.name} changed their usual evenings`,
    });
  });
}

/** Puts one of their own chores on tonight's list, whenever it is due. */
export function addToTonight(
  db: Db,
  actor: Actor,
  timezone: string,
  userId: number,
  choreId: number,
  at = new Date(),
): void {
  const chore = getChore(db, choreId, timezone, userId, at);
  if (chore.effectiveAssigneeId !== userId) {
    throw new TonightError(`"${chore.title}" isn't yours, so it can't go on your list.`);
  }
  if (chore.waiting) throw new TonightError(`"${chore.title}" is waiting for something else.`);
  if (isFinished(chore)) throw new TonightError(`"${chore.title}" is done.`);
  const today = localDate(at, timezone);
  // Picks the list first, so what is added comes on top of it.
  eveningFor(db, userId, chores(db, timezone, userId, at), today);
  if (keptFor(db, userId, today).some((k) => k.choreId === choreId)) return;
  transaction(db, () => {
    append(db, userId, today, [choreId], "added");
    recordChange(db, actor, {
      entity: "evening",
      entityId: null,
      action: "add",
      summary: `${getUser(db, userId)?.name ?? "Someone"} put "${chore.title}" on tonight's list`,
    });
  });
}

/** Takes back `addToTonight`. A chore Cody picked stays. */
export function takeOffTonight(
  db: Db,
  actor: Actor,
  timezone: string,
  userId: number,
  choreId: number,
  at = new Date(),
): void {
  const chore = getChore(db, choreId, timezone, userId, at);
  transaction(db, () => {
    const { changes } = db
      .prepare(
        "DELETE FROM evening_chores WHERE user_id = ? AND date = ? AND chore_id = ? AND how = 'added'",
      )
      .run(userId, localDate(at, timezone), choreId);
    if (!changes) return;
    recordChange(db, actor, {
      entity: "evening",
      entityId: null,
      action: "remove",
      summary: `${getUser(db, userId)?.name ?? "Someone"} took "${chore.title}" off tonight's list`,
    });
  });
}
