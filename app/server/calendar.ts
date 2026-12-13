// The calendars shared with Cody's Google account, read-only (D19).
//
// Events are fetched from Google and kept in memory for 30 seconds. They are
// never written to the database, so they stay out of the backups: the
// family's calendars live at Google, and Cody only looks.
//
// Google can push changes only to a public address, and Cody has none (D5).
// So the Calendar page asks again every 30 seconds while it is open, and a
// change in Google reaches it within about a minute.
//
// Finding something months away needs a year of events. That read has its own
// cache, kept for 10 minutes, because Cody may look several times in one chat.

import { z } from "zod";
import { addDays, yearAfter } from "../shared/calendarDates.ts";
import type {
  CalendarDay,
  CalendarEvent,
  CalendarEventResponse,
  CalendarInfo,
  CalendarResponse,
} from "../shared/types.ts";
import { localDate } from "./dates.ts";
import { detailsFor, hiddenAs } from "./eventDetails.ts";
import { type Google, GoogleAccessLost, GoogleNotConnected, GoogleUnavailable } from "./google.ts";
import { zonedInstant } from "./schedule.ts";

const API = "https://www.googleapis.com/calendar/v3";
export const CACHE_MS = 30_000;
/** How long Cody reuses the year of events it last read. */
export const YEAR_CACHE_MS = 10 * 60_000;

/**
 * Calendars whose events are labels on the day, not events: Google's public
 * holiday calendars, and any calendar named "No school" in Cody's account.
 */
export function isHolidayCalendar(id: string, name: string): boolean {
  return id.endsWith("#holiday@group.v.calendar.google.com") || /^no school$/i.test(name.trim());
}

const calendarList = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        summary: z.string().optional(),
        summaryOverride: z.string().optional(),
        backgroundColor: z.string().optional(),
        primary: z.boolean().optional(),
        accessRole: z.string().optional(),
      }),
    )
    .default([]),
});

const when = z.object({ date: z.string().optional(), dateTime: z.string().optional() });

const eventList = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        iCalUID: z.string().optional(),
        recurringEventId: z.string().optional(),
        status: z.string().optional(),
        summary: z.string().optional(),
        transparency: z.string().optional(),
        visibility: z.string().optional(),
        start: when.optional(),
        end: when.optional(),
      }),
    )
    .default([]),
  nextPageToken: z.string().optional(),
});

export { addDays };

/** The instant a family day starts. */
function dayStart(ymd: string, timezone: string): Date {
  return zonedInstant(ymd, "00:00", timezone);
}

function clock(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/**
 * Pairs of timed events that overlap. Back-to-back events do not overlap, and
 * neither do all-day events, holidays, or events marked "free" in Google
 * Calendar. A school feed can hold a timed event, such as an early release.
 */
export function findOverlaps(events: CalendarEvent[]): Array<[string, string]> {
  const timed = events
    .filter((e) => !e.allDay && !e.free && !e.holiday)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const pairs: Array<[string, string]> = [];
  for (let i = 0; i < timed.length; i++) {
    const a = timed[i] as CalendarEvent;
    for (let j = i + 1; j < timed.length; j++) {
      const b = timed[j] as CalendarEvent;
      if (Date.parse(b.start) >= Date.parse(a.end)) break;
      pairs.push([a.key, b.key]);
    }
  }
  return pairs;
}

/** Put each event on every family day it touches, and mark overlaps. */
export function groupByDay(
  events: CalendarEvent[],
  firstDay: string,
  days: number,
  timezone: string,
): CalendarDay[] {
  const overlaps = new Map<string, Set<string>>();
  for (const [a, b] of findOverlaps(events)) {
    overlaps.set(a, (overlaps.get(a) ?? new Set()).add(b));
    overlaps.set(b, (overlaps.get(b) ?? new Set()).add(a));
  }
  const marked = events.map((e) => ({ ...e, overlapsWith: [...(overlaps.get(e.key) ?? [])] }));

  const result: CalendarDay[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(firstDay, i);
    const from = dayStart(date, timezone).getTime();
    const to = dayStart(addDays(date, 1), timezone).getTime();
    const onDay = marked.filter((e) =>
      e.allDay
        ? e.start <= date && date < e.end
        : Date.parse(e.start) < to && Date.parse(e.end) > from,
    );
    // All-day events first, then by start time.
    onDay.sort((a, b) =>
      a.allDay !== b.allDay ? (a.allDay ? -1 : 1) : Date.parse(a.start) - Date.parse(b.start),
    );
    result.push({ date, events: onDay });
  }
  return result;
}

export interface Calendar {
  /** `days` family days starting on `from`, a YYYY-MM-DD date. `from` defaults to today. */
  range(from: string | undefined, days: number, now?: Date): Promise<CalendarResponse>;
  /** Every event between two instants, merged across calendars and sorted. */
  eventsBetween(from: Date, to: Date): Promise<CalendarEvent[]>;
  /**
   * The next 12 months, without busy-only and private events. It is kept in
   * memory for 10 minutes and never stored. Throws when Google can't answer.
   *
   * This can hold thousands of events. Never hand it to a model: search it
   * with `findEvents`, or cut it down first.
   */
  yearAhead(now?: Date): Promise<YearAhead>;
  /** One event in full, when someone opens it. Never stored. */
  details(calendarId: string, eventId: string): Promise<CalendarEventResponse>;
}

/** An event from the long read, which must know what repeats. */
export interface UpcomingEvent extends CalendarEvent {
  /**
   * Google's ID for the event, on whichever calendar it sits. It stays when the
   * event moves. Every occurrence of a repeating event has the same one.
   */
  eventId: string;
  /**
   * The same for every occurrence of a repeating event, on whichever calendar
   * it sits. Null for an event that happens once.
   */
  seriesId: string | null;
}

/** Every event with a title Cody may read, over 12 months. */
export interface YearAhead {
  /** The first family day read: today, as YYYY-MM-DD. */
  from: string;
  /** The last family day read, inclusive: the same date next year. */
  to: string;
  /** Each occurrence of a repeating event is its own entry. */
  events: UpcomingEvent[];
}

/** What one look at Google finds: the shared calendars and their events. */
interface Found {
  calendars: CalendarInfo[];
  events: CalendarEvent[];
}

/** One event as one calendar holds it, before copies are merged. */
interface Copy {
  /** The same for every copy of one event at one time. */
  dedupe: string;
  eventId: string;
  seriesId: string | null;
  event: CalendarEvent;
}

/**
 * The ID every occurrence of a repeating event shares. Changing "this and
 * following events" in Google splits off a new series, whose ID is the old one
 * plus `_R` and a date. Dropping that keeps the two halves together.
 */
function seriesIdOf(uid: string | undefined, recurringEventId: string | undefined): string | null {
  if (!recurringEventId) return null;
  return (uid ?? recurringEventId).replace(/_R\d{8}(T\d{6}Z?)?(?=@|$)/, "");
}

/**
 * An event both people are invited to sits on both calendars. Show it once,
 * and remember both, so hiding one calendar leaves it shown.
 */
function mergeCopies(copies: Copy[]): Copy[] {
  const seen = new Map<string, Copy>();
  for (const copy of copies) {
    const first = seen.get(copy.dedupe);
    if (!first) {
      seen.set(copy.dedupe, copy);
      continue;
    }
    for (const id of copy.event.calendarIds) {
      if (!first.event.calendarIds.includes(id)) first.event.calendarIds.push(id);
    }
  }
  return [...seen.values()].sort((a, b) => Date.parse(a.event.start) - Date.parse(b.event.start));
}

/**
 * Only the events whose title Cody may read. A busy-only copy has no title, so
 * a full copy on another calendar counts instead. A copy marked private hides
 * the event on every calendar.
 */
function titledOnly(copies: Copy[]): Copy[] {
  const hidden = new Set(copies.filter((c) => c.event.private).map((c) => c.dedupe));
  return copies.filter((c) => !c.event.busyOnly && !hidden.has(c.dedupe));
}

/** Why the calendar can't be read, or null for an error that isn't Google's. */
export function calendarProblem(
  error: unknown,
): "not-connected" | "access-lost" | "unavailable" | null {
  if (error instanceof GoogleNotConnected) return "not-connected";
  if (error instanceof GoogleAccessLost) return "access-lost";
  if (error instanceof GoogleUnavailable) return "unavailable";
  return null;
}

export function calendarFor(google: Google, timezone: string): Calendar {
  const cache = new Map<string, { at: number; found: Found }>();
  let year: { day: string; at: number; read: Promise<YearAhead> } | null = null;

  /** Ask Google for every calendar's events between two instants. */
  async function fetchCopies(
    from: Date,
    to: Date,
  ): Promise<{ calendars: CalendarInfo[]; copies: Copy[] }> {
    const list = await google.get(`${API}/users/me/calendarList`, calendarList);
    // Cody's own primary calendar is empty. The shared ones are what matter.
    const shared = list.items
      .filter((c) => !c.primary)
      .map((c) => ({
        id: c.id,
        name: c.summaryOverride ?? c.summary ?? "Calendar",
        color: c.backgroundColor ?? "#888888",
        accessRole: c.accessRole,
      }));
    const calendars: CalendarInfo[] = shared.map(({ id, name, color }) => ({ id, name, color }));
    const copies: Copy[] = [];

    for (const cal of shared) {
      const holiday = isHolidayCalendar(cal.id, cal.name);
      let pageToken: string | undefined;
      do {
        const params = new URLSearchParams({
          timeMin: from.toISOString(),
          timeMax: to.toISOString(),
          singleEvents: "true",
          orderBy: "startTime",
          // Google's largest page, so a year takes few calls.
          maxResults: "2500",
        });
        if (pageToken) params.set("pageToken", pageToken);
        const page = await google.get(
          `${API}/calendars/${encodeURIComponent(cal.id)}/events?${params}`,
          eventList,
        );
        for (const item of page.items) {
          if (item.status === "cancelled" || !item.start || !item.end) continue;
          const allDay = Boolean(item.start.date);
          const start = item.start.date ?? item.start.dateTime;
          const end = item.end.date ?? item.end.dateTime;
          if (!start || !end) continue;
          const event: CalendarEvent = {
            key: `${cal.id}/${item.id}`,
            calendarIds: [cal.id],
            calendar: cal.name,
            color: cal.color,
            // Private events shared as "busy" come back without a title.
            title: item.summary?.trim() || "Busy",
            allDay,
            start,
            end,
            time: allDay ? "All day" : `${clock(start, timezone)} to ${clock(end, timezone)}`,
            free: item.transparency === "transparent",
            holiday,
            ...hiddenAs(cal.accessRole, item.visibility, item.summary),
            overlapsWith: [],
          };
          // Google writes a time with each calendar's own offset, so compare
          // the instant and not the text.
          const at = allDay ? start : Date.parse(start);
          const seriesId = seriesIdOf(item.iCalUID, item.recurringEventId);
          copies.push({
            dedupe: `${item.iCalUID ?? `${cal.id}/${item.id}`}@${at}`,
            eventId: seriesId ?? item.iCalUID ?? item.id,
            seriesId,
            event,
          });
        }
        pageToken = page.nextPageToken;
      } while (pageToken);
    }

    return { calendars, copies };
  }

  async function load(from: Date, to: Date): Promise<Found> {
    const cacheKey = `${from.toISOString()}|${to.toISOString()}`;
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.found;

    const { calendars, copies } = await fetchCopies(from, to);
    const events = mergeCopies(copies).map((c) => c.event);
    // Each range a page asks for gets its own entry. Drop the stale ones so
    // paging through months does not grow the map without limit.
    const now = Date.now();
    for (const [key, entry] of cache) {
      if (now - entry.at >= CACHE_MS) cache.delete(key);
    }
    const found = { calendars, events };
    cache.set(cacheKey, { at: now, found });
    return found;
  }

  async function readYear(from: string): Promise<YearAhead> {
    const to = yearAfter(from);
    const { copies } = await fetchCopies(
      dayStart(from, timezone),
      dayStart(addDays(to, 1), timezone),
    );
    const events = mergeCopies(titledOnly(copies)).map((c) => ({
      ...c.event,
      eventId: c.eventId,
      seriesId: c.seriesId,
    }));
    return { from, to, events };
  }

  return {
    eventsBetween: async (from, to) => (await load(from, to)).events,
    yearAhead(now = new Date()) {
      const day = localDate(now, timezone);
      if (year?.day === day && Date.now() - year.at < YEAR_CACHE_MS) return year.read;
      // Keep the promise, so two people asking at once share one read. A read
      // that fails is dropped, so the next question tries again.
      const entry = { day, at: Date.now(), read: readYear(day) };
      year = entry;
      entry.read.catch(() => {
        if (year === entry) year = null;
      });
      return entry.read;
    },
    details: detailsFor(google, timezone),
    async range(from, days, now = new Date()) {
      const first = from ?? localDate(now, timezone);
      try {
        const { calendars, events } = await load(
          dayStart(first, timezone),
          dayStart(addDays(first, days), timezone),
        );
        return { status: "ok", calendars, days: groupByDay(events, first, days, timezone) };
      } catch (error) {
        const status = calendarProblem(error);
        if (status) return { status };
        throw error;
      }
    },
  };
}
