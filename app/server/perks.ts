// Spend points on family perks (issue 102).
//
// The family keeps a list of perks with prices. Anyone can add, edit or retire
// one. Buying a perk adds a negative row to `points` with no completion, so it
// never touches the bounty's "already paid this window" check, which reads
// only rows tied to a completion. The store works on trust: Cody records the
// purchase and tells the family, and people handle the perk.
//
// A perk goes from bought to owned to used (issue 174). The buyer owns it
// until they mark it used, which tells the family it's time to honor it.
// Nobody approves a use. The purchase row's used_at holds the state.
//
// Writes follow the same rule as repo.ts: guard, change, record, in one
// transaction.
//
// Offers (issue 138). A standing perk is on sale until someone retires it. An
// offer is on sale only in its window: today, this Monday-to-Sunday week or
// this calendar month, in the family's timezone. The store reads the window
// on every request, so an offer drops out when it ends with no job and no
// deleted rows. Every perk not retired stays in the library for reuse.

import { guardWrite, NeverStoreError } from "../shared/neverStore.ts";
import { sameTask } from "../shared/sameTitle.ts";
import type { LibraryPerk, OwnedPerk, Perk, PerkSpan, PerkUse, Purchase } from "../shared/types.ts";
import { addDays, daysBetween, localDate, localMidnight, weekStart } from "./dates.ts";
import { type Db, transaction } from "./db.ts";
import { type Notifier, notifyUser } from "./push.ts";
import {
  type Actor,
  getUser,
  listUsers,
  NotFoundError,
  recordChange,
  resolveSettings,
  showsPoints,
} from "./repo.ts";

/** A purchase that can't happen, such as one the buyer can't afford. */
export class PerkError extends Error {
  override name = "PerkError";
}

type Row = Record<string, unknown>;

/** The first and last day an offer made on `today` is on sale. Both inclusive. */
export function offerWindow(span: PerkSpan, today: string): { startsOn: string; endsOn: string } {
  switch (span) {
    case "day":
      return { startsOn: today, endsOn: today };
    case "week":
      return { startsOn: today, endsOn: addDays(weekStart(today), 6) };
    case "month": {
      // Day 32 from the 1st always lands in the next month.
      const next = addDays(`${today.slice(0, 7)}-01`, 32).slice(0, 7);
      return { startsOn: today, endsOn: addDays(`${next}-01`, -1) };
    }
  }
}

const noonUtc = (ymd: string) => new Date(`${ymd}T12:00:00Z`);

/** "Today only", "Until Sunday" within a week, or "Until Dec 31". */
export function endsLabel(endsOn: string, today: string): string {
  if (endsOn <= today) return "Today only";
  if (daysBetween(today, endsOn) <= 6) {
    const day = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" });
    return `Until ${day.format(noonUtc(endsOn))}`;
  }
  const date = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return `Until ${date.format(noonUtc(endsOn))}`;
}

/** "today", "this week" or "this month", for history and notifications. */
export function spanText(span: PerkSpan): string {
  return span === "day" ? "today" : `this ${span}`;
}

function toPerk(row: Row, today?: string): Perk {
  const standing = row.standing !== 0;
  const endsOn = standing ? null : ((row.ends_on as string | null | undefined) ?? null);
  return {
    id: row.id as number,
    title: row.title as string,
    price: row.price as number,
    standing,
    endsOn,
    ends: endsOn && today ? endsLabel(endsOn, today) : null,
  };
}

/**
 * The store: standing perks, plus perks with an offer whose window includes
 * today in the family's timezone. Cheapest first.
 */
export function listPerks(db: Db, timezone: string, now = new Date()): Perk[] {
  const today = localDate(now, timezone);
  const rows = db
    .prepare(
      `SELECT k.*, MAX(o.ends_on) AS ends_on FROM perks k
       LEFT JOIN perk_offers o ON o.perk_id = k.id AND o.starts_on <= ? AND o.ends_on >= ?
       WHERE k.archived = 0
       GROUP BY k.id
       HAVING k.standing = 1 OR MAX(o.ends_on) IS NOT NULL
       ORDER BY k.price, k.title`,
    )
    .all(today, today) as Row[];
  return rows.map((row) => toPerk(row, today));
}

/** Whether a perk can be bought today: standing, or offered in a window that includes today. */
function onSale(db: Db, perk: Perk, today: string): boolean {
  if (perk.standing) return true;
  return (
    db
      .prepare("SELECT 1 FROM perk_offers WHERE perk_id = ? AND starts_on <= ? AND ends_on >= ?")
      .get(perk.id, today, today) !== undefined
  );
}

/**
 * Every perk not retired, most bought first. Retired perks stay out, because
 * retiring means the family said no. Expired offers stay in.
 */
export function perkLibrary(db: Db, timezone: string, now = new Date()): LibraryPerk[] {
  const today = localDate(now, timezone);
  const rows = db
    .prepare(
      `SELECT k.*,
         (SELECT COUNT(*) FROM points p WHERE p.perk_id = k.id AND p.reason = 'perk') AS bought,
         (SELECT MAX(o.ends_on) FROM perk_offers o WHERE o.perk_id = k.id) AS last_offered,
         EXISTS (SELECT 1 FROM perk_offers o
                 WHERE o.perk_id = k.id AND o.starts_on <= ? AND o.ends_on >= ?) AS on_now
       FROM perks k WHERE k.archived = 0
       ORDER BY bought DESC, k.title`,
    )
    .all(today, today) as Row[];
  return rows.map((row) => ({
    id: row.id as number,
    title: row.title as string,
    price: row.price as number,
    standing: row.standing !== 0,
    timesBought: row.bought as number,
    lastOfferedOn: (row.last_offered as string | null) ?? null,
    onSale: row.standing !== 0 || row.on_now === 1,
  }));
}

/** Pace is measured over this many days. */
export const PACE_DAYS = 28;

export interface PointsPace {
  days: number;
  people: Array<{ id: number; name: string; perDay: number; balance: number }>;
  /** The mean of everyone's per-day pace. */
  averagePerDay: number;
  /**
   * What a perk should cost in each window, for an average earner. A day perk
   * is about a day of points, a week perk 3 to 5 days, a month perk 1 to 2
   * weeks. Never below 1.
   */
  priceGuide: Record<PerkSpan, { low: number; high: number }>;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Each person's points earned per day over the last 4 weeks, and their
 * balance. Prices come from this measured pace, never from the points rules,
 * so they follow any change to how points are earned.
 */
export function pointsPace(db: Db, timezone: string, now = new Date()): PointsPace {
  const since = localMidnight(addDays(localDate(now, timezone), -PACE_DAYS), timezone);
  const earned = new Map(
    (
      db
        .prepare(
          `SELECT user_id, SUM(amount) AS earned FROM points
           WHERE amount > 0 AND created_at >= ? GROUP BY user_id`,
        )
        .all(since.toISOString()) as Row[]
    ).map((r) => [r.user_id as number, r.earned as number]),
  );
  const people = listUsers(db).map((u) => ({
    id: u.id,
    name: u.name,
    perDay: round1((earned.get(u.id) ?? 0) / PACE_DAYS),
    balance: balanceOf(db, u.id),
  }));
  const average =
    people.length === 0 ? 0 : people.reduce((sum, p) => sum + p.perDay, 0) / people.length;
  const price = (days: number) => Math.max(1, Math.round(average * days));
  return {
    days: PACE_DAYS,
    people,
    averagePerDay: round1(average),
    priceGuide: {
      day: { low: price(1), high: price(1) },
      week: { low: price(3), high: price(5) },
      month: { low: price(7), high: price(14) },
    },
  };
}

function getPerk(db: Db, id: number): Perk {
  const row = db.prepare("SELECT * FROM perks WHERE id = ? AND archived = 0").get(id) as
    | Row
    | undefined;
  if (!row) throw new NotFoundError(`No perk ${id}`);
  return toPerk(row);
}

function checkPrice(price: number | undefined): void {
  if (price !== undefined && !(Number.isInteger(price) && price > 0)) {
    throw new TypeError("A perk's price is a whole number of points, 1 or more.");
  }
}

const points = (n: number) => (n === 1 ? "1 point" : `${n} points`);

export interface PerkInput {
  title: string;
  price: number;
}

/** A standing perk, on sale until someone retires it. */
export function createPerk(db: Db, actor: Actor, input: PerkInput): Perk {
  guardWrite(input.title);
  checkPrice(input.price);
  return transaction(db, () => {
    const result = db
      .prepare("INSERT INTO perks (title, price, created_at) VALUES (?, ?, ?)")
      .run(input.title, input.price, new Date().toISOString());
    const perk = getPerk(db, Number(result.lastInsertRowid));
    recordChange(
      db,
      actor,
      {
        entity: "perk",
        entityId: perk.id,
        action: "create",
        summary: `Added the perk "${perk.title}" for ${points(perk.price)}`,
      },
      null,
      perk,
    );
    return perk;
  });
}

/** Change a perk's title or price. Past purchases keep the price they paid. */
export function updatePerk(db: Db, actor: Actor, id: number, input: Partial<PerkInput>): Perk {
  guardWrite(input.title);
  checkPrice(input.price);
  return transaction(db, () => {
    const before = getPerk(db, id);
    db.prepare("UPDATE perks SET title = ?, price = ? WHERE id = ?").run(
      input.title ?? before.title,
      input.price ?? before.price,
      id,
    );
    const after = getPerk(db, id);
    const renamed = before.title !== after.title;
    const repriced = before.price !== after.price;
    let summary = `Changed the perk "${after.title}"`;
    if (renamed && !repriced) summary = `Renamed the perk "${before.title}" to "${after.title}"`;
    if (repriced && !renamed) summary = `"${after.title}" costs ${points(after.price)} now`;
    recordChange(
      db,
      actor,
      { entity: "perk", entityId: id, action: "update", summary },
      before,
      after,
    );
    return after;
  });
}

/** Take a perk off the list. Its past purchases stay, and still name it. */
export function archivePerk(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const before = getPerk(db, id);
    db.prepare("UPDATE perks SET archived = 1 WHERE id = ?").run(id);
    recordChange(
      db,
      actor,
      {
        entity: "perk",
        entityId: id,
        action: "archive",
        summary: `Retired the perk "${before.title}"`,
      },
      before,
    );
  });
}

/** Bring back a retired perk. Used by undo. */
export function restorePerk(db: Db, actor: Actor, id: number): Perk {
  return transaction(db, () => {
    db.prepare("UPDATE perks SET archived = 0 WHERE id = ?").run(id);
    const perk = getPerk(db, id);
    recordChange(db, actor, {
      entity: "perk",
      entityId: id,
      action: "restore",
      summary: `Brought back the perk "${perk.title}"`,
    });
    return perk;
  });
}

/** A person's balance: the sum of their rows. */
export function balanceOf(db: Db, userId: number): number {
  const row = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS points FROM points WHERE user_id = ?")
    .get(userId) as { points: number };
  return row.points;
}

/**
 * Spend points on a perk. The balance check and the negative row share one
 * transaction, so two quick taps can't both pass the check and overspend.
 *
 * The history entry's entity is the purchase, keyed by its points row, so each
 * purchase undoes on its own, and editing the perk never blocks a refund.
 */
export function buyPerk(
  db: Db,
  actor: Actor,
  perkId: number,
  timezone: string,
  now = new Date(),
): Purchase {
  const userId = actor.userId;
  if (userId === null) throw new PerkError("Only a person can buy a perk.");
  return transaction(db, () => {
    const perk = getPerk(db, perkId);
    if (!onSale(db, perk, localDate(now, timezone))) {
      throw new PerkError(`"${perk.title}" isn't on sale any more.`);
    }
    const balance = balanceOf(db, userId);
    if (balance < perk.price) {
      throw new PerkError(
        `"${perk.title}" costs ${points(perk.price)}. You have ${points(balance)}.`,
      );
    }
    const at = new Date().toISOString();
    const result = db
      .prepare(
        "INSERT INTO points (user_id, amount, reason, completion_id, perk_id, created_at) VALUES (?, ?, 'perk', NULL, ?, ?)",
      )
      .run(userId, -perk.price, perk.id, at);
    const id = Number(result.lastInsertRowid);
    const name = getUser(db, userId)?.name ?? "Someone";
    recordChange(
      db,
      actor,
      {
        entity: "purchase",
        entityId: id,
        action: "buy",
        summary: `${name} bought "${perk.title}" for ${points(perk.price)}`,
      },
      null,
      { userId, perkId: perk.id, price: perk.price },
    );
    return {
      id,
      userId,
      perkId: perk.id,
      perkTitle: perk.title,
      price: perk.price,
      balance: balance - perk.price,
      createdAt: at,
    };
  });
}

/**
 * Give a purchase's points back by removing its row. Used by undo. A used
 * perk was honored already, so its points stay spent until the use is undone.
 */
export function refundPurchase(db: Db, actor: Actor, purchaseId: number): void {
  transaction(db, () => {
    const row = db
      .prepare(
        `SELECT p.user_id, p.amount, p.used_at, k.title FROM points p
         LEFT JOIN perks k ON k.id = p.perk_id
         WHERE p.id = ? AND p.reason = 'perk'`,
      )
      .get(purchaseId) as Row | undefined;
    if (!row) throw new NotFoundError(`No purchase ${purchaseId}`);
    if (row.used_at !== null) {
      throw new PerkError(`"${row.title as string}" was used. Undo using it first.`);
    }
    db.prepare("DELETE FROM points WHERE id = ?").run(purchaseId);
    const name = getUser(db, row.user_id as number)?.name ?? "someone";
    recordChange(db, actor, {
      entity: "purchase",
      entityId: purchaseId,
      action: "refund",
      summary: `Gave ${name} back ${points(-(row.amount as number))} for "${row.title as string}"`,
    });
  });
}

// ---------------------------------------------------------------- owning and using

/**
 * One person's perks bought and not used yet, oldest first. A retired perk
 * still shows, because it was paid for.
 */
export function ownedPerks(db: Db, userId: number): OwnedPerk[] {
  const rows = db
    .prepare(
      `SELECT p.id, p.perk_id, p.amount, p.created_at, k.title FROM points p
       JOIN perks k ON k.id = p.perk_id
       WHERE p.user_id = ? AND p.reason = 'perk' AND p.used_at IS NULL
       ORDER BY p.id`,
    )
    .all(userId) as Row[];
  return rows.map((row) => ({
    id: row.id as number,
    perkId: row.perk_id as number,
    title: row.title as string,
    price: -(row.amount as number),
    boughtAt: row.created_at as string,
  }));
}

interface PurchaseRow {
  userId: number;
  title: string;
  usedAt: string | null;
}

function getPurchase(db: Db, purchaseId: number): PurchaseRow {
  const row = db
    .prepare(
      `SELECT p.user_id, p.used_at, k.title FROM points p JOIN perks k ON k.id = p.perk_id
       WHERE p.id = ? AND p.reason = 'perk'`,
    )
    .get(purchaseId) as Row | undefined;
  if (!row) throw new NotFoundError(`No purchase ${purchaseId}`);
  return {
    userId: row.user_id as number,
    title: row.title as string,
    usedAt: (row.used_at as string | null) ?? null,
  };
}

/**
 * Mark an owned perk used. Only its owner can. The history entry's entity is
 * perk_use, not purchase, so undoing the use leaves the purchase's own entry
 * the newest one, and the purchase can still be refunded after that.
 */
export function usePerk(db: Db, actor: Actor, purchaseId: number, now = new Date()): PerkUse {
  return transaction(db, () => {
    const purchase = getPurchase(db, purchaseId);
    if (actor.userId !== purchase.userId) {
      throw new PerkError("Only the person who bought a perk can use it.");
    }
    if (purchase.usedAt !== null) throw new PerkError(`"${purchase.title}" was used already.`);
    const usedAt = now.toISOString();
    db.prepare("UPDATE points SET used_at = ? WHERE id = ?").run(usedAt, purchaseId);
    const name = getUser(db, purchase.userId)?.name ?? "Someone";
    recordChange(
      db,
      actor,
      {
        entity: "perk_use",
        entityId: purchaseId,
        action: "use",
        summary: `${name} used "${purchase.title}"`,
      },
      { usedAt: null },
      { usedAt },
    );
    return { purchaseId, userId: purchase.userId, title: purchase.title, usedAt };
  });
}

/** Make a used perk owned again. Used by undo. */
export function unusePerk(db: Db, actor: Actor, purchaseId: number): void {
  transaction(db, () => {
    const purchase = getPurchase(db, purchaseId);
    db.prepare("UPDATE points SET used_at = NULL WHERE id = ?").run(purchaseId);
    const name = getUser(db, purchase.userId)?.name ?? "someone";
    recordChange(db, actor, {
      entity: "perk_use",
      entityId: purchaseId,
      action: "unuse",
      summary: `"${purchase.title}" is ${name}'s to use again`,
    });
  });
}

// ---------------------------------------------------------------- offers

/** One perk to put on sale. `perkId` reuses a library perk. Null makes a new one, unless the title matches. */
export interface OfferItem {
  perkId: number | null;
  title: string;
  price: number;
}

export interface OfferResult {
  span: PerkSpan;
  endsOn: string;
  ends: string;
  /** The perks now on offer, in the order given. */
  perks: Perk[];
}

/** What an offer's history entry keeps, so undo knows what to take back. */
interface OfferDetail {
  offerId: number;
  perkId: number;
  title: string;
  price: number;
  span: PerkSpan;
  startsOn: string;
  endsOn: string;
  /** True when this offer made the perk. Undo removes it if nobody bought it. */
  createdPerk: boolean;
}

/** Rethrow the guard's refusal with which item it was, never the text itself. */
function numbered<T>(i: number, save: () => T): T {
  try {
    return save();
  } catch (error) {
    if (error instanceof NeverStoreError) {
      throw new NeverStoreError(`Nothing was put on sale. Perk ${i + 1}: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Put perks on sale for a window, all or nothing.
 *
 * Each item reuses the library perk it names by id, or a library perk whose
 * title matches, so the library never holds duplicates. Anything else becomes
 * a new perk that is an offer, not standing. A changed price on a reused perk,
 * or a changed title on one named by id, is an ordinary edit with its own
 * history entry.
 *
 * Each kept perk gets an offer row and a history entry. One title the guard
 * refuses saves none of them, and the error names the item by number.
 *
 * A standing perk is on sale anyway, so it gets no offer row.
 */
export function offerPerks(
  db: Db,
  actor: Actor,
  timezone: string,
  input: { span: PerkSpan; items: OfferItem[] },
  now = new Date(),
): OfferResult {
  const today = localDate(now, timezone);
  const { startsOn, endsOn } = offerWindow(input.span, today);
  const at = now.toISOString();
  return transaction(db, () => {
    const library = (db.prepare("SELECT * FROM perks WHERE archived = 0").all() as Row[]).map(
      (row) => toPerk(row),
    );
    const byId = new Map(library.map((p) => [p.id, p]));
    const byTitle = new Map(library.map((p) => [sameTask(p.title), p]));
    const offered = new Set<number>();

    input.items.forEach((item, i) => {
      numbered(i, () => {
        guardWrite(item.title);
        checkPrice(item.price);
        const named = item.perkId === null ? undefined : byId.get(item.perkId);
        let perk = named ?? byTitle.get(sameTask(item.title));
        // A title match keeps the library's own title. Only a perk named by id is renamed.
        const title = named ? item.title : (perk?.title ?? item.title);
        let createdPerk = false;
        if (!perk) {
          const result = db
            .prepare("INSERT INTO perks (title, price, standing, created_at) VALUES (?, ?, 0, ?)")
            .run(item.title, item.price, at);
          perk = toPerk(
            db
              .prepare("SELECT * FROM perks WHERE id = ?")
              .get(Number(result.lastInsertRowid)) as Row,
          );
          createdPerk = true;
        } else if (perk.title !== title || perk.price !== item.price) {
          perk = updatePerk(db, actor, perk.id, { title, price: item.price });
        }
        byId.set(perk.id, perk);
        byTitle.set(sameTask(perk.title), perk);
        if (perk.standing || offered.has(perk.id)) return;
        offered.add(perk.id);

        const result = db
          .prepare(
            "INSERT INTO perk_offers (perk_id, span, starts_on, ends_on, created_at) VALUES (?, ?, ?, ?, ?)",
          )
          .run(perk.id, input.span, startsOn, endsOn, at);
        const detail: OfferDetail = {
          offerId: Number(result.lastInsertRowid),
          perkId: perk.id,
          title: perk.title,
          price: perk.price,
          span: input.span,
          startsOn,
          endsOn,
          createdPerk,
        };
        const when = spanText(input.span);
        recordChange(
          db,
          actor,
          {
            entity: "offer",
            entityId: detail.offerId,
            action: "create",
            summary: createdPerk
              ? `Added the perk "${perk.title}" for ${points(perk.price)}, on sale ${when}`
              : `Put "${perk.title}" on sale ${when} for ${points(perk.price)}`,
          },
          null,
          detail,
        );
      });
    });

    const perks = [...offered].map((id) => byId.get(id) as Perk);
    return {
      span: input.span,
      endsOn,
      ends: endsLabel(endsOn, today),
      perks: perks.map((p) => ({ ...p, endsOn, ends: endsLabel(endsOn, today) })),
    };
  });
}

/**
 * Take an offer back off sale. Used by undo. If the offer made its perk, and
 * nobody bought it and no other offer uses it, the perk goes too.
 */
export function withdrawOffer(db: Db, actor: Actor, offerId: number, detail: OfferDetail): void {
  transaction(db, () => {
    const row = db.prepare("SELECT perk_id FROM perk_offers WHERE id = ?").get(offerId) as
      | Row
      | undefined;
    if (!row) throw new NotFoundError(`No offer ${offerId}`);
    const perkId = row.perk_id as number;
    db.prepare("DELETE FROM perk_offers WHERE id = ?").run(offerId);
    const title =
      (db.prepare("SELECT title FROM perks WHERE id = ?").get(perkId) as Row | undefined)?.title ??
      detail.title;
    let summary = `Took "${title as string}" off sale`;
    if (detail.createdPerk) {
      const used = db
        .prepare(
          `SELECT EXISTS (SELECT 1 FROM points WHERE perk_id = ?)
                  OR EXISTS (SELECT 1 FROM perk_offers WHERE perk_id = ?) AS used`,
        )
        .get(perkId, perkId) as { used: number };
      if (used.used === 0) {
        db.prepare("DELETE FROM perks WHERE id = ? AND standing = 0").run(perkId);
        summary = `Took "${title as string}" off sale and out of the library`;
      }
    }
    recordChange(db, actor, { entity: "offer", entityId: offerId, action: "withdraw", summary });
  });
}

/** Read an offer's history detail. Undo uses it. */
export function offerDetail(json: string): OfferDetail {
  return JSON.parse(json) as OfferDetail;
}

/** Whether a perk notice reaches this person. None does while they have points off. */
function wants(
  db: Db,
  userId: number,
  key: "notifyOnPerkBought" | "notifyOnPerkUsed" | "notifyOnNewPerks",
): boolean {
  if (!showsPoints(db, userId)) return false;
  const setting = resolveSettings(db, userId).find((s) => s.key === key);
  return setting?.effective === true;
}

const wantsPerkNotices = (db: Db, userId: number) => wants(db, userId, "notifyOnPerkBought");

/** The push when a set goes on sale: "New perks this week" and "Pick the movie, and 3 more." */
export function newPerksMessage(span: PerkSpan, titles: string[]): { title: string; body: string } {
  const [first = "", ...rest] = titles;
  const more = rest.length === 0 ? "" : `, and ${rest.length} more`;
  return { title: `New perks ${spanText(span)}`, body: `${first}${more}.` };
}

/**
 * Tell everyone but the person who put them on sale, in one push each.
 * Anyone can turn it off with the notifyOnNewPerks setting.
 */
export async function perksOffered(
  db: Db,
  notifier: Notifier,
  byUserId: number | null,
  offer: OfferResult,
): Promise<void> {
  if (offer.perks.length === 0) return;
  const message = newPerksMessage(
    offer.span,
    offer.perks.map((p) => p.title),
  );
  for (const user of listUsers(db)) {
    if (user.id === byUserId || !wants(db, user.id, "notifyOnNewPerks")) continue;
    await notifyUser(db, notifier, user.id, {
      ...message,
      url: "/perks",
      tag: `perks-${offer.span}-${offer.endsOn}`,
    });
  }
}

/**
 * Tell everyone but the owner. The use, not the purchase, is when the family
 * honors a perk.
 *
 * It reaches a person who has points and perks off too. A perk such as "Skip
 * dishes for a night" is worth nothing if the person who does the dishes never
 * hears of it. They have no switch for it on their Settings page, so the switch
 * only counts for someone who sees perks. Theirs says what a perk is, and opens
 * the History page, because they have no Perks page.
 */
export async function perkUsed(db: Db, notifier: Notifier, use: PerkUse): Promise<void> {
  const by = getUser(db, use.userId)?.name ?? "Someone";
  for (const user of listUsers(db)) {
    if (user.id === use.userId) continue;
    const seesPerks = showsPoints(db, user.id);
    if (seesPerks && !wants(db, user.id, "notifyOnPerkUsed")) continue;
    await notifyUser(db, notifier, user.id, {
      title: `${by} used: ${use.title}`,
      body: seesPerks
        ? "Time to honor it."
        : `${by} earned this by doing chores. Time to honor it.`,
      url: seesPerks ? "/perks" : "/history",
      tag: `perk-use-${use.purchaseId}`,
    });
  }
}

/** Tell everyone but the buyer, so they know the buyer owns the perk now. */
export async function perkBought(db: Db, notifier: Notifier, purchase: Purchase): Promise<void> {
  const by = getUser(db, purchase.userId)?.name ?? "Someone";
  for (const user of listUsers(db)) {
    if (user.id === purchase.userId || !wantsPerkNotices(db, user.id)) continue;
    await notifyUser(db, notifier, user.id, {
      title: `${by} bought: ${purchase.perkTitle}`,
      body: `For ${points(purchase.price)}.`,
      url: "/perks",
      tag: `purchase-${purchase.id}`,
    });
  }
}
