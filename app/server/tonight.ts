// Each person's list for one evening (docs/redesign/PLAN.md). Cody picks it from their
// time and shared/tonight.ts, once a day, and keeps it. So ticking one off never brings
// another, and two people who look at the same evening see the same chores.
//
// The list is worked out the first time anyone asks for that day. Picking it writes no
// history, because nobody did anything. What a person changes does write one. Minutes are
// never in it: everyone can read the History page, and your time is only yours.

import { minutesFor } from "../shared/load.ts";
import { isLeftover } from "../shared/plans.ts";
import { isFinished, isTask, isUnowned } from "../shared/tasks.ts";
import {
  byTonight,
  EVENING_MAX,
  EVENING_MIN,
  fitEvening,
  isForTonight,
  type TonightWhy,
  USUAL_EVENINGS,
  whyTonight,
} from "../shared/tonight.ts";
import type { Chore, Handoff, SlipAsk, Tonight, TonightChore } from "../shared/types.ts";
import { backAfter, dayOfWeek, isOpen, localDate } from "./dates.ts";
import { type Db, transaction } from "./db.ts";
import { acceptHandoff, agreeHandoff } from "./handoffs.ts";
import {
  type Actor,
  getChore,
  getUser,
  inBatch,
  listChores,
  listUsers,
  NotFoundError,
  recordChange,
  takeTask,
  updateChore,
} from "./repo.ts";
import { slipAsks } from "./slips.ts";

/** A change to tonight's list that doesn't fit, such as adding someone else's chore. */
export class TonightError extends Error {
  override name = "TonightError";
}

type Row = Record<string, unknown>;
interface Kept {
  choreId: number;
  how: "picked" | "added" | "put_off";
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

/** What is on their list. A chore they put off isn't, though its row stays as a slip. */
function keptFor(db: Db, userId: number, today: string): Kept[] {
  const rows = db
    .prepare(
      `SELECT chore_id, how FROM evening_chores
       WHERE user_id = ? AND date = ? AND how <> 'put_off' ORDER BY place`,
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

/** Every chore on one day, and the ones that slipped too often to be picked. */
interface House {
  today: string;
  all: readonly Chore[];
  slipped: ReadonlySet<number>;
  asks: readonly SlipAsk[];
}

function houseOn(db: Db, timezone: string, viewerId: number, at: Date): House {
  const all = chores(db, timezone, viewerId, at);
  const asks = slipAsks(db, timezone, all, at);
  const slipped = new Set(asks.filter((a) => a.why === "slipped").map((a) => a.choreId));
  return { today: localDate(at, timezone), all, asks, slipped };
}

/**
 * This person's evening, picked now if nobody has asked for it yet. With nothing due
 * there is nothing to keep, so a chore that turns up later still gets its chance.
 */
function eveningFor(db: Db, userId: number, house: House): Evening {
  const { today, all } = house;
  const usual = usualEvenings(db, userId)[dayOfWeek(today)] as number;
  const row = db
    .prepare("SELECT minutes, picked FROM evenings WHERE user_id = ? AND date = ?")
    .get(userId, today) as { minutes: number; picked: number } | undefined;
  const minutes = row?.minutes ?? usual;
  const kept = keptFor(db, userId, today);
  if (row?.picked) return { minutes, kept };
  const picked = fitEvening(mineTonight(house, userId, kept), minutes, today, used(all, kept));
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

/** Theirs and due by tonight, and not on the list already or waiting for Sunday. */
function mineTonight(
  { all, today, slipped }: House,
  userId: number | null,
  kept: readonly Kept[],
): Chore[] {
  const on = new Set(kept.map((k) => k.choreId));
  return all.filter(
    (c) =>
      c.effectiveAssigneeId === userId &&
      isForTonight(c, today) &&
      !on.has(c.id) &&
      !slipped.has(c.id),
  );
}

/** The minutes that chores on the list take. */
function used(all: readonly Chore[], kept: readonly Kept[]): number {
  const on = new Set(kept.map((k) => k.choreId));
  return all.filter((c) => on.has(c.id)).reduce((sum, c) => sum + minutesFor(c), 0);
}

const ADDED: TonightWhy = { kind: "added" };

/** "For Alex", when this person took it over for this round. */
function tookFor({ handoff }: Chore, userId: number): TonightWhy | null {
  return handoff?.state === "accepted" && handoff.toId === userId
    ? { kind: "took", fromId: handoff.fromId }
    : null;
}

/**
 * One person's list and what can wait. A chore on the list leaves it when it is removed,
 * goes to someone else, or starts to wait for another. It stays when it is done.
 */
function listFor(
  db: Db,
  timezone: string,
  userId: number,
  house: House,
): { minutes: number; list: TonightChore[]; rest: TonightChore[] } {
  const { all, today } = house;
  const { minutes, kept } = eveningFor(db, userId, house);
  const byId = new Map(all.map((c) => [c.id, c]));
  const list: TonightChore[] = [];
  for (const { choreId, how } of kept) {
    const chore = byId.get(choreId);
    if (!chore) continue;
    const done = doneOn(chore, today, timezone);
    // What Cody picked goes when its day moves. What they added stays, due or not.
    const open = how === "added" ? !isFinished(chore) : chore.due;
    // One that is nobody's is on the list of whoever put it there.
    const who = chore.effectiveAssigneeId;
    const theirs = who === userId || (how === "added" && who === null);
    const still = theirs && !chore.waiting && open;
    if (!done && !still) continue;
    const why = tookFor(chore, userId) ?? (how === "added" ? ADDED : whyTonight(chore, today));
    list.push({ choreId, why, done });
  }
  // One they took over for this round is theirs tonight. They just said so.
  const on = new Set(list.map((t) => t.choreId));
  const rest: TonightChore[] = [];
  for (const chore of mineTonight(house, userId, kept).sort(byTonight(today))) {
    const why = tookFor(chore, userId);
    if (why) {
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
  const house = houseOn(db, timezone, meId, at);
  const { today: date, all } = house;
  const { minutes, list, rest } = listFor(db, timezone, meId, house);
  const others = listUsers(db)
    .filter((u) => u.id !== meId)
    .map((u) => ({
      userId: u.id,
      list: listFor(db, timezone, u.id, house).list.map(({ choreId, done }) => ({
        choreId,
        done: done !== null,
      })),
    }));
  const taken = [...list, ...others.flatMap((o) => o.list)].map(({ choreId }) => ({ choreId }));
  const anyone = mineTonight(house, null, [])
    .filter((c) => !taken.some((t) => t.choreId === c.id))
    .sort(byTonight(date))
    .map((c): TonightChore => ({ choreId: c.id, why: whyTonight(c, date), done: null }));
  const asking = house.asks.filter((a) => a.whoId === meId || a.whoId === null);
  const named = new Set([...taken, ...rest, ...anyone, ...asking].map((t) => t.choreId));
  return {
    date,
    minutes,
    usual: usualEvenings(db, meId),
    list,
    rest,
    anyone,
    asking,
    others,
    chores: all.filter((c) => named.has(c.id)),
  };
}

/** The minutes left on a person's list tonight. */
export function minutesLeft(db: Db, timezone: string, userId: number, at: Date): number {
  const house = houseOn(db, timezone, userId, at);
  const byId = new Map(house.all.map((c) => [c.id, c]));
  return listFor(db, timezone, userId, house)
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

/**
 * Puts a chore on their list tonight, whenever it is due: their own, or one nobody has. A
 * task nobody owns becomes theirs too.
 */
export function addToTonight(
  db: Db,
  actor: Actor,
  timezone: string,
  userId: number,
  choreId: number,
  at = new Date(),
): void {
  const chore = getChore(db, choreId, timezone, userId, at);
  if (chore.effectiveAssigneeId !== userId && chore.effectiveAssigneeId !== null) {
    throw new TonightError(`"${chore.title}" isn't yours, so it can't go on your list.`);
  }
  if (chore.waiting) throw new TonightError(`"${chore.title}" is waiting for something else.`);
  if (isFinished(chore)) throw new TonightError(`"${chore.title}" is done.`);
  // Picks the list first, so what is added comes on top of it.
  const house = houseOn(db, timezone, userId, at);
  eveningFor(db, userId, house);
  if (keptFor(db, userId, house.today).some((k) => k.choreId === choreId)) return;
  inBatch(db, () => {
    if (isUnowned(chore)) takeTask(db, actor, timezone, choreId);
    placeRound(
      db,
      actor,
      choreId,
      { evening: { userId, date: house.today, how: "added", place: END } },
      `${nameOf(db, userId)} put "${chore.title}" on tonight's list`,
    );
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
  const today = localDate(at, timezone);
  if (!keptFor(db, userId, today).some((k) => k.choreId === choreId && k.how === "added")) return;
  placeRound(
    db,
    actor,
    choreId,
    { evening: { userId, date: today, how: null, place: END } },
    `${nameOf(db, userId)} took "${chore.title}" off tonight's list`,
  );
}

/**
 * Does somebody else's chore for them, this time. It goes on `userId`'s list tonight if it
 * is due. A repeating chore goes back to its usual person afterwards. If they had asked,
 * this is the answer.
 */
export function doInstead(
  db: Db,
  actor: Actor,
  timezone: string,
  userId: number,
  choreId: number,
  at = new Date(),
): Handoff | null {
  const chore = getChore(db, choreId, timezone, userId, at);
  const { handoff } = chore;
  if (chore.effectiveAssigneeId === userId) {
    throw new TonightError(`"${chore.title}" is yours already.`);
  }
  if (chore.together?.people.includes(userId)) {
    throw new TonightError(`You have "${chore.title}" too. Each of you does your own.`);
  }
  if (chore.effectiveAssigneeId === null) {
    throw new TonightError(`"${chore.title}" is nobody's, so just take it.`);
  }
  if (handoff?.state === "asked" && handoff.toId === userId) {
    return acceptHandoff(db, actor, handoff.id);
  }
  return inBatch(db, () => {
    if (!isTask(chore)) return agreeHandoff(db, actor, timezone, choreId, userId);
    updateChore(db, actor, timezone, choreId, { assigneeId: userId });
    if (isForTonight(chore, localDate(at, timezone))) {
      addToTonight(db, actor, timezone, userId, choreId, at);
    }
    return null;
  });
}

const nameOf = (db: Db, userId: number) => getUser(db, userId)?.name ?? "Someone";

/** After everything else on a list. One that had a place already keeps it. */
const END = 1000;

/** Where one round of a chore is: the day it was moved to, and its place on a list. */
export interface RoundPlace {
  movedTo: string | null;
  movedAt: string | null;
  /** Its row on one person's list. `how` is null when it had none. */
  evening: { userId: number; date: string; how: Kept["how"] | null; place: number } | null;
}

/** Where a round is now, looking at the same list as `like` does. */
function placeOf(db: Db, choreId: number, like: RoundPlace["evening"]): RoundPlace {
  const { moved_to, moved_at } = db
    .prepare("SELECT moved_to, moved_at FROM chores WHERE id = ?")
    .get(choreId) as { moved_to: string | null; moved_at: string | null };
  const row =
    like &&
    (db
      .prepare(
        "SELECT how, place FROM evening_chores WHERE user_id = ? AND date = ? AND chore_id = ?",
      )
      .get(like.userId, like.date, choreId) as { how: Kept["how"]; place: number } | undefined);
  const evening = like && { ...like, how: row?.how ?? null, place: row?.place ?? like.place };
  return { movedTo: moved_to, movedAt: moved_at, evening };
}

/**
 * Puts a round somewhere, as one line in the history that undo can take back. What `change`
 * leaves out stays as it is.
 */
function placeRound(
  db: Db,
  actor: Actor,
  choreId: number,
  change: Partial<RoundPlace>,
  summary: string,
): void {
  transaction(db, () => {
    const before = placeOf(db, choreId, change.evening ?? null);
    const to = { ...before, ...change };
    db.prepare("UPDATE chores SET moved_to = ?, moved_at = ? WHERE id = ?").run(
      to.movedTo,
      to.movedAt,
      choreId,
    );
    if (to.evening) {
      const { userId, date, how, place } = to.evening;
      if (how === null) {
        db.prepare(
          "DELETE FROM evening_chores WHERE user_id = ? AND date = ? AND chore_id = ?",
        ).run(userId, date, choreId);
      } else {
        db.prepare(
          `INSERT INTO evening_chores (user_id, date, chore_id, how, place) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (user_id, date, chore_id) DO UPDATE SET how = excluded.how`,
        ).run(userId, date, choreId, how, place);
      }
    }
    recordChange(
      db,
      actor,
      { entity: "chore", entityId: choreId, action: "move", summary },
      before,
      to,
    );
  });
}

/** Puts a round back where it was before someone moved it. Only undo calls this. */
export function putRoundBack(
  db: Db,
  actor: Actor,
  timezone: string,
  choreId: number,
  to: RoundPlace,
): void {
  const { title } = getChore(db, choreId, timezone, actor.userId);
  placeRound(db, actor, choreId, to, `Put "${title}" back where it was`);
}

const longDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

/**
 * "Not tonight" for a chore on their list. A chore that is due comes back tomorrow, or on
 * its next set weekday, and the evening counts as a slip. One they put on the list before
 * its day goes back to its day, and one that is nobody's goes back to everybody. It answers
 * with the day the chore comes back.
 */
export function notTonight(
  db: Db,
  actor: Actor,
  timezone: string,
  userId: number,
  choreId: number,
  at = new Date(),
): string | null {
  const house = houseOn(db, timezone, userId, at);
  const { today } = house;
  const chore = getChore(db, choreId, timezone, userId, at);
  const on = listFor(db, timezone, userId, house).list.find((t) => t.choreId === choreId);
  if (!on) throw new TonightError(`"${chore.title}" isn't on your list tonight.`);
  if (on.done) throw new TonightError(`"${chore.title}" is done.`);
  if (!isForTonight(chore, today) || chore.effectiveAssigneeId === null) {
    takeOffTonight(db, actor, timezone, userId, choreId, at);
    return chore.points.dueOn;
  }
  const backOn = backAfter(chore, today);
  placeRound(
    db,
    actor,
    choreId,
    {
      movedTo: backOn,
      movedAt: at.toISOString(),
      evening: { userId, date: today, how: "put_off", place: END },
    },
    `${nameOf(db, userId)} moved "${chore.title}" to ${longDay(backOn)}`,
  );
  return backOn;
}

/**
 * Moves this round of a chore to a day, or a task to another day it is due by. Today puts
 * it on the list of whoever has it. Taking it off tonight's list this way is "Not tonight"
 * with a day, so the evening counts as a slip.
 */
export function moveRound(
  db: Db,
  actor: Actor,
  timezone: string,
  userId: number,
  choreId: number,
  day: string,
  at = new Date(),
): void {
  const chore = getChore(db, choreId, timezone, userId, at);
  const house = houseOn(db, timezone, userId, at);
  const { today } = house;
  if (isFinished(chore)) throw new TonightError(`"${chore.title}" is done.`);
  if (day < today) throw new TonightError("Pick a day from today on.");
  if (!isOpen(chore, day) && !isTask(chore)) {
    throw new TonightError(`"${chore.title}" doesn't run on that day.`);
  }
  const who = chore.effectiveAssigneeId;
  const list = who === null ? null : listFor(db, timezone, who, house).list;
  const onList = list?.some((t) => t.choreId === choreId && t.done === null) ?? false;
  const evening = (how: Kept["how"]): Partial<RoundPlace> =>
    who === null ? {} : { evening: { userId: who, date: today, how, place: END } };
  const place = day === today ? (onList ? {} : evening("added")) : onList ? evening("put_off") : {};
  const summary = `${nameOf(db, userId)} moved "${chore.title}" to ${day === today ? "tonight" : longDay(day)}`;
  inBatch(db, () => {
    if (isTask(chore) && chore.dueOn !== null) {
      // A task has a real due day, and the ones that wait for it can follow it.
      const shows = chore.startsOn !== null && chore.startsOn > day ? { startsOn: day } : {};
      updateChore(db, actor, timezone, choreId, { dueOn: day, ...shows });
      if ("evening" in place) placeRound(db, actor, choreId, place, summary);
      return;
    }
    const own = chore.movedFrom ?? chore.points.dueOn;
    const back = day === own || (day === today && own !== null && own <= today);
    placeRound(
      db,
      actor,
      choreId,
      {
        movedTo: back ? null : day,
        movedAt: back ? null : at.toISOString(),
        ...place,
      },
      summary,
    );
  });
}
