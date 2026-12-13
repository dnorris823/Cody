// Offers to make a plan for an event on the calendar (issue 206): how early each
// kind is offered, and how Cody says it. Nothing here reads the database.

import { addDays } from "./calendarDates.ts";
import { daysFrom } from "./plans.ts";
import type { SettingKey } from "./settings.ts";
import type { OfferKind, PlanDraft, PlanOffer } from "./types.ts";

/** The most offers one person sees at once. The rest wait their turn. */
export const OFFERS_SHOWN = 2;

/** The setting that says how many weeks ahead each kind is offered. */
export const OFFER_WEEKS: Record<OfferKind, SettingKey> = {
  trip: "offerTripWeeks",
  birthday: "offerBirthdayWeeks",
  holiday: "offerHolidayWeeks",
  visitors: "offerVisitorsWeeks",
  school: "offerSchoolWeeks",
};

/** "in 6 weeks", "in 9 days", "tomorrow" or "today". */
export function howSoon(today: string, eventOn: string): string {
  const days = daysFrom(today, eventOn);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return days < 14 ? `in ${days} days` : `in ${Math.round(days / 7)} weeks`;
}

/** One sentence for the morning brief. Null with nothing to offer. */
export function offerSentence(
  offers: ReadonlyArray<Pick<PlanOffer, "title" | "eventOn" | "draft">>,
  today: string,
): string | null {
  if (offers.length === 0) return null;
  const events = offers.map((o) => `${o.title} ${howSoon(today, o.eventOn)}`).join(" and ");
  return offers.every((o) => o.draft !== null)
    ? `Cody has a list ready for you to look at for ${events}.`
    : `Cody can help you get ready for ${events}.`;
}

/**
 * A stored draft on the days the event has now. Its tasks count from the first
 * day, so only those after the last day shift when the event gets longer.
 */
export function moveDraft(draft: PlanDraft, eventOn: string, endsOn: string): PlanDraft {
  const was = draft.eventOn && draft.endsOn ? daysFrom(draft.eventOn, draft.endsOn) : 0;
  const longer = daysFrom(eventOn, endsOn) - was;
  return {
    ...draft,
    eventOn,
    endsOn,
    tasks: draft.tasks.map((task) =>
      task.dueOffset > was ? { ...task, dueOffset: task.dueOffset + longer } : task,
    ),
  };
}

/** The last day an offer can be for, `weeks` ahead of today. */
export const offerUntil = (today: string, weeks: number) => addDays(today, weeks * 7);
