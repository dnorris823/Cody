// The grocery list (issue 50). What a change does is in shared/groceries.ts, and a phone runs
// the same code. This file runs it on what everyone else changed, and saves the difference.
//
// Writes follow the rule of repo.ts: guard, change, record, in one transaction. That goes for
// a change a phone sends hours late too.

import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  AMOUNT_MAX,
  applyOp,
  everyDays,
  type GroceryAnswer,
  type GroceryItem,
  type GroceryList,
  type GroceryOp,
  type GroceryStore,
  type GrocerySync,
  groceryWord,
  ITEM_MAX,
  inCart,
  isOpen,
  type NewOp,
  named,
  type PastItem,
  STORE_MAX,
} from "../shared/groceries.ts";
import { SECTIONS, type Section } from "../shared/grocerySections.ts";
import { guardWrite, NeverStoreError } from "../shared/neverStore.ts";
import { addDays, localDate, localMidnight } from "./dates.ts";
import { type Db, transaction } from "./db.ts";
import { type Actor, groupChange, NotFoundError, recordChange } from "./repo.ts";

type Row = Record<string, unknown>;

/** A change to the stores that can't be. */
export class GroceryError extends Error {
  override name = "GroceryError";
}

/** An item as a history entry keeps it. */
export type LoggedGrocery = GroceryItem;

const key = z.string().min(8).max(64);
const name = z.string().trim().min(1).max(ITEM_MAX);
const amount = z.string().trim().max(AMOUNT_MAX);
const storeId = z.number().int().positive().nullable();
const section = z.enum(SECTIONS);
const base = { key, at: z.string().max(40) };
/** Each change is checked on its own, so one bad one never holds up the rest. */
const opShape = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("add"), name, amount, storeId, section: section.nullable() }),
  z.object({ ...base, kind: z.literal("check"), item: key, checked: z.boolean() }),
  z.object({
    ...base,
    kind: z.literal("edit"),
    item: key,
    name: name.optional(),
    amount: amount.optional(),
    storeId: storeId.optional(),
    section: section.optional(),
  }),
  z.object({ ...base, kind: z.literal("remove"), item: key, rev: z.number().int() }),
  z.object({
    ...base,
    kind: z.literal("restore"),
    item: key,
    was: z.object({
      key,
      rev: z.number().int(),
      name,
      amount,
      section,
      storeId,
      state: z.enum(["open", "cart", "cleared", "removed"]),
      boughtAt: z.string().max(40).nullable(),
    }),
  }),
  z.object({ ...base, kind: z.enum(["clear", "unclear"]), items: z.array(key).max(500) }),
]);
export const groceryStore = z.object({ name: z.string().trim().min(1).max(STORE_MAX) });
export const groceryAdd = z.object({ name, amount, storeId });
export const grocerySync = z.object({
  ops: z.array(z.unknown()).max(500),
  version: z.number().int().optional(),
  past: z.boolean().optional(),
});

/** A trip to the store is one line in the history. So is an evening of adding things. */
const TRIP_MS = 3 * 3_600_000;
const SITTING_MS = 30 * 60_000;
/** A phone that was away for longer than this counts as sending its changes now. */
const OLDEST_MS = 60 * 86_400_000;
/** How long the server remembers which changes it has done. */
const OPS_DAYS = 120;

// ---------------------------------------------------------------- reading

const ITEMS = `SELECT i.id, i.key, i.rev, i.name, i.amount, i.section, i.state, i.bought_at,
    s.id AS store_id
  FROM grocery_items i LEFT JOIN grocery_stores s ON s.id = i.store_id AND s.archived = 0`;

const toItem = (row: Row): GroceryItem => ({
  key: row.key as string,
  rev: row.rev as number,
  name: row.name as string,
  amount: row.amount as string,
  section: row.section as Section,
  storeId: (row.store_id as number | null) ?? null,
  state: row.state as GroceryItem["state"],
  boughtAt: (row.bought_at as string | null) ?? null,
});

const versionOf = (db: Db): number =>
  (db.prepare("SELECT version FROM grocery_state").get() as { version: number }).version;

export function listStores(db: Db): GroceryStore[] {
  return db
    .prepare("SELECT id, name FROM grocery_stores WHERE archived = 0 ORDER BY name COLLATE NOCASE")
    .all() as unknown as GroceryStore[];
}

/** Two days are more than the hours something stays in the cart, in any timezone. */
const recent = () => new Date(Date.now() - 2 * 86_400_000).toISOString();

/** The list as everyone sees it: what is still to buy, and what is in the cart now. */
export function groceryList(db: Db): GroceryList {
  const rows = db
    .prepare(
      `${ITEMS} WHERE i.state = 'open' OR (i.state = 'cart' AND i.bought_at > ?) ORDER BY i.id`,
    )
    .all(recent()) as Row[];
  return {
    items: rows.map(toItem).filter((i) => isOpen(i) || inCart(i)),
    stores: listStores(db),
  };
}

/** The open items with their ids, for Cody's agents. */
export function openGroceries(db: Db): Array<GroceryItem & { id: number }> {
  const rows = db.prepare(`${ITEMS} WHERE i.state = 'open' ORDER BY i.id`).all() as Row[];
  return rows.map((row) => ({ ...toItem(row), id: row.id as number }));
}

/** What the family had on the list in the last year or so, what they buy most first. */
export function pastItems(db: Db, timezone: string): PastItem[] {
  const since = localMidnight(addDays(localDate(new Date(), timezone), -400), timezone);
  const rows = db
    .prepare(
      `SELECT word, name, state, bought_at FROM grocery_items
       WHERE state != 'removed' AND created_at > ? ORDER BY id`,
    )
    .all(since.toISOString()) as Array<{
    word: string;
    name: string;
    state: string;
    bought_at: string | null;
  }>;
  const hand = new Map(
    (
      db
        .prepare(
          `SELECT w.word, w.section, s.id AS store_id FROM grocery_words w
           LEFT JOIN grocery_stores s ON s.id = w.store_id AND s.archived = 0`,
        )
        .all() as Row[]
    ).map((row) => [row.word as string, row]),
  );
  const found = new Map<string, { name: string; days: Set<string> }>();
  for (const row of rows) {
    const item = found.get(row.word) ?? { name: row.name, days: new Set<string>() };
    item.name = row.name;
    if (row.bought_at !== null && row.state !== "open") {
      item.days.add(localDate(new Date(row.bought_at), timezone));
    }
    found.set(row.word, item);
  }
  return [...found]
    .map(([word, { name, days }]) => ({
      word,
      name,
      section: (hand.get(word)?.section as Section | undefined) ?? null,
      storeId: (hand.get(word)?.store_id as number | null | undefined) ?? null,
      times: days.size,
      lastOn: [...days].sort().at(-1) ?? null,
      everyDays: everyDays([...days]),
    }))
    .sort((a, b) => b.times - a.times)
    .slice(0, 400);
}

// ---------------------------------------------------------------- writing

type Action =
  | "create"
  | "add"
  | "check"
  | "uncheck"
  | "edit"
  | "remove"
  | "restore"
  | "clear"
  | "unclear"
  | "undo";

/** Which changes share a line in the history, and what the line says about the names in it. */
const GROUPS: ReadonlyArray<{
  /** The first ones do something, and the second ones take it back. */
  does: readonly Action[];
  back: readonly Action[];
  ms: number;
  says: (names: string[]) => string;
  saysBack: (names: string[]) => string;
}> = [
  {
    does: ["create", "add"],
    back: [],
    ms: SITTING_MS,
    says: (n) => `Put ${named(n)} on the grocery list`,
    saysBack: (n) => `Put ${named(n)} on the grocery list`,
  },
  {
    does: ["check"],
    back: ["uncheck"],
    ms: TRIP_MS,
    says: (n) => `Checked off ${named(n)}`,
    saysBack: (n) => `Put ${named(n)} back on the grocery list`,
  },
  {
    does: ["remove"],
    back: ["restore"],
    ms: SITTING_MS,
    says: (n) => `Took ${named(n)} off the grocery list`,
    saysBack: (n) => `Put ${named(n)} back on the grocery list`,
  },
  {
    does: ["clear"],
    back: ["unclear"],
    ms: SITTING_MS,
    says: (n) => `Cleared ${named(n)} from the cart`,
    saysBack: (n) => `Put ${named(n)} back in the cart`,
  },
  {
    does: ["edit"],
    back: [],
    ms: SITTING_MS,
    says: (n) => `Changed ${named(n)} on the grocery list`,
    saysBack: (n) => `Changed ${named(n)} on the grocery list`,
  },
];

const idOf = (db: Db, itemKey: string): number | null =>
  (
    db.prepare("SELECT id FROM grocery_items WHERE key = ?").get(itemKey) as
      | { id: number }
      | undefined
  )?.id ?? null;

const countUp = (db: Db) => db.prepare("UPDATE grocery_state SET version = version + 1").run();

/** Saves one item and its history entry. Every write of an item goes through here. */
function saveItem(
  db: Db,
  actor: Actor,
  before: GroceryItem | null,
  after: GroceryItem,
  action: Action,
): number {
  guardWrite(after.name, after.amount);
  const values = [
    after.rev,
    after.name,
    groceryWord(after.name),
    after.amount,
    after.section,
    after.storeId,
    after.state,
    after.boughtAt,
  ];
  db.prepare(
    `INSERT INTO grocery_items (rev, name, word, amount, section, store_id, state, bought_at, key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET rev = excluded.rev, name = excluded.name,
       word = excluded.word, amount = excluded.amount, section = excluded.section,
       store_id = excluded.store_id, state = excluded.state, bought_at = excluded.bought_at`,
  ).run(...values, after.key, new Date().toISOString());
  const id = idOf(db, after.key) as number;
  const group = GROUPS.find((g) => g.does.includes(action) || g.back.includes(action));
  recordChange(
    db,
    actor,
    {
      entity: "grocery",
      entityId: id,
      action,
      summary: group
        ? group.back.includes(action)
          ? group.saysBack([after.name])
          : group.says([after.name])
        : `Changed ${after.name} on the grocery list`,
    },
    before,
    after,
  );
  if (group) sayTogether(db, actor, group);
  countUp(db);
  return id;
}

/** Puts the line that was just written with the ones like it, and says what they come to. */
function sayTogether(db: Db, actor: Actor, group: (typeof GROUPS)[number]): void {
  const lead = groupChange(db, actor, "grocery", [...group.does, ...group.back], group.ms);
  if (lead === null) return;
  const lines = db
    .prepare(
      `SELECT entity_id, action, json_extract(after, '$.name') AS name FROM history
       WHERE batch_id = ? OR id = ? ORDER BY id`,
    )
    .all(lead, lead) as Array<{ entity_id: number; action: Action; name: string }>;
  // The last thing that happened to an item counts.
  const last = new Map<number, (typeof lines)[number]>();
  for (const line of lines) {
    last.delete(line.entity_id);
    last.set(line.entity_id, line);
  }
  const done = [...last.values()].filter((l) => group.does.includes(l.action));
  const names = (done.length > 0 ? done : [...last.values()]).map((l) => l.name);
  db.prepare("UPDATE history SET summary = ? WHERE id = ?").run(
    done.length > 0 ? group.says(names) : group.saysBack(names),
    lead,
  );
}

/** Keeps where somebody put an item by hand, for the next time it is on the list. */
function remember(db: Db, item: Pick<GroceryItem, "name" | "section" | "storeId">): void {
  db.prepare(
    `INSERT INTO grocery_words (word, section, store_id) VALUES (?, ?, ?)
     ON CONFLICT (word) DO UPDATE SET section = excluded.section, store_id = excluded.store_id`,
  ).run(groceryWord(item.name), item.section, item.storeId);
}

/** The time of a tap. A phone's clock can be wrong, so it is never later than now. */
function tappedAt(at: string): string {
  const now = Date.now();
  const time = Date.parse(at);
  const fine = !Number.isNaN(time) && time <= now && now - time < OLDEST_MS;
  return new Date(fine ? time : now).toISOString();
}

/** Does one change. Returns the id of the item it was about, or null when there is none. */
function run(db: Db, actor: Actor, timezone: string, sent: GroceryOp): number | null {
  // An item that joined another one keeps answering to the key its phone gave it.
  const real = (itemKey: string): string => {
    if (idOf(db, itemKey) !== null) return itemKey;
    const row = db
      .prepare(
        "SELECT i.key FROM grocery_ops o JOIN grocery_items i ON i.id = o.item_id WHERE o.key = ?",
      )
      .get(itemKey) as { key: string } | undefined;
    return row?.key ?? itemKey;
  };
  const known = new Set(listStores(db).map((s) => s.id));
  // Somebody may have removed the store since.
  const store = <T extends number | null | undefined>(id: T) =>
    typeof id === "number" && !known.has(id) ? null : id;
  const op: GroceryOp = { ...sent, at: tappedAt(sent.at) };
  if ("item" in op) op.item = real(op.item);
  if (op.kind === "add" || op.kind === "edit") op.storeId = store(op.storeId) as number | null;
  if (op.kind === "edit" && sent.kind === "edit" && sent.storeId === undefined) delete op.storeId;
  if (op.kind === "restore") op.was = { ...op.was, storeId: store(op.was.storeId) };
  if (op.kind === "clear" || op.kind === "unclear") op.items = op.items.map(real);

  const keys = "item" in op ? [op.item] : "items" in op ? op.items : [];
  const rows = db
    .prepare(
      `${ITEMS} WHERE i.state = 'open' OR (i.state = 'cart' AND i.bought_at > ?)
         OR i.key IN (SELECT value FROM json_each(?)) ORDER BY i.id`,
    )
    .all(recent(), JSON.stringify(keys)) as Row[];
  const items = rows.map(toItem);
  const past = op.kind === "check" || op.kind === "remove" ? [] : pastItems(db, timezone);
  const next = applyOp(items, op, past);

  let about: number | null = "item" in op ? idOf(db, op.item) : null;
  for (const [n, after] of next.entries()) {
    const before = items.find((i) => i.key === after.key) ?? null;
    let action: Action = op.kind === "check" ? (op.checked ? "check" : "uncheck") : op.kind;
    // A second item is one that joined the first. It leaves the list, and undo brings it back.
    if (op.kind === "add" && before === null) action = "create";
    const id = saveItem(db, actor, before, after, action);
    if (n === 0) about = id;
  }
  if (op.kind === "edit" && next[0] && (op.section !== undefined || op.storeId !== undefined)) {
    remember(db, next[0]);
  }
  return about;
}

/**
 * Does what a phone sends, each change once and in order, and says what the list is now. A
 * change that can't be saved comes back with the reason, and the rest are saved.
 */
export function syncGroceries(
  db: Db,
  actor: Actor,
  timezone: string,
  body: z.infer<typeof grocerySync>,
): GroceryAnswer {
  const refused: GroceryAnswer["refused"] = [];
  transaction(db, () => {
    const isDone = db.prepare("SELECT 1 FROM grocery_ops WHERE key = ?");
    for (const raw of body.ops) {
      const parsed = opShape.safeParse(raw);
      if (!parsed.success) {
        const sent = (raw as { key?: unknown } | null)?.key;
        if (typeof sent === "string") {
          refused.push({ key: sent, why: "Cody couldn't read one change to the grocery list." });
        }
        continue;
      }
      const op = parsed.data as GroceryOp;
      if (isDone.get(op.key)) continue;
      try {
        transaction(db, () => {
          const item = run(db, actor, timezone, op);
          db.prepare("INSERT INTO grocery_ops (key, item_id, at) VALUES (?, ?, ?)").run(
            op.key,
            item,
            new Date().toISOString(),
          );
        });
      } catch (error) {
        if (!(error instanceof NeverStoreError)) throw error;
        refused.push({ key: op.key, why: error.message });
      }
    }
    if (body.ops.length > 0) {
      db.prepare("DELETE FROM grocery_ops WHERE at < ?").run(
        new Date(Date.now() - OPS_DAYS * 86_400_000).toISOString(),
      );
    }
  });
  const version = versionOf(db);
  return {
    version,
    list: body.version === version && refused.length === 0 ? null : groceryList(db),
    past: body.past ? pastItems(db, timezone) : null,
    refused,
  };
}

/** Changes the list for Cody's agents and other server code. Returns the items it was about. */
export function changeGroceries(
  db: Db,
  actor: Actor,
  timezone: string,
  ops: ReadonlyArray<NewOp>,
): number[] {
  return transaction(db, () =>
    ops
      .map((op) =>
        run(db, actor, timezone, {
          ...op,
          key: randomUUID(),
          at: new Date().toISOString(),
        } as GroceryOp),
      )
      .filter((id) => id !== null),
  );
}

export interface NewGrocery {
  name: string;
  amount?: string | undefined;
  storeId?: number | null | undefined;
}

/** Puts things on the list, as one line in the history. The same thing twice joins into one. */
export const addGroceries = (
  db: Db,
  actor: Actor,
  timezone: string,
  items: ReadonlyArray<NewGrocery>,
): number[] =>
  changeGroceries(
    db,
    actor,
    timezone,
    items.map(({ name, amount = "", storeId = null }) => ({
      kind: "add",
      name: name.trim().slice(0, ITEM_MAX),
      amount: amount.trim().slice(0, AMOUNT_MAX),
      storeId,
      section: null,
    })),
  );

/** Puts an item back to how a history entry says it was. Null takes it off the list. */
export function putGroceryBack(db: Db, actor: Actor, id: number, was: LoggedGrocery | null): void {
  transaction(db, () => {
    const row = db.prepare(`${ITEMS} WHERE i.id = ?`).get(id) as Row | undefined;
    if (!row) throw new NotFoundError(`No grocery ${id}`);
    const now = toItem(row);
    const store = listStores(db).some((s) => s.id === was?.storeId) ? (was?.storeId ?? null) : null;
    const to: GroceryItem = was
      ? { ...was, storeId: store, rev: now.rev + 1 }
      : { ...now, state: "removed", rev: now.rev + 1 };
    saveItem(db, actor, now, to, "undo");
    // Taking back a move to another section takes back what Cody learned from it.
    if (was && was.section !== now.section) remember(db, to);
  });
}

/** The new items of a long talk that are still on the list as Cody put them there. */
export function untouchedGroceries(db: Db, ids: readonly number[]): number[] {
  const wanted = new Set(ids);
  return openGroceries(db)
    .filter((i) => wanted.has(i.id) && i.rev === 1)
    .map((i) => i.id);
}

/** Puts items back on the list that an undo took off. */
export function reopenGroceries(db: Db, actor: Actor, ids: readonly number[]): void {
  for (const id of ids) {
    const row = db.prepare(`${ITEMS} WHERE i.id = ? AND i.state = 'removed'`).get(id) as
      | Row
      | undefined;
    if (row) putGroceryBack(db, actor, id, { ...toItem(row), state: "open", boughtAt: null });
  }
}

// ---------------------------------------------------------------- stores

function getStore(db: Db, id: number, archived: 0 | 1 = 0): GroceryStore {
  const row = db
    .prepare("SELECT id, name FROM grocery_stores WHERE id = ? AND archived = ?")
    .get(id, archived) as GroceryStore | undefined;
  if (!row) throw new NotFoundError(`No store ${id}`);
  return { ...row };
}

function freeName(db: Db, name: string, not?: number): void {
  const taken = listStores(db).find(
    (s) => s.id !== not && s.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) throw new GroceryError(`There is a store called ${taken.name} already.`);
}

function recordStore(
  db: Db,
  actor: Actor,
  action: "create" | "update" | "archive" | "restore",
  summary: string,
  before: GroceryStore | null,
  after: GroceryStore | null,
): void {
  const entityId = (after ?? before)?.id ?? null;
  recordChange(db, actor, { entity: "grocery_store", entityId, action, summary }, before, after);
  countUp(db);
}

export function createStore(db: Db, actor: Actor, input: { name: string }): GroceryStore {
  const name = input.name.trim();
  guardWrite(name);
  return transaction(db, () => {
    freeName(db, name);
    const { lastInsertRowid } = db
      .prepare("INSERT INTO grocery_stores (name) VALUES (?)")
      .run(name);
    const store = getStore(db, Number(lastInsertRowid));
    recordStore(db, actor, "create", `Added the store ${name}`, null, store);
    return store;
  });
}

export function renameStore(db: Db, actor: Actor, id: number, to: string): GroceryStore {
  const name = to.trim();
  guardWrite(name);
  return transaction(db, () => {
    const before = getStore(db, id);
    if (before.name === name) return before;
    freeName(db, name, id);
    db.prepare("UPDATE grocery_stores SET name = ? WHERE id = ?").run(name, id);
    const after = getStore(db, id);
    recordStore(db, actor, "update", `Called the store ${before.name} ${name} now`, before, after);
    return after;
  });
}

/** Its items stay on the list, for any store. */
export function archiveStore(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const store = getStore(db, id);
    db.prepare("UPDATE grocery_stores SET archived = 1 WHERE id = ?").run(id);
    recordStore(db, actor, "archive", `Removed the store ${store.name}`, store, null);
  });
}

/** Brings back a removed store, and its items are for it again. Undo calls this. */
export function restoreStore(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const store = getStore(db, id, 1);
    db.prepare("UPDATE grocery_stores SET archived = 0 WHERE id = ?").run(id);
    recordStore(db, actor, "restore", `Brought back the store ${store.name}`, null, store);
  });
}

export type { GrocerySync };
