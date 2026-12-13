// Web push to the home-screen app (D17).
//
// The server signs each push with a VAPID key pair. The keys are generated on
// first run and kept in the data folder, next to the database, so they move
// and back up with it. Losing them breaks every existing subscription.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as webpush from "web-push";
import type { Db } from "./db.ts";

export interface PushMessage {
  title: string;
  body: string;
  /** Page to open when the notification is tapped. */
  url?: string;
  /** Notifications with the same tag replace each other instead of stacking. */
  tag?: string;
  /** The chore this push is about, when it is about exactly one. */
  choreId?: number;
  /** Buttons on the notification. Browsers without action support ignore them. */
  actions?: PushAction[];
}

/**
 * A button on a notification. The service worker knows no action by name. It
 * POSTs the notification to `post`, then opens `open`, so a new button needs
 * no service worker change.
 */
export interface PushAction {
  /** The name the service worker receives in `event.action`. */
  action: string;
  title: string;
  /** API path to POST to, with the notification's title, body, url and tag as JSON. */
  post?: string;
  /** Page to open after the POST succeeds. */
  open?: string;
}

/**
 * The buttons on a push about one chore (issue 105). Android shows at most two,
 * so the family picked Start and Later. Done is one tap away once Start opens
 * the chore on its own screen.
 */
const CHORE_ACTIONS: Array<(choreId: number) => PushAction> = [
  (id) => ({
    action: "start",
    title: "Start",
    post: `/api/chores/${id}/start`,
    open: `/one?chore=${id}`,
  }),
  (id) => ({ action: "later", title: "Later", post: `/api/chores/${id}/later` }),
];

/** Turn a message into a push about one chore: its buttons, and a tap opens it. */
export function aboutChore(message: PushMessage, choreId: number): PushMessage {
  return {
    ...message,
    url: `/chores#chore-${choreId}`,
    choreId,
    actions: CHORE_ACTIONS.map((make) => make(choreId)),
  };
}

/** The tag of a push about one task nobody owns. "Later" reads it to know which buttons to send. */
export const TAKE_TAG = "up-for-grabs";

/**
 * Turn a message into a push about one task nobody owns (issue 198). It offers
 * "I'll take it" in place of Start, and a tap opens Summary, where the task is.
 */
export function aboutTaskToTake(message: PushMessage, taskId: number): PushMessage {
  return {
    ...message,
    url: "/",
    tag: TAKE_TAG,
    choreId: taskId,
    actions: [
      { action: "take", title: "I'll take it", post: `/api/chores/${taskId}/take`, open: "/" },
      { action: "later", title: "Later", post: `/api/chores/${taskId}/later` },
    ],
  };
}

export interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Delivers one message to one browser. Throws `{ statusCode }` on failure. */
export interface Notifier {
  publicKey: string;
  send(subscription: Subscription, message: PushMessage): Promise<void>;
}

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

function loadOrCreateKeys(dataDir: string): VapidKeys {
  const path = join(dataDir, "vapid.json");
  if (existsSync(path)) return JSON.parse(readFileSync(path, "utf8")) as VapidKeys;
  mkdirSync(dataDir, { recursive: true });
  const keys = webpush.generateVAPIDKeys();
  writeFileSync(path, JSON.stringify(keys, null, 2), { mode: 0o600 });
  return keys;
}

export function webPushNotifier(dataDir: string, contact: string): Notifier {
  const keys = loadOrCreateKeys(dataDir);
  webpush.setVapidDetails(contact, keys.publicKey, keys.privateKey);
  return {
    publicKey: keys.publicKey,
    async send(subscription, message) {
      await webpush.sendNotification(subscription, JSON.stringify(message), { TTL: 12 * 3600 });
    },
  };
}

/** For tests and for running without push. Records what it would have sent. */
export function memoryNotifier(): Notifier & {
  sent: Array<{ endpoint: string; message: PushMessage }>;
  failWith: Map<string, number>;
} {
  const sent: Array<{ endpoint: string; message: PushMessage }> = [];
  const failWith = new Map<string, number>();
  return {
    publicKey: "test-public-key",
    sent,
    failWith,
    async send(subscription, message) {
      const status = failWith.get(subscription.endpoint);
      if (status) throw Object.assign(new Error("push failed"), { statusCode: status });
      sent.push({ endpoint: subscription.endpoint, message });
    },
  };
}

export function saveSubscription(db: Db, userId: number, sub: Subscription): void {
  db.prepare(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id,
       p256dh = excluded.p256dh, auth = excluded.auth`,
  ).run(userId, sub.endpoint, sub.keys.p256dh, sub.keys.auth, new Date().toISOString());
}

export function deleteSubscription(db: Db, userId: number, endpoint: string): void {
  db.prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?").run(
    userId,
    endpoint,
  );
}

function subscriptionsFor(db: Db, userId: number): Subscription[] {
  const rows = db
    .prepare("SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?")
    .all(userId) as Array<{ endpoint: string; p256dh: string; auth: string }>;
  return rows.map((r) => ({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }));
}

/**
 * Send a message to every device a person turned notifications on for.
 * Returns how many devices accepted it. Never throws: a failed notification
 * must not fail the change that caused it.
 */
export async function notifyUser(
  db: Db,
  notifier: Notifier,
  userId: number,
  message: PushMessage,
): Promise<number> {
  let delivered = 0;
  for (const sub of subscriptionsFor(db, userId)) {
    try {
      await notifier.send(sub, message);
      delivered++;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      // 404 and 410 mean the browser dropped the subscription for good.
      if (status === 404 || status === 410) {
        db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(sub.endpoint);
      } else {
        console.error(`Push to user ${userId} failed:`, error);
      }
    }
  }
  return delivered;
}
