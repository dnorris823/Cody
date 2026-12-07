// Spend points on family perks (issue 102).
//
// The family keeps a list of perks with prices. Anyone can add, edit or retire
// one. Buying a perk adds a negative row to `points` with no completion, so it
// never touches the bounty's "already paid this window" check, which reads
// only rows tied to a completion. The store works on trust: Cody records the
// purchase and tells the family, and people handle the perk.
//
// Writes follow the same rule as repo.ts: guard, change, record, in one
// transaction.

import { guardWrite } from "../shared/neverStore.ts";
import type { Perk, Purchase } from "../shared/types.ts";
import { type Db, transaction } from "./db.ts";
import { type Notifier, notifyUser } from "./push.ts";
import {
  type Actor,
  getUser,
  listUsers,
  NotFoundError,
  recordChange,
  resolveSettings,
} from "./repo.ts";

/** A purchase that can't happen, such as one the buyer can't afford. */
export class PerkError extends Error {
  override name = "PerkError";
}

type Row = Record<string, unknown>;

function toPerk(row: Row): Perk {
  return { id: row.id as number, title: row.title as string, price: row.price as number };
}

/** Perks still for sale, cheapest first. */
export function listPerks(db: Db): Perk[] {
  return (
    db.prepare("SELECT * FROM perks WHERE archived = 0 ORDER BY price, title").all() as Row[]
  ).map(toPerk);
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
export function buyPerk(db: Db, actor: Actor, perkId: number): Purchase {
  const userId = actor.userId;
  if (userId === null) throw new PerkError("Only a person can buy a perk.");
  return transaction(db, () => {
    const perk = getPerk(db, perkId);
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

/** Give a purchase's points back by removing its row. Used by undo. */
export function refundPurchase(db: Db, actor: Actor, purchaseId: number): void {
  transaction(db, () => {
    const row = db
      .prepare(
        `SELECT p.user_id, p.amount, k.title FROM points p LEFT JOIN perks k ON k.id = p.perk_id
         WHERE p.id = ? AND p.reason = 'perk'`,
      )
      .get(purchaseId) as Row | undefined;
    if (!row) throw new NotFoundError(`No purchase ${purchaseId}`);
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

function wantsPerkNotices(db: Db, userId: number): boolean {
  const setting = resolveSettings(db, userId).find((s) => s.key === "notifyOnPerkBought");
  return setting?.effective === true;
}

/** Tell everyone but the buyer, so whoever honors the perk knows about it. */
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
