// Find events by title, up to a year ahead, and answer short (issue 205).
//
// The server reads a year from Google, which costs no tokens. Only what this
// returns reaches the model, so the answer has a hard limit on its size.
// Busy-only and private events are gone before the search starts.

import type { Calendar, UpcomingEvent } from "./calendar.ts";
import { addDays, localDate, localMidnight } from "./dates.ts";

/** The most events one search returns. */
export const MAX_FOUND = 20;
const TITLE_LENGTH = 80;
const CALENDAR_LENGTH = 40;

export interface Search {
  /** Every word must be in the title. */
  words: string;
  /** YYYY-MM-DD. Today if left out or past. */
  firstDate?: string | undefined;
  /** YYYY-MM-DD, inclusive. 12 months from today if left out or later. */
  lastDate?: string | undefined;
}

// Location, notes and guests stay out: they must not reach the model (issue 77).
export interface FoundEvent {
  title: string;
  /** YYYY-MM-DD, or "2027-06-10 to 2027-06-17" for an event over several days. */
  date: string;
  time: string;
  calendar: string;
  /** Set only on a repeating event. `date` is then its next date. */
  repeats?: true;
}

export interface FoundEvents {
  events: FoundEvent[];
  /** How many more matched. Left out when all of them are here. */
  more?: number;
}

/** Small words a person says and a title may not have, as in "the trip". */
const SMALL_WORDS = new Set(
  "a an and at for from in is my of on our the to when with your".split(" "),
);

/** Lower case words without accents or a possessive "s". */
function wordsOf(text: string): string[] {
  return (
    text
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/['’]s\b/g, "")
      .replace(/['’]/g, "")
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

/** "trips" looks for "trip", which also finds "trips". "Class" stays as it is. */
function singular(word: string): string {
  return word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word;
}

/** The start of words, so "trip" finds "Trips" and never "Strip the beds". */
function matcher(search: string): (title: string) => boolean {
  const all = wordsOf(search);
  const useful = all.filter((w) => !SMALL_WORDS.has(w));
  const wanted = (useful.length > 0 ? useful : all).map(singular);
  if (wanted.length === 0) return () => false;
  return (title) => {
    const words = wordsOf(title);
    return wanted.every((w) => words.some((t) => t.startsWith(w)));
  };
}

export function shorten(text: string, length: number): string {
  const letters = [...text.replace(/\s+/g, " ").trim()];
  return letters.length > length ? `${letters.slice(0, length - 3).join("")}...` : letters.join("");
}

/** An event with the family days it starts and ends on. */
export interface Placed {
  event: UpcomingEvent;
  first: string;
  last: string;
  endsAt: number;
}

/** By family day, then all-day events, then by start time. */
function soonest(a: Placed, b: Placed): number {
  if (a.first !== b.first) return a.first < b.first ? -1 : 1;
  if (a.event.allDay !== b.event.allDay) return a.event.allDay ? -1 : 1;
  return Date.parse(a.event.start) - Date.parse(b.event.start);
}

/** The family days an event falls on. */
export function place(event: UpcomingEvent, timezone: string): Placed {
  if (event.allDay) {
    // Google's end date is the day after the last day.
    const last = addDays(event.end, -1);
    return {
      event,
      first: event.start,
      last: last < event.start ? event.start : last,
      endsAt: localMidnight(event.end, timezone).getTime(),
    };
  }
  const first = localDate(new Date(event.start), timezone);
  const endsAt = Date.parse(event.end);
  // An event that ends at midnight belongs to the day before.
  const last = localDate(new Date(Math.max(Date.parse(event.start), endsAt - 1)), timezone);
  return { event, first, last, endsAt };
}

/**
 * The events whose title holds every word, soonest first. With no match, one
 * line that says so and how far it looked.
 */
export async function findEvents(
  calendar: Calendar,
  timezone: string,
  search: Search,
  now = new Date(),
): Promise<FoundEvents | string> {
  const year = await calendar.yearAhead(now);
  const from = search.firstDate && search.firstDate > year.from ? search.firstDate : year.from;
  const to = search.lastDate && search.lastDate < year.to ? search.lastDate : year.to;
  if (from > to) {
    return `Nothing to search. Events can be found from ${year.from} to ${year.to}, and the first date must come before the last.`;
  }

  const matches = matcher(search.words);
  const placed = year.events
    .filter((e) => matches(e.title))
    .map((e) => place(e, timezone))
    .filter((p) => p.first <= to && p.last >= from)
    .sort(soonest);

  // One entry per series: the next occurrence, not the one that ended earlier
  // today, unless that is the only one.
  const bySeries = new Map<string, Placed>();
  const found = placed.filter((p) => {
    const { seriesId } = p.event;
    if (seriesId === null) return true;
    const kept = bySeries.get(seriesId);
    if (!kept || (kept.endsAt <= now.getTime() && p.endsAt > now.getTime())) {
      bySeries.set(seriesId, p);
    }
    return false;
  });
  found.push(...bySeries.values());
  found.sort(soonest);

  if (found.length === 0) {
    return `No event title matches "${shorten(search.words, TITLE_LENGTH)}" from ${from} to ${to}. Busy and private events can't be searched.`;
  }
  const events = found.slice(0, MAX_FOUND).map(
    ({ event, first, last }): FoundEvent => ({
      title: shorten(event.title, TITLE_LENGTH),
      date: first === last ? first : `${first} to ${last}`,
      time: event.time,
      calendar: shorten(event.calendar, CALENDAR_LENGTH),
      ...(event.seriesId === null ? {} : { repeats: true as const }),
    }),
  );
  return found.length > MAX_FOUND ? { events, more: found.length - MAX_FOUND } : { events };
}
