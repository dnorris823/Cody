// The grocery list: what it holds, and what every change does to it.
//
// A phone and the server run the same `applyOp`. The phone runs it at once, so the list
// works with no signal, and keeps the change until the server has it. The server runs it on
// what everyone else changed in the meantime. Each change says one thing about one item, so
// two phones that were both offline add up and neither overwrites the other's list.

import { daysBetween } from "./calendarDates.ts";
import { builtInSection, plainWords, SECTIONS, type Section } from "./grocerySections.ts";

export const ITEM_MAX = 100;
export const AMOUNT_MAX = 40;
export const STORE_MAX = 40;
/** How long something checked off stays under "In the cart", unless somebody clears it. */
export const CART_HOURS = 12;

export type ItemState = "open" | "cart" | "cleared" | "removed";

export interface GroceryItem {
  /** Made by whoever added it, so a phone can name an item the server doesn't have yet. */
  key: string;
  /** Goes up by one with every change. A removal of an older version doesn't count. */
  rev: number;
  name: string;
  amount: string;
  section: Section;
  /** Null for any store. */
  storeId: number | null;
  state: ItemState;
  /** When somebody checked it off. Null while it is open. */
  boughtAt: string | null;
}

export interface GroceryStore {
  id: number;
  name: string;
}

/** Something the family had on the list before. */
export interface PastItem {
  /** What `groceryWord` says. Two names with the same one are the same thing. */
  word: string;
  name: string;
  /** Where somebody moved it to. Null while the built-in list decides. */
  section: Section | null;
  storeId: number | null;
  /** On how many days somebody bought it, and the last of them. */
  times: number;
  lastOn: string | null;
  /** About how many days one lasts. Null with too little to go on. */
  everyDays: number | null;
}

/** What the server says. */
export interface GroceryList {
  items: GroceryItem[];
  stores: GroceryStore[];
}

interface Op {
  /** Random. The server does each one once, however often a phone sends it. */
  key: string;
  /** When somebody tapped, by the phone's clock. */
  at: string;
}
export type GroceryOp =
  /** `key` becomes the item's own, unless the item is on the list already. */
  | (Op & {
      kind: "add";
      name: string;
      amount: string;
      storeId: number | null;
      /** Null lets Cody work it out. */
      section: Section | null;
    })
  | (Op & { kind: "check"; item: string; checked: boolean })
  | (Op & {
      kind: "edit";
      item: string;
      name?: string | undefined;
      amount?: string | undefined;
      storeId?: number | null | undefined;
      section?: Section | undefined;
    })
  | (Op & { kind: "remove"; item: string; rev: number })
  /** Takes back a removal. `was` is only for the phone, which may have dropped it by now. */
  | (Op & { kind: "restore"; item: string; was: GroceryItem })
  | (Op & { kind: "clear" | "unclear"; items: string[] });
export type NewOp = GroceryOp extends infer T
  ? T extends Op
    ? Omit<T, "key" | "at">
    : never
  : never;

/** What a phone sends, also when it only wants to know what is new. */
export interface GrocerySync {
  ops: GroceryOp[];
  /** The version it has. Left out, the whole list comes back. */
  version?: number | undefined;
  /** Whether it wants `past` too. */
  past?: boolean | undefined;
}
export interface GroceryAnswer {
  version: number;
  /** Null when the phone has this version. */
  list: GroceryList | null;
  past: PastItem[] | null;
  /** The changes Cody turned down, and why. Every other one is saved. */
  refused: Array<{ key: string; why: string }>;
}

/** The key that two names share when they are the same thing: "Eggs" and "egg". */
export const groceryWord = (name: string): string => plainWords(name).join(" ");

/** The section of a new item: where somebody moved it before, or what the words say. */
export function sectionFor(name: string, past: ReadonlyArray<PastItem>): Section {
  const word = groceryWord(name);
  return past.find((p) => p.word === word)?.section ?? builtInSection(name) ?? "other";
}

// ---------------------------------------------------------------- amounts

const AMOUNT = /^(\d+(?:\.\d+)?)(?:\/(\d+))?(?:\s+(.*))?$/;
const oneUnit = (unit: string) =>
  unit
    .toLowerCase()
    .replace(/^pounds?$/, "lb")
    .replace(/^ounces?$/, "oz")
    .replace(/(?<=\w\w)s$/, "");

/** "1 lb" and "2 lb" make "3 lb". Two that don't add up stand side by side. */
export function addAmounts(a: string, b: string): string {
  if (!a || !b) return a || b;
  const [x, y] = [a.match(AMOUNT), b.match(AMOUNT)];
  if (x && y && oneUnit(x[3] ?? "") === oneUnit(y[3] ?? "")) {
    const value = (m: RegExpMatchArray) => Number(m[1]) / Number(m[2] ?? 1);
    const sum = Math.round((value(x) + value(y)) * 100) / 100;
    const unit = (x[3] ?? "").length >= (y[3] ?? "").length ? x[3] : y[3];
    return [String(sum), unit].filter(Boolean).join(" ");
  }
  const both = `${a} + ${b}`;
  return both.length > AMOUNT_MAX ? a : both;
}

// ---------------------------------------------------------------- changes

const changed = (item: GroceryItem, to: Partial<GroceryItem>): GroceryItem => ({
  ...item,
  ...to,
  rev: item.rev + 1,
});

/**
 * One change to the list. It returns the items that are different now, and new ones. A
 * change that makes no difference returns none.
 *
 * When two people did opposite things, the item stays. Something extra on the list is a
 * small thing, and something missing is a second trip to the store.
 */
export function applyOp(
  items: ReadonlyArray<GroceryItem>,
  op: GroceryOp,
  past: ReadonlyArray<PastItem>,
): GroceryItem[] {
  const find = (key: string) => items.find((i) => i.key === key);
  const same = (name: string, not?: string) => {
    const word = groceryWord(name);
    return items.find((i) => i.state === "open" && i.key !== not && groceryWord(i.name) === word);
  };
  /** Puts an item on the list, or adds it to the same thing that is there. */
  const open = (item: GroceryItem): GroceryItem[] => {
    const other = same(item.name, item.key);
    if (!other) return [{ ...item, state: "open", boughtAt: null }];
    return [
      changed(other, {
        amount: addAmounts(other.amount, item.amount),
        storeId: item.storeId ?? other.storeId,
      }),
      { ...item, state: "removed", boughtAt: null },
    ];
  };

  switch (op.kind) {
    case "add": {
      const there = same(op.name);
      if (there) {
        return [
          changed(there, {
            amount: addAmounts(there.amount, op.amount),
            storeId: op.storeId ?? there.storeId,
            section: op.section ?? there.section,
          }),
        ];
      }
      const before = past.find((p) => p.word === groceryWord(op.name));
      return [
        {
          key: op.key,
          rev: 1,
          name: op.name,
          amount: op.amount,
          section: op.section ?? sectionFor(op.name, past),
          storeId: op.storeId ?? before?.storeId ?? null,
          state: "open",
          boughtAt: null,
        },
      ];
    }
    case "check": {
      const item = find(op.item);
      if (!item) return [];
      const bought = item.state === "cart" || item.state === "cleared";
      if (op.checked) {
        // Somebody took it off the list, and somebody else had bought it by then.
        return bought ? [] : [changed(item, { state: "cart", boughtAt: op.at })];
      }
      return item.state === "open" ? [] : open(changed(item, {}));
    }
    case "edit": {
      const item = find(op.item);
      if (!item) return [];
      const next: GroceryItem = {
        ...item,
        name: op.name ?? item.name,
        amount: op.amount ?? item.amount,
        storeId: op.storeId === undefined ? item.storeId : op.storeId,
        section: op.section ?? item.section,
      };
      // A new name can belong in another section.
      if (op.name !== undefined && op.section === undefined && op.name !== item.name) {
        if (groceryWord(op.name) !== groceryWord(item.name))
          next.section = sectionFor(op.name, past);
      }
      // Somebody still wants it, so a change brings back what another phone removed.
      if (item.state === "removed" || (item.state === "open" && same(next.name, item.key))) {
        return open(changed(next, {}));
      }
      const differs = (["name", "amount", "storeId", "section"] as const).some(
        (field) => next[field] !== item[field],
      );
      return differs ? [changed(next, {})] : [];
    }
    case "remove": {
      const item = find(op.item);
      // Somebody changed it since this phone last saw it, so it stays.
      if (!item || item.state === "removed" || item.rev !== op.rev) return [];
      return [changed(item, { state: "removed" })];
    }
    case "restore": {
      const item = find(op.item);
      if (!item) return open(changed(op.was, {}));
      if (item.state !== "removed") return [];
      return item.boughtAt === null ? open(changed(item, {})) : [changed(item, { state: "cart" })];
    }
    case "clear":
    case "unclear": {
      const [from, to] =
        op.kind === "clear" ? (["cart", "cleared"] as const) : (["cleared", "cart"] as const);
      return items
        .filter((i) => i.state === from && op.items.includes(i.key))
        .map((i) => changed(i, { state: to }));
    }
  }
}

/** What takes back things that were just added. `before` is the list as it was then. */
export function takeBackAdds(
  adds: ReadonlyArray<GroceryOp>,
  before: ReadonlyArray<GroceryItem>,
): NewOp[] {
  return adds.flatMap((op): NewOp[] => {
    if (op.kind !== "add") return [];
    const there = before.find(
      (i) => i.state === "open" && groceryWord(i.name) === groceryWord(op.name),
    );
    return there
      ? [{ kind: "edit", item: there.key, amount: there.amount, storeId: there.storeId }]
      : [{ kind: "remove", item: op.key, rev: 1 }];
  });
}

/** The list with some changes on top, in order. What a phone shows before the server has them. */
export function withOps(
  items: ReadonlyArray<GroceryItem>,
  ops: ReadonlyArray<GroceryOp>,
  past: ReadonlyArray<PastItem>,
): GroceryItem[] {
  const byKey = new Map(items.map((i) => [i.key, i]));
  // An item that joined another one keeps answering to its own key.
  const joined = new Map<string, string>();
  const key = (k: string) => joined.get(k) ?? k;
  for (const op of ops) {
    const all = [...byKey.values()];
    const named = "item" in op ? { ...op, item: key(op.item) } : op;
    const next = applyOp(all, named, past);
    for (const item of next) byKey.set(item.key, item);
    const [first] = next;
    if (op.kind === "add" && first && first.key !== op.key) joined.set(op.key, first.key);
  }
  return [...byKey.values()];
}

// ---------------------------------------------------------------- the page

export const isOpen = (item: GroceryItem): boolean => item.state === "open";
export const inCart = (item: GroceryItem, now = Date.now()): boolean =>
  item.state === "cart" &&
  item.boughtAt !== null &&
  now - Date.parse(item.boughtAt) < CART_HOURS * 3_600_000;

/** The open items by section, in the order of a store. Within one, by name. */
export function bySection(items: ReadonlyArray<GroceryItem>) {
  return SECTIONS.map((section) => ({
    section,
    items: items
      .filter((i) => i.section === section)
      .sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key)),
  })).filter((group) => group.items.length > 0);
}

/** How often it has to have been bought before Cody says anything about it. */
export const TIMES_TO_LEARN = 3;

/** About how many days one lasts, from the days somebody bought it. The middle gap. */
export function everyDays(days: ReadonlyArray<string>): number | null {
  const sorted = [...new Set(days)].sort();
  if (sorted.length < TIMES_TO_LEARN) return null;
  const gaps = sorted
    .slice(1)
    .map((day, n) => daysBetween(sorted[n] as string, day))
    .slice(-8)
    .sort((a, b) => a - b);
  const middle = Math.floor(gaps.length / 2);
  const gap =
    gaps.length % 2 === 1
      ? (gaps[middle] as number)
      : ((gaps[middle - 1] as number) + (gaps[middle] as number)) / 2;
  return Math.max(2, Math.round(gap));
}

/**
 * What may be running low: the usual time since the last one is nearly over. After three
 * times as long the family has stopped buying it, so Cody stops asking. Nothing that is on
 * the list or in the cart.
 */
export function runningLow(
  past: ReadonlyArray<PastItem>,
  items: ReadonlyArray<GroceryItem>,
  today: string,
  most = 6,
): PastItem[] {
  const here = new Set(items.filter((i) => i.state !== "removed").map((i) => groceryWord(i.name)));
  return past
    .flatMap((p) => {
      if (p.everyDays === null || p.lastOn === null || here.has(p.word)) return [];
      const share = daysBetween(p.lastOn, today) / p.everyDays;
      return share >= 0.85 && share <= 3 ? [{ p, share }] : [];
    })
    .sort((a, b) => b.share - a.share || b.p.times - a.p.times)
    .slice(0, most)
    .map(({ p }) => p);
}

/** Past items that fit what somebody is typing. What they buy most comes first. */
export function suggestions(
  past: ReadonlyArray<PastItem>,
  items: ReadonlyArray<GroceryItem>,
  typed: string,
  most = 5,
): PastItem[] {
  const start = typed.trim().toLowerCase();
  if (start.length < 2) return [];
  const open = new Set(items.filter(isOpen).map((i) => groceryWord(i.name)));
  const place = (name: string) => {
    const lower = name.toLowerCase();
    if (lower === start) return -1;
    return lower.startsWith(start) ? 0 : lower.includes(` ${start}`) ? 1 : -1;
  };
  return past
    .map((p) => ({ p, at: place(p.name) }))
    .filter(({ p, at }) => at >= 0 && !open.has(p.word))
    .sort((a, b) => a.at - b.at || b.p.times - a.p.times || a.p.name.localeCompare(b.p.name))
    .slice(0, most)
    .map(({ p }) => p);
}

/** "Milk", "Milk and Eggs", "Milk, Eggs and 3 more". */
export function named(names: ReadonlyArray<string>, most = 3): string {
  if (names.length === 0) return "nothing";
  if (names.length === 1) return names[0] as string;
  if (names.length <= most) return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `${names.slice(0, most - 1).join(", ")} and ${names.length - most + 1} more`;
}
