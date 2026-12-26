// The daily look at the calendar for events to get ready for (issue 206).
//
// Code drops everything it can before any model sees a title. What is left goes
// to one small call with no tools (agent/sortEvents.ts), and each event goes only
// once. Then Cody writes a list ahead of time for whoever chose that.

import { scanForNeverStore } from "../shared/neverStore.ts";
import { offerUntil } from "../shared/offers.ts";
import { daysFrom } from "../shared/plans.ts";
import type { PlanDraft, PlanOffer, User } from "../shared/types.ts";
import type { ChatDeps } from "./agent/chat.ts";
import { draftPlan } from "./agent/draftPlan.ts";
import { SORT_MAX_EVENTS, sortEvents } from "./agent/sortEvents.ts";
import { briefWhen } from "./briefForms.ts";
import { calendarProblem } from "./calendar.ts";
import { localDate } from "./dates.ts";
import type { Placed } from "./findEvents.ts";
import {
  countDraftTry,
  dropUnwantedDrafts,
  type EventDays,
  eventDays,
  followCalendar,
  listOfferRows,
  offerChoices,
  offersShown,
  saveDraft,
  saveKinds,
} from "./offers.ts";
import { listUsers } from "./repo.ts";
import { daily, type Job } from "./scheduler.ts";

/** Events closer together than this repeat more than once a year. */
const ONCE_A_YEAR_DAYS = 300;
/** Lists Cody writes ahead of time in one day, and tries at one list. Both bound the spend. */
export const DRAFTS_A_DAY = 2;
export const DRAFT_TRIES = 3;

export type OfferJobDeps = Pick<ChatDeps, "db" | "config" | "calendar" | "queryFn">;

interface NewEvent {
  eventId: string;
  at: Placed;
  /** Dropped with no AI. It repeats too often, or its title looks like a secret. */
  skip: boolean;
}

/** Events nobody looked at yet that start by `until`, soonest first. */
function newEvents(db: OfferJobDeps["db"], events: EventDays, today: string, until: string) {
  const known = new Set(listOfferRows(db).map((r) => r.eventId));
  const found: NewEvent[] = [];
  for (const [eventId, days] of events) {
    const at = days.find((d) => d.first > today);
    if (known.has(eventId) || !at || at.first > until) continue;
    const often = days.some((d, i) => {
      const next = days[i + 1];
      return next !== undefined && daysFrom(d.first, next.first) < ONCE_A_YEAR_DAYS;
    });
    found.push({ eventId, at, skip: often || scanForNeverStore(at.event.title).length > 0 });
  }
  return found.sort((a, b) => a.at.first.localeCompare(b.at.first));
}

async function sortNew(deps: OfferJobDeps, events: EventDays, today: string): Promise<void> {
  const { db } = deps;
  const people = listUsers(db).map((u) => offerChoices(db, u.id));
  const weeks = people.flatMap((p) => (p.mode === "ask" ? [] : Object.values(p.weeks)));
  if (weeks.length === 0) return;
  const found = newEvents(db, events, today, offerUntil(today, Math.max(...weeks)));
  // A weekly event is kept as "none". Near its end only one is left, and it would
  // look like an event that happens once.
  const skipped = found.filter((f) => f.skip);
  const toSort = found.filter((f) => !f.skip).slice(0, SORT_MAX_EVENTS);
  const kinds =
    toSort.length === 0
      ? []
      : await sortEvents(
          deps,
          toSort.map(({ at }) => ({
            title: at.event.title,
            days: daysFrom(at.first, at.last) + 1,
          })),
        );
  saveKinds(db, [
    ...skipped.map(({ eventId, at }) => ({ eventId, kind: "none" as const, eventOn: at.first })),
    ...toSort.map(({ eventId, at }, i) => ({
      eventId,
      kind: kinds[i] ?? ("none" as const),
      eventOn: at.first,
    })),
  ]);
}

/** Cody writes the list for an offer. `me` is who tapped "Make a plan", or null for the daily job. */
export async function draftOffer(
  deps: OfferJobDeps,
  me: User | null,
  offer: Pick<PlanOffer, "title" | "kind" | "eventOn" | "endsOn">,
): Promise<PlanDraft> {
  const { title, kind, eventOn, endsOn } = offer;
  const draft = await draftPlan(deps, me, {
    text: `${title}\n\nWhat kind of event it is: ${kind}.`,
    eventOn,
    endsOn,
  });
  return { ...draft, kind };
}

/** A list ahead of time, for the offers people who chose "Draft a plan" see. One for each event. */
async function draftAhead(deps: OfferJobDeps, events: EventDays, now: Date): Promise<void> {
  const { db, config } = deps;
  dropUnwantedDrafts(db);
  const wanted = new Map(
    listUsers(db)
      .filter((u) => offerChoices(db, u.id).mode === "draft")
      .flatMap((u) => offersShown(db, u.id, events, config.timezone, now))
      .filter(({ row }) => row.draft === null && row.draftTries < DRAFT_TRIES)
      .map((w) => [w.row.id, w] as const),
  );
  for (const { row, at } of [...wanted.values()].slice(0, DRAFTS_A_DAY)) {
    countDraftTry(db, row.id);
    try {
      const draft = await draftOffer(deps, null, {
        title: at.event.title.trim(),
        kind: row.kind,
        eventOn: at.first,
        endsOn: at.last,
      });
      saveDraft(db, row.id, draft);
    } catch (error) {
      // The offer stands without it. "Make a plan" then writes one.
      console.error("Couldn't write a plan ahead of time:", error);
    }
  }
}

/** One day's look. Throws when Google or Anthropic can't answer, and the next day tries again. */
export async function lookForEvents(deps: OfferJobDeps, now = new Date()): Promise<void> {
  const { db, config, calendar } = deps;
  let events: EventDays;
  try {
    events = eventDays(await calendar.yearAhead(now), config.timezone);
  } catch (error) {
    // Nobody has set up Google yet, so there is nothing to look at.
    if (calendarProblem(error) === "not-connected") return;
    throw error;
  }
  const today = localDate(now, config.timezone);
  followCalendar(db, events, today);
  if (!config.anthropicApiKey) return;
  // A day without new offers still drafts the ones already found.
  let failed: unknown = null;
  await sortNew(deps, events, today).catch((error) => {
    failed = error;
  });
  await draftAhead(deps, events, now);
  if (failed) throw failed;
}

/** 5 a.m., or an hour before the earliest morning brief if that is sooner. */
export function lookTime(db: OfferJobDeps["db"]): string {
  const minutes = listUsers(db).flatMap((u) => {
    const { timeOn } = briefWhen(db, u.id, "morning");
    const times = [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) => timeOn(weekday) ?? []);
    return times.map((time) => {
      const [h, m] = time.split(":").map(Number) as [number, number];
      return Math.max(0, h * 60 + m - 60);
    });
  });
  const at = Math.min(5 * 60, ...minutes);
  return `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
}

export function offerJob(deps: OfferJobDeps): Job {
  return daily(
    "plan-offers",
    () => lookTime(deps.db),
    (ctx) => lookForEvents(deps, ctx.now),
  );
}
