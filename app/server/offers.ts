// Offers to make a plan for an event on the calendar (issue 206). offerJob.ts
// finds the events. This file keeps them, and works out who sees which.
//
// `event_offers` holds no titles. Every read joins the rows to the calendar as it
// is now, so a deleted event takes its offer away at once, a moved one shows its
// new day, and one that turned private is gone.

import { guardWrite, scanForNeverStore } from "../shared/neverStore.ts";
import { moveDraft, OFFER_WEEKS, OFFERS_SHOWN, offerUntil } from "../shared/offers.ts";
import { daysFrom, planDates } from "../shared/plans.ts";
import { sameTask } from "../shared/sameTitle.ts";
import type { OfferMode } from "../shared/settings.ts";
import {
  OFFER_KINDS,
  type OfferKind,
  type Plan,
  type PlanDraft,
  type PlanOffer,
  type User,
} from "../shared/types.ts";
import { type Calendar, calendarProblem, type YearAhead } from "./calendar.ts";
import { localDate } from "./dates.ts";
import { type Db, transaction } from "./db.ts";
import { type Placed, place } from "./findEvents.ts";
import { getPlan, listPlans, updatePlan } from "./plans.ts";
import {
  type Actor,
  inBatch,
  listUsers,
  NotFoundError,
  recordChange,
  resolveSettings,
} from "./repo.ts";

/** An offer that can't be answered, because it already was. */
export class OfferError extends Error {
  override name = "OfferError";
}

/**
 * Further apart than this and it is the event's next time round, such as next
 * year's birthday. Closer and the event moved.
 */
const NEXT_ROUND_DAYS = 180;

/**
 * How long a row outlives its event. "The first Saturday in June" can fall 371 days
 * apart, so next year's can be a few days beyond the year the calendar is read for.
 */
const KEEP_DAYS = 14;

/** Changes the daily job makes on its own. */
export const CODY: Actor = { userId: null, via: "cody" };

export interface CalendarDeps {
  db: Db;
  timezone: string;
  calendar: Calendar;
}

// ---------------------------------------------------------------- rows

export interface OfferRow {
  id: number;
  eventId: string;
  /** "none" for an event that needs no plan. */
  kind: OfferKind | "none";
  /** The event's first day. With a plan, the day the plan knows about. */
  eventOn: string;
  planId: number | null;
  draft: PlanDraft | null;
  draftTries: number;
}

type Row = Record<string, unknown>;

export function listOfferRows(db: Db): OfferRow[] {
  return (db.prepare("SELECT * FROM event_offers ORDER BY event_on, id").all() as Row[]).map(
    (r) => ({
      id: r.id as number,
      eventId: r.event_id as string,
      kind: r.kind as OfferRow["kind"],
      eventOn: r.event_on as string,
      planId: (r.plan_id as number | null) ?? null,
      draft: r.draft === null ? null : (JSON.parse(r.draft as string) as PlanDraft),
      draftTries: r.draft_tries as number,
    }),
  );
}

// ---------------------------------------------------------------- the calendar

/** The days each event falls on, soonest first, by its ID. */
export type EventDays = ReadonlyMap<string, Placed[]>;

/** Every event that could have an offer. Holiday labels can't. */
export function eventDays(year: YearAhead, timezone: string): EventDays {
  const byId = new Map<string, Placed[]>();
  for (const event of year.events) {
    if (event.holiday) continue;
    const placed = place(event, timezone);
    const days = byId.get(event.eventId);
    if (days) days.push(placed);
    else byId.set(event.eventId, [placed]);
  }
  return byId;
}

/**
 * Where a row's event is now. Null when it left the calendar. `nextRound` when
 * the one it was about is over or gone, and this is the next.
 */
function follow(
  row: Pick<OfferRow, "eventId" | "eventOn">,
  events: EventDays,
  today: string,
): { at: Placed; nextRound: boolean } | null {
  const away = (p: Placed) => Math.abs(daysFrom(row.eventOn, p.first));
  const [at] = [...(events.get(row.eventId) ?? [])].sort((a, b) => away(a) - away(b));
  if (!at) return null;
  // A one-off can move by any distance, until it is over.
  const canRepeat = at.event.seriesId !== null || row.eventOn < today;
  return { at, nextRound: canRepeat && away(at) > NEXT_ROUND_DAYS };
}

const oneDay = (ymd: string) => planDates({ eventOn: ymd, endsOn: ymd });

/**
 * Bring every row in line with the calendar. An event that left or is over takes
 * its row with it. One that moved keeps its answers. One that comes round again
 * is offered afresh, with the kind it had.
 */
export function followCalendar(db: Db, events: EventDays, today: string): void {
  const ahead = new Map(listPlans(db).map((p) => [p.id, p.endsOn >= today]));
  inBatch(db, () => {
    for (const row of listOfferRows(db)) {
      const now = follow(row, events, today);
      const offered = row.kind !== "none" && row.planId === null;
      const record = (action: string, summary: string) =>
        recordChange(db, CODY, { entity: "event_offer", entityId: row.id, action, summary });
      if (!now) {
        // The event may come back while its plan is ahead. It never gets a second one.
        if (row.planId !== null && ahead.get(row.planId)) continue;
        if (row.eventOn <= today && daysFrom(row.eventOn, today) <= KEEP_DAYS) {
          db.prepare("UPDATE event_offers SET draft = NULL WHERE id = ?").run(row.id);
          continue;
        }
        db.prepare("DELETE FROM event_offers WHERE id = ?").run(row.id);
        if (offered && row.eventOn > today) {
          record(
            "drop",
            `Dropped a plan offer, because its event on ${oneDay(row.eventOn)} is gone`,
          );
        }
      } else if (now.nextRound) {
        db.prepare(
          "UPDATE event_offers SET event_on = ?, plan_id = NULL, draft = NULL, draft_tries = 0 WHERE id = ?",
        ).run(now.at.first, row.id);
        db.prepare("DELETE FROM event_offer_people WHERE offer_id = ?").run(row.id);
        if (row.kind !== "none") {
          record("again", `Looking ahead to an event that comes round on ${oneDay(now.at.first)}`);
        }
      } else if (row.planId === null && now.at.first !== row.eventOn) {
        db.prepare("UPDATE event_offers SET event_on = ? WHERE id = ?").run(now.at.first, row.id);
        if (offered) {
          record("move", `Moved a plan offer, because its event moved to ${oneDay(now.at.first)}`);
        }
      }
    }
  });
}

/** Keep what each new event turned out to be. Never its title. */
export function saveKinds(
  db: Db,
  found: ReadonlyArray<Pick<OfferRow, "eventId" | "kind" | "eventOn">>,
): void {
  if (found.length === 0) return;
  transaction(db, () => {
    const insert = db.prepare(
      `INSERT INTO event_offers (event_id, kind, event_on, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (event_id) DO NOTHING`,
    );
    const at = new Date().toISOString();
    for (const { eventId, kind, eventOn } of found) insert.run(eventId, kind, eventOn, at);
    const useful = found.filter((f) => f.kind !== "none").length;
    recordChange(db, CODY, {
      entity: "event_offer",
      entityId: null,
      action: "look",
      summary: `Looked at ${found.length} new ${found.length === 1 ? "event" : "events"} on the calendar. ${useful === 0 ? "None need" : useful === 1 ? "1 needs" : `${useful} need`} getting ready for`,
    });
  });
}

// ---------------------------------------------------------------- who sees what

export interface OfferChoices {
  mode: OfferMode;
  weeks: Record<OfferKind, number>;
}

/** One person's settings for offers. */
export function offerChoices(db: Db, userId: number): OfferChoices {
  const value = new Map(resolveSettings(db, userId).map((s) => [s.key, s.effective]));
  const weeks = OFFER_KINDS.map((kind) => [kind, Number(value.get(OFFER_WEEKS[kind]))] as const);
  return {
    mode: value.get("planOffers") as OfferMode,
    weeks: Object.fromEntries(weeks) as Record<OfferKind, number>,
  };
}

const overlap = (a: { eventOn: string; endsOn: string }, at: Placed) =>
  a.eventOn <= at.last && at.first <= a.endsOn;

/** Whether someone already planned for this by hand, under its name or as the same kind of event. */
function isPlanned(plans: readonly Plan[], kind: OfferKind, at: Placed): boolean {
  return plans.some(
    (p) =>
      overlap(p, at) && (p.kind === kind || sameTask(p.title) === sameTask(at.event.title.trim())),
  );
}

interface Waiting {
  row: OfferRow & { kind: OfferKind };
  at: Placed;
  /** Other events with the same title and days, such as each person's own copy. */
  twins: number[];
}

interface PersonRow {
  offerId: number;
  hiddenAt: string | null;
  toldOn: string | null;
}

function personRows(db: Db, userId: number): PersonRow[] {
  const rows = db
    .prepare("SELECT * FROM event_offer_people WHERE user_id = ?")
    .all(userId) as Row[];
  return rows.map((r) => ({
    offerId: r.offer_id as number,
    hiddenAt: (r.hidden_at as string | null) ?? null,
    toldOn: (r.told_on as string | null) ?? null,
  }));
}

/** The rows that could be offered to this person today, before the calendar is read. */
function openRows(db: Db, userId: number, today: string): Waiting["row"][] {
  const { mode, weeks } = offerChoices(db, userId);
  if (mode === "ask") return [];
  const hidden = new Set(
    personRows(db, userId)
      .filter((p) => p.hiddenAt !== null)
      .map((p) => p.offerId),
  );
  return listOfferRows(db).filter(
    (row): row is Waiting["row"] =>
      row.kind !== "none" &&
      row.planId === null &&
      !hidden.has(row.id) &&
      row.eventOn <= offerUntil(today, weeks[row.kind]),
  );
}

/**
 * The offers on one person's Summary page, soonest first. It is never a pile:
 * `OFFERS_SHOWN` at most, and one they said no to today still takes its place, so
 * the next one waits until tomorrow.
 */
export function offersShown(
  db: Db,
  userId: number,
  events: EventDays,
  timezone: string,
  now: Date,
): Waiting[] {
  const today = localDate(now, timezone);
  const { weeks } = offerChoices(db, userId);
  const plans = listPlans(db);
  const found: Waiting[] = [];
  const inOrder = openRows(db, userId, today)
    .flatMap((row) => {
      const where = follow(row, events, today);
      return where && !where.nextRound ? [{ row, at: where.at }] : [];
    })
    .sort((a, b) => a.at.first.localeCompare(b.at.first) || a.row.id - b.row.id);
  for (const { row, at } of inOrder) {
    if (at.first <= today || at.first > offerUntil(today, weeks[row.kind])) continue;
    if (isPlanned(plans, row.kind, at)) continue;
    // Renamed since Cody looked at it. A brief or a draft with it would be refused.
    if (scanForNeverStore(at.event.title).length > 0) continue;
    const twin = found.find(
      (f) =>
        sameTask(f.at.event.title) === sameTask(at.event.title) &&
        overlap({ eventOn: f.at.first, endsOn: f.at.last }, at),
    );
    if (twin) twin.twins.push(row.id);
    else found.push({ row, at, twins: [] });
  }
  // Twins are hidden together, at one moment, so they count once.
  const saidNo = new Set(
    personRows(db, userId).flatMap((p) =>
      p.hiddenAt !== null && localDate(new Date(p.hiddenAt), timezone) === today
        ? [p.hiddenAt]
        : [],
    ),
  );
  return found.slice(0, Math.max(0, OFFERS_SHOWN - saidNo.size));
}

function toOffer({ row, at }: Waiting): PlanOffer {
  return {
    id: row.id,
    title: at.event.title.trim(),
    kind: row.kind,
    eventOn: at.first,
    endsOn: at.last,
    draft: row.draft && moveDraft(row.draft, at.first, at.last),
  };
}

/** The same, read from the calendar now. The calendar isn't read when no row could show. */
async function waitingFor(deps: CalendarDeps, userId: number, now: Date): Promise<Waiting[]> {
  const { db, timezone, calendar } = deps;
  if (openRows(db, userId, localDate(now, timezone)).length === 0) return [];
  const events = eventDays(await calendar.yearAhead(now), timezone);
  return offersShown(db, userId, events, timezone, now);
}

/** One person's offers, for Summary. None while Google can't answer. */
export async function offersFor(
  deps: CalendarDeps,
  userId: number,
  now = new Date(),
): Promise<PlanOffer[]> {
  try {
    return (await waitingFor(deps, userId, now)).map(toOffer);
  } catch (error) {
    if (calendarProblem(error) === null) throw error;
    return [];
  }
}

// ---------------------------------------------------------------- answers

/** One offer's row. History names its event by the day, because the title never goes there. */
function offerOn(db: Db, id: number): OfferRow {
  const row = listOfferRows(db).find((r) => r.id === id && r.kind !== "none");
  if (!row) throw new NotFoundError("That offer isn't here any more.");
  return row;
}

/**
 * "Not this one". It hides the offer, and any copy of the same event, for this
 * person alone. Once nobody is left who could want it, its draft goes.
 */
export async function hideOffer(
  deps: CalendarDeps,
  actor: Actor & { userId: number },
  id: number,
  now = new Date(),
): Promise<void> {
  const { db } = deps;
  const { eventOn } = offerOn(db, id);
  const shown = await waitingFor(deps, actor.userId, now).catch((error) => {
    // The answer still counts. A copy of the event may show up later.
    console.error("Couldn't read the calendar to hide an offer:", error);
    return [];
  });
  const ids = [id, ...(shown.find((w) => w.row.id === id)?.twins ?? [])];
  transaction(db, () => {
    const hide = db.prepare(
      `INSERT INTO event_offer_people (offer_id, user_id, hidden_at)
       SELECT id, ?, ? FROM event_offers WHERE id = ?
       ON CONFLICT (offer_id, user_id) DO UPDATE SET hidden_at = excluded.hidden_at`,
    );
    for (const offerId of ids) hide.run(actor.userId, now.toISOString(), offerId);
    recordChange(
      db,
      actor,
      {
        entity: "event_offer",
        entityId: id,
        action: "hide",
        summary: `Said no to a plan for an event on ${oneDay(eventOn)}`,
      },
      null,
      { userId: actor.userId, ids },
    );
    dropUnwantedDrafts(db);
  });
}

/** Show offers again that someone hid. Used by undo. */
export function showOffers(db: Db, actor: Actor, id: number, hidden: unknown): void {
  const { userId, ids } = hidden as { userId: number; ids: number[] };
  const { eventOn } = offerOn(db, id);
  transaction(db, () => {
    const show = db.prepare(
      "UPDATE event_offer_people SET hidden_at = NULL WHERE user_id = ? AND offer_id = ?",
    );
    for (const offerId of ids) show.run(userId, offerId);
    recordChange(db, actor, {
      entity: "event_offer",
      entityId: id,
      action: "show",
      summary: `Brought back the offer for an event on ${oneDay(eventOn)}`,
    });
  });
}

/** Delete each draft that nobody who still gets offers can open. */
export function dropUnwantedDrafts(db: Db): void {
  const people = listUsers(db).filter((u) => offerChoices(db, u.id).mode !== "ask");
  const hidden = people.map(
    (u) =>
      new Set(
        personRows(db, u.id)
          .filter((p) => p.hiddenAt !== null)
          .map((p) => p.offerId),
      ),
  );
  for (const row of listOfferRows(db)) {
    if (row.draft === null || hidden.some((ids) => !ids.has(row.id))) continue;
    db.prepare("UPDATE event_offers SET draft = NULL WHERE id = ?").run(row.id);
  }
}

/**
 * "Make a plan" settles the offer for everyone. Call it in the same batch as the
 * plan's own save, so a second plan for one event saves nothing at all.
 */
export function settleOffer(
  db: Db,
  actor: Actor,
  offer: { id: number; eventOn: string },
  plan: Plan,
): void {
  const row = listOfferRows(db).find((r) => r.id === offer.id);
  // The event left the calendar while the list was open. The plan stands.
  if (!row) return;
  if (row.planId !== null) {
    throw new OfferError("Someone already made a plan for this. It's on the Plans tab.");
  }
  db.prepare("UPDATE event_offers SET plan_id = ?, event_on = ?, draft = NULL WHERE id = ?").run(
    plan.id,
    offer.eventOn,
    row.id,
  );
  recordChange(db, actor, {
    entity: "event_offer",
    entityId: row.id,
    action: "plan",
    summary: `Made ${plan.title} from Cody's offer`,
  });
}

// ---------------------------------------------------------------- drafts

/** Count a try before it starts, so a draft that keeps failing stops costing money. */
export function countDraftTry(db: Db, id: number): void {
  db.prepare("UPDATE event_offers SET draft_tries = draft_tries + 1 WHERE id = ?").run(id);
}

/**
 * Keep a draft Cody wrote ahead of time. It is text about the family, so it
 * passes the guard like any other. An offer answered meanwhile keeps none.
 */
export function saveDraft(db: Db, id: number, draft: PlanDraft): void {
  guardWrite(draft.title, draft.note, ...draft.tasks.flatMap((t) => [t.title, ...t.steps]));
  transaction(db, () => {
    const saved = db
      .prepare("UPDATE event_offers SET draft = ? WHERE id = ? AND plan_id IS NULL")
      .run(JSON.stringify(draft), id);
    if (Number(saved.changes) === 0) return;
    recordChange(db, CODY, {
      entity: "event_offer",
      entityId: id,
      action: "draft",
      summary: `Wrote a list ahead of time for an event on ${oneDay(offerOn(db, id).eventOn)}`,
    });
  });
}

/** One of this person's offers, as they see it. Throws when it isn't one of theirs. */
export async function getOffer(
  deps: CalendarDeps,
  userId: number,
  id: number,
  now = new Date(),
): Promise<PlanOffer> {
  const found = (await waitingFor(deps, userId, now)).find((w) => w.row.id === id);
  if (!found) throw new NotFoundError("That offer isn't here any more.");
  return toOffer(found);
}

// ---------------------------------------------------------------- the morning brief

/**
 * The offers a person's next morning brief names: the ones on their Summary that
 * no brief named before today. `told` marks them, in the save of that brief.
 */
export async function offersToTell(
  deps: CalendarDeps,
  userId: number,
  now: Date,
): Promise<{ offers: PlanOffer[]; told: () => void }> {
  const today = localDate(now, deps.timezone);
  const before = new Set(
    personRows(deps.db, userId)
      .filter((p) => p.toldOn !== null && p.toldOn !== today)
      .map((p) => p.offerId),
  );
  const fresh = (await offersFor(deps, userId, now)).filter((o) => !before.has(o.id));
  return {
    offers: fresh,
    told: () => {
      const mark = deps.db.prepare(
        `INSERT INTO event_offer_people (offer_id, user_id, told_on)
         SELECT id, ?, ? FROM event_offers WHERE id = ?
         ON CONFLICT (offer_id, user_id) DO UPDATE SET told_on = excluded.told_on`,
      );
      for (const offer of fresh) mark.run(userId, today, offer.id);
    },
  };
}

// ---------------------------------------------------------------- an event that moved

/**
 * The day a plan's event has moved to on the calendar. Null when it hasn't moved,
 * when the plan is there already, and when the plan came from no event.
 */
export async function movedTo(
  deps: CalendarDeps,
  planId: number,
  now = new Date(),
): Promise<string | null> {
  const { db, timezone, calendar } = deps;
  const plan = getPlan(db, planId);
  const row = listOfferRows(db).find((r) => r.planId === planId);
  if (!row || plan.closedAt !== null) return null;
  const today = localDate(now, timezone);
  let where: ReturnType<typeof follow>;
  try {
    where = follow(row, eventDays(await calendar.yearAhead(now), timezone), today);
  } catch (error) {
    if (calendarProblem(error) === null) throw error;
    return null;
  }
  if (!where || where.nextRound) return null;
  const { first } = where.at;
  return first === row.eventOn || first === plan.eventOn || first < today ? null : first;
}

/** A person moved the plan to the event's new day, or left it. Either way Cody stops asking. */
export function answerMove(
  db: Db,
  actor: Actor,
  timezone: string,
  planId: number,
  eventOn: string,
  move: boolean,
): Plan {
  return inBatch(db, () => {
    const before = getPlan(db, planId);
    const plan = move ? updatePlan(db, actor, timezone, planId, { eventOn }) : before;
    const { changes } = db
      .prepare("UPDATE event_offers SET event_on = ? WHERE plan_id = ?")
      .run(eventOn, planId);
    if (!move && Number(changes) > 0) {
      recordChange(db, actor, {
        entity: "event_offer",
        entityId: listOfferRows(db).find((r) => r.planId === planId)?.id ?? null,
        action: "stay",
        summary: `Left ${before.title} on its day, though its event moved to ${oneDay(eventOn)}`,
      });
    }
    return plan;
  });
}
