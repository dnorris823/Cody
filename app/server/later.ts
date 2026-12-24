// "Later" on a chore notification (issue 105): send the same push again in an
// hour.
//
// The pending re-send goes in the push_later table first, so a restart keeps
// it. While the server runs, a timer sends it on the hour. After a restart,
// the "push-later" job sends anything overdue on its next tick, at most one
// tick late.

import { guardWrite } from "../shared/neverStore.ts";
import { isUnowned } from "../shared/tasks.ts";
import { type Db, transaction } from "./db.ts";
import {
  aboutChore,
  aboutTaskToTake,
  type Notifier,
  notifyUser,
  type PushMessage,
  TAKE_TAG,
} from "./push.ts";
import { getChore, NotFoundError } from "./repo.ts";
import type { Job } from "./scheduler.ts";

export const LATER_MS = 60 * 60_000;

/** What the service worker sends back: the notification as it was shown. */
export interface LaterRequest {
  title: string;
  body: string;
  tag?: string | undefined;
}

/**
 * The nudge opens with a line for each event, such as "8:00 Book club". Cody doesn't store
 * what an event is called, and in an hour it may be over, so those lines go.
 */
const withoutEvents = (body: string): string =>
  body
    .split("\n")
    .filter((line) => !/^\d{1,2}:\d{2} /.test(line))
    .join("\n");

/** Store a re-send of this push for one hour from now, and set a timer for it. */
export function remindLater(
  db: Db,
  notifier: Notifier,
  userId: number,
  choreId: number,
  shown: LaterRequest,
  now = new Date(),
): void {
  // The text came back from the phone, so it passes the guard like any other write.
  guardWrite(shown.title, shown.body, shown.tag);
  const chore = db.prepare("SELECT archived FROM chores WHERE id = ?").get(choreId) as
    | { archived: number }
    | undefined;
  if (!chore || chore.archived) throw new NotFoundError(`No chore with id ${choreId}`);
  const message: PushMessage = { title: shown.title, body: withoutEvents(shown.body) };
  if (shown.tag) message.tag = shown.tag;
  db.prepare(
    `INSERT INTO push_later (user_id, chore_id, message, send_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(
    userId,
    choreId,
    JSON.stringify(message),
    new Date(now.getTime() + LATER_MS).toISOString(),
    now.toISOString(),
  );
  // A second of slack so the timer never fires before the row is due.
  setTimeout(() => void sendDueLater(db, notifier), LATER_MS + 1000).unref();
}

interface PendingRow {
  id: number;
  user_id: number;
  chore_id: number;
  message: string;
  created_at: string;
}

/**
 * Send every re-send that is due. Returns how many went out.
 *
 * Each row is deleted before it is sent, so the timer and the job never both
 * send it. A chore done or removed since "Later" was tapped needs no reminder,
 * and neither does one that now waits for another, or a task up for grabs that
 * someone took.
 */
export async function sendDueLater(db: Db, notifier: Notifier, now = new Date()): Promise<number> {
  const due = transaction(db, () => {
    const rows = db
      .prepare("SELECT * FROM push_later WHERE send_at <= ? ORDER BY send_at")
      .all(now.toISOString()) as unknown as PendingRow[];
    const remove = db.prepare("DELETE FROM push_later WHERE id = ?");
    for (const row of rows) remove.run(row.id);
    return rows;
  });
  let sent = 0;
  for (const row of due) {
    if (stillWanted(db, row)) {
      const message = JSON.parse(row.message) as PushMessage;
      const about = message.tag === TAKE_TAG ? aboutTaskToTake : aboutChore;
      await notifyUser(db, notifier, row.user_id, about(message, row.chore_id));
      sent++;
    }
  }
  return sent;
}

function stillWanted(db: Db, row: PendingRow): boolean {
  const chore = db.prepare("SELECT archived FROM chores WHERE id = ?").get(row.chore_id) as
    | { archived: number }
    | undefined;
  if (!chore || chore.archived) return false;
  const doneSince = db
    .prepare("SELECT 1 FROM completions WHERE chore_id = ? AND done_at >= ? LIMIT 1")
    .get(row.chore_id, row.created_at);
  if (doneSince) return false;
  // Neither who has it nor what it waits for needs the family's timezone here.
  const now = getChore(db, row.chore_id, "UTC", null);
  if (now.waitsFor.some((w) => w.holding)) return false;
  // "Nobody has it yet" must still be true.
  return (JSON.parse(row.message) as PushMessage).tag !== TAKE_TAG || isUnowned(now);
}

/** Checks for due re-sends on every tick, which covers any a restart interrupted. */
export function laterJob(db: Db, notifier: Notifier): Job {
  return {
    name: "push-later",
    due: () => true,
    run: async (ctx) => {
      await sendDueLater(db, notifier, ctx.now);
    },
  };
}
