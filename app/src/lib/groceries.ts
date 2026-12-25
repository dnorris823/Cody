// The grocery list on this device. It works with no signal: every change shows at once, waits
// here until the server has it, and is still here after a reload.
//
// The server does each change once, so sending one again is safe. An open page asks every few
// seconds what is new. Asking and sending are one request, and there is only ever one under
// way, so an old answer can't come in after a newer one.

import { useEffect, useSyncExternalStore } from "react";
import {
  type GroceryAnswer,
  type GroceryItem,
  type GroceryList,
  type GroceryOp,
  type GroceryStore,
  type NewOp,
  type PastItem,
  withOps,
} from "../../shared/groceries.ts";
import { guardWrite } from "../../shared/neverStore.ts";
import { api, onChanged } from "./api.ts";

const LIST_KEY = "cody.groceries";
const OPS_KEY = "cody.groceries.waiting";

/** How often an open page asks what is new. */
const WATCH_MS = 3000;
/** How often waiting changes are tried again from any other page. */
const RETRY_MS = 10_000;
/** A weak signal can hold a request for minutes. */
const GIVE_UP_MS = 10_000;
/** A change that is out sooner than this says nothing about it. */
const SAY_MS = 2500;
const MOST_AT_ONCE = 200;

interface Kept {
  version: number;
  list: GroceryList;
  past: PastItem[];
}

export interface Groceries {
  /** With this device's own changes in it. */
  items: GroceryItem[];
  stores: GroceryStore[];
  past: PastItem[];
  /** False until this device has seen the list once. */
  known: boolean;
  /** How many changes the server doesn't have, once that takes longer than a moment. */
  waiting: number;
  /** The items those are about. */
  unsent: ReadonlySet<string>;
  /** Why Cody turned a change down. */
  refused: string | null;
}

function read<T>(key: string): T | null {
  try {
    const text = localStorage.getItem(key);
    return text === null ? null : (JSON.parse(text) as T);
  } catch {
    return null;
  }
}
/** Whether this device took it. A private window and a full one don't. */
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

let kept = read<Kept>(LIST_KEY);
let ops = read<GroceryOp[]>(OPS_KEY) ?? [];
/** The changes that are only in this page, because the device couldn't keep them. */
let loose: ReadonlySet<string> = new Set();
let refused: string | null = null;
/** True once a change has waited longer than a moment. */
let slow = ops.length > 0;
/** The first answer after the page opens has everything in it. */
let fresh = false;

function look(): Groceries {
  const about = slow ? ops : [];
  return {
    items: withOps(kept?.list.items ?? [], ops, kept?.past ?? []),
    stores: kept?.list.stores ?? [],
    past: kept?.past ?? [],
    known: kept !== null || ops.length > 0,
    waiting: about.length,
    unsent: new Set(
      about.flatMap((op) => ("item" in op ? [op.item] : "items" in op ? op.items : [op.key])),
    ),
    refused,
  };
}

let now = look();
const listeners = new Set<() => void>();
function tell(): void {
  now = look();
  for (const listener of listeners) listener();
}

/**
 * Every change that waits. What the device kept counts first, because another tab may have
 * added to it or sent some. A change it couldn't keep is only here, and comes after.
 */
function waitingOps(): GroceryOp[] {
  const stored = read<GroceryOp[]>(OPS_KEY) ?? [];
  const there = new Set(stored.map((op) => op.key));
  return [...stored, ...ops.filter((op) => loose.has(op.key) && !there.has(op.key))];
}
function keepOps(next: GroceryOp[]): void {
  const stored = new Set((read<GroceryOp[]>(OPS_KEY) ?? []).map((op) => op.key));
  ops = next;
  loose = write(OPS_KEY, next)
    ? new Set()
    : new Set(next.filter((op) => !stored.has(op.key)).map((op) => op.key));
}

/** Another tab of this browser shares the list and what waits. */
function readAgain(): void {
  kept = read<Kept>(LIST_KEY) ?? kept;
  ops = waitingOps();
}

let under: Promise<void> | null = null;

/** Sends what waits, and asks what is new. */
export function syncGroceries(): Promise<void> {
  under ??= exchange().finally(() => {
    under = null;
  });
  return under;
}

async function exchange(): Promise<void> {
  for (let left = true; left; ) {
    const sent = ops.slice(0, MOST_AT_ONCE);
    let answer: GroceryAnswer;
    try {
      answer = await api<GroceryAnswer>("/groceries/sync", {
        method: "POST",
        body: JSON.stringify({
          ops: sent,
          ...(fresh && kept ? { version: kept.version } : {}),
          past: !fresh || sent.some((op) => op.kind === "edit"),
        }),
        signal: AbortSignal.timeout(GIVE_UP_MS),
      });
    } catch {
      // They stay here, and go with the next try.
      if (ops.length > 0 && !slow) {
        slow = true;
        tell();
      }
      return;
    }
    const done = new Set(sent.map((op) => op.key));
    const same = answer.list === null && answer.past === null && sent.length === 0;
    keepOps(waitingOps().filter((op) => !done.has(op.key)));
    kept = {
      version: answer.version,
      list: answer.list ?? kept?.list ?? { items: [], stores: [] },
      past: answer.past ?? kept?.past ?? [],
    };
    fresh = true;
    const [no] = answer.refused;
    if (no) refused = no.why;
    left = ops.length > 0;
    if (!left) slow = false;
    if (!same) {
      write(LIST_KEY, kept);
      tell();
    }
  }
}

/**
 * Changes the list, here at once and on the server as soon as it can. Throws when it holds
 * something Cody never stores. Returns the changes, so the page can name what it added.
 */
export function changeGroceries(changes: ReadonlyArray<NewOp>): GroceryOp[] {
  for (const change of changes) {
    if ("name" in change) guardWrite(change.name);
    if ("amount" in change) guardWrite(change.amount);
  }
  const at = new Date().toISOString();
  const made = changes.map((change) => ({ ...change, key: crypto.randomUUID(), at }) as GroceryOp);
  keepOps([...waitingOps(), ...made]);
  refused = null;
  tell();
  void syncGroceries();
  setTimeout(() => {
    if (slow || !ops.some((op) => made.some((m) => m.key === op.key))) return;
    slow = true;
    tell();
  }, SAY_MS);
  return made;
}

/** The person has read why a change was turned down. */
export function forgetRefused(): void {
  refused = null;
  tell();
}

let watching = 0;

/** Keeps sending what waits, on every page. The app calls it once. */
export function startGrocerySync(): () => void {
  const seen = () => document.visibilityState === "visible";
  let last = 0;
  const timer = setInterval(() => {
    const every = watching > 0 ? WATCH_MS : RETRY_MS;
    if (!seen() || Date.now() - last < every || (watching === 0 && ops.length === 0)) return;
    last = Date.now();
    void syncGroceries();
  }, 1000);
  const atOnce = () => {
    if (seen() && (watching > 0 || ops.length > 0)) void syncGroceries();
  };
  const otherTab = (e: StorageEvent) => {
    if (e.key !== LIST_KEY && e.key !== OPS_KEY) return;
    readAgain();
    tell();
  };
  atOnce();
  window.addEventListener("online", atOnce);
  window.addEventListener("focus", atOnce);
  document.addEventListener("visibilitychange", atOnce);
  window.addEventListener("storage", otherTab);
  // An undo on the History page, or Cody in the chat, may have changed the list.
  const stop = onChanged(atOnce);
  return () => {
    clearInterval(timer);
    window.removeEventListener("online", atOnce);
    window.removeEventListener("focus", atOnce);
    document.removeEventListener("visibilitychange", atOnce);
    window.removeEventListener("storage", otherTab);
    stop();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** What this device knows, without asking for more. */
export const useKnownGroceries = (): Groceries => useSyncExternalStore(subscribe, () => now);

/** The list, kept up to date with everyone else's while this is on the page. */
export function useGroceries(): Groceries {
  useEffect(() => {
    watching++;
    void syncGroceries();
    return () => {
      watching--;
    };
  }, []);
  return useKnownGroceries();
}
