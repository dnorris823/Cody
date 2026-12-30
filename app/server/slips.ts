// Chores that keep slipping, and the question Cody asks about them on Sunday
// (docs/redesign/PLAN.md). Nothing counts slips as they happen. They come from the lists
// Cody kept for past evenings, so undo and a late tick are always right.

import { isMinimum } from "../shared/tags.ts";
import { isFinished, isTask } from "../shared/tasks.ts";
import { NEVER_PICKED_DAYS, SLIPS_MAX } from "../shared/tonight.ts";
import {
  type Chore,
  EVERY_DAYS_MAX,
  type Handoff,
  type SlipAnswer,
  type SlipAsk,
} from "../shared/types.ts";
import { daysBetween, intervalDays, localDate } from "./dates.ts";
import type { Db } from "./db.ts";
import { askHandoff } from "./handoffs.ts";
import {
  type Actor,
  archiveChore,
  getChore,
  listChores,
  recordChange,
  updateChore,
  userName,
  withUndo,
} from "./repo.ts";
import { changeForAll } from "./together.ts";

/** An answer that doesn't fit, such as one about somebody else's chore. */
export class SlipError extends Error {
  override name = "SlipError";
}

type Row = Record<string, unknown>;

/** From one day up to and with another. */
interface Days {
  from: string;
  to: string;
}

/** The evenings a chore was with someone else, or was waiting for them to answer. */
function handedDays(db: Db, timezone: string): Map<number, Days[]> {
  const day = (iso: string) => localDate(new Date(iso), timezone);
  const out = new Map<number, Days[]>();
  const rows = db.prepare("SELECT chore_id, asked_at, closed_at FROM handoffs").all() as Row[];
  for (const row of rows) {
    const id = row.chore_id as number;
    const from = day(row.asked_at as string);
    // One that ended during an evening left the chore with its own person that night.
    const to = row.closed_at === null ? "9999-12-31" : day(row.closed_at as string);
    if (to > from) out.set(id, [...(out.get(id) ?? []), { from, to }]);
  }
  return out;
}

interface OnList {
  userId: number;
  date: string;
  how: "picked" | "added" | "put_off";
}

/** Daily chores, minimum chores and anything with a due day never leave the nightly list. */
function canLeave(chore: Chore): boolean {
  return chore.cadence !== "daily" && !isMinimum(chore) && !(isTask(chore) && chore.dueOn !== null);
}

/**
 * What Cody asks about on Sunday, for every chore in `chores`.
 *
 * An evening is a slip when Cody picked the chore for it and nobody did it, or when its
 * person said not tonight. It starts again once the chore is done, and once someone
 * answered. An evening when somebody else had the chore, when it waited for another one, or
 * when the house was paused doesn't count. One that was due and never picked is asked about after two weeks.
 */
export function slipAsks(
  db: Db,
  timezone: string,
  chores: readonly Chore[],
  at = new Date(),
): SlipAsk[] {
  const today = localDate(at, timezone);
  const lists = new Map<number, OnList[]>();
  for (const row of db
    .prepare("SELECT chore_id, user_id, date, how FROM evening_chores")
    .all() as Row[]) {
    const id = row.chore_id as number;
    const on = { userId: row.user_id, date: row.date, how: row.how } as OnList;
    lists.set(id, [...(lists.get(id) ?? []), on]);
  }
  const first = new Map(
    (
      db
        .prepare(
          "SELECT user_id, MIN(date) AS date FROM evenings WHERE picked = 1 GROUP BY user_id",
        )
        .all() as Row[]
    ).map((r) => [r.user_id as number, r.date as string]),
  );
  // Before anyone had a list, nothing could be on it or miss it.
  if (first.size === 0) return [];
  const answered = new Map(
    (
      db
        .prepare("SELECT chore_id, MAX(answered_on) AS day FROM slip_answers GROUP BY chore_id")
        .all() as Row[]
    ).map((r) => [r.chore_id as number, r.day as string]),
  );
  const handed = handedDays(db, timezone);

  const asks: SlipAsk[] = [];
  for (const chore of chores) {
    const since = chore.movedFrom ?? chore.points.dueOn;
    // While somebody else has it, or was asked to, there is nothing to ask its owner.
    if (chore.waiting || chore.handoff || chore.closed || isFinished(chore)) continue;
    if (since === null || since > today) continue;
    const lastDone =
      chore.lastDoneAt === null ? "" : localDate(new Date(chore.lastDoneAt), timezone);
    const from = [lastDone, answered.get(chore.id) ?? ""].sort().at(-1) as string;
    const evenings = (lists.get(chore.id) ?? []).filter((e) => e.date > from);
    const whoId = chore.effectiveAssigneeId;
    const ask = { choreId: chore.id, whoId, since };

    const elsewhere = (date: string) =>
      (handed.get(chore.id) ?? []).some((d) => d.from <= date && date < d.to) ||
      [...(chore.waited ?? []), ...(chore.paused ?? [])].some(
        ([start, until]) => start <= date && date < until,
      );
    const slips = evenings.filter(
      (e) =>
        e.userId === whoId &&
        (e.how === "put_off" || (e.how === "picked" && e.date < today)) &&
        !elsewhere(e.date),
    ).length;
    if (canLeave(chore) && slips >= SLIPS_MAX) {
      asks.push({ ...ask, why: "slipped" });
      continue;
    }
    if (evenings.length > 0) continue;
    const began = whoId === null ? [...first.values()].sort()[0] : first.get(whoId);
    if (began === undefined) continue;
    const start = [since, began, from].sort().at(-1) as string;
    if (daysBetween(start, today) >= NEVER_PICKED_DAYS) asks.push({ ...ask, why: "never" });
  }
  return asks;
}

/** The chores someone answered about on one day. They are settled for that Sunday. */
export function answeredOn(db: Db, day: string): Set<number> {
  const rows = db
    .prepare("SELECT chore_id FROM slip_answers WHERE answered_on = ?")
    .all(day) as Row[];
  return new Set(rows.map((r) => r.chore_id as number));
}

/** How often a chore comes round after "Do it less often": half as often, up to the limit. */
export function lessOften(chore: Pick<Chore, "cadence" | "everyDays">): number | null {
  const days = intervalDays(chore);
  if (days === null || days >= EVERY_DAYS_MAX) return null;
  return Math.min(EVERY_DAYS_MAX, days * 2);
}

/**
 * Save what a person answered about one of their own chores. The evenings up to now no
 * longer count, so it is back on the list until it slips three more times.
 */
export function answerSlip(
  db: Db,
  actor: Actor,
  timezone: string,
  choreId: number,
  { answer, dueOn, toId }: { answer: SlipAnswer; dueOn?: string; toId?: number },
  at = new Date(),
): { undoId: number | null; handoff: Handoff | null } {
  const ask = slipAsks(db, timezone, listChores(db, timezone, actor.userId, at), at).find(
    (a) => a.choreId === choreId,
  );
  const chore = getChore(db, choreId, timezone, actor.userId, at);
  if (!ask) throw new SlipError(`Cody has no question about "${chore.title}" now.`);
  if (ask.whoId !== null && ask.whoId !== actor.userId) {
    throw new SlipError(`"${chore.title}" is ${userName(db, ask.whoId)}'s to answer.`);
  }
  let handoff: Handoff | null = null;
  const { undoId } = withUndo(db, () => {
    switch (answer) {
      case "keep":
        break;
      case "less": {
        const everyDays = lessOften(chore);
        if (everyDays === null)
          throw new SlipError(`"${chore.title}" can't come round less often.`);
        changeForAll(db, actor, timezone, choreId, { cadence: "every", everyDays });
        break;
      }
      case "date":
        if (!isTask(chore)) throw new SlipError(`"${chore.title}" comes round again by itself.`);
        if (dueOn === undefined || dueOn < localDate(at, timezone)) {
          throw new SlipError("Pick a day from today on.");
        }
        updateChore(db, actor, timezone, choreId, { dueOn });
        break;
      case "ask":
        if (toId === undefined) throw new SlipError("Say who to ask.");
        handoff = askHandoff(db, actor, timezone, choreId, toId);
        break;
      case "drop":
        archiveChore(db, actor, timezone, choreId);
        break;
    }
    const id = Number(
      db
        .prepare(
          "INSERT INTO slip_answers (chore_id, user_id, answered_on, answer) VALUES (?, ?, ?, ?)",
        )
        .run(choreId, actor.userId, localDate(at, timezone), answer).lastInsertRowid,
    );
    recordChange(
      db,
      actor,
      {
        entity: "chore",
        entityId: choreId,
        action: "answer",
        summary:
          answer === "keep"
            ? `${userName(db, actor.userId)} kept "${chore.title}" as it is`
            : `${userName(db, actor.userId)} told Cody what to do with "${chore.title}"`,
      },
      null,
      { answerId: id },
    );
  });
  // Taking back an ask is its own step, on the handoff.
  return { undoId: handoff ? null : undoId, handoff };
}

/** Take back an answer, so the evenings before it count again. Only undo calls this. */
export function takeBackAnswer(db: Db, actor: Actor, choreId: number, answerId: number): void {
  db.prepare("DELETE FROM slip_answers WHERE id = ?").run(answerId);
  recordChange(db, actor, {
    entity: "chore",
    entityId: choreId,
    action: "unanswer",
    summary: "Took back an answer to Cody",
  });
}
