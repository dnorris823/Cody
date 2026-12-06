// The calendars shared with Cody's Google account, read-only (D19).
//
// Events are fetched from Google and kept in memory for 30 seconds. They are
// never written to the database, so they stay out of the backups: the
// family's calendars live at Google, and Cody only looks.
//
// Google can push changes only to a public address, and Cody has none (D5).
// So the Calendar page asks again every 30 seconds while it is open, and a
// change in Google reaches it within about a minute.

import { z } from "zod";
import { addDays } from "../shared/calendarDates.ts";
import type {
  CalendarDay,
  CalendarEvent,
  CalendarEventResponse,
  CalendarResponse,
} from "../shared/types.ts";
import { localDate } from "./dates.ts";
import { detailsFor, hiddenAs } from "./eventDetails.ts";
import { type Google, GoogleAccessLost, GoogleNotConnected, GoogleUnavailable } from "./google.ts";
import { zonedInstant } from "./schedule.ts";

const API = "https://www.googleapis.com/calendar/v3";
export const CACHE_MS = 30_000;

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
 * neither do all-day events or events marked "free" in Google Calendar.
 */
export function findOverlaps(events: CalendarEvent[]): Array<[string, string]> {
  const timed = events
    .filter((e) => !e.allDay && !e.free)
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
  /** One event in full, when someone opens it. Never stored. */
  details(calendarId: string, eventId: string): Promise<CalendarEventResponse>;
}

export function calendarFor(google: Google, timezone: string): Calendar {
  const cache = new Map<string, { at: number; events: CalendarEvent[] }>();

  async function eventsBetween(from: Date, to: Date): Promise<CalendarEvent[]> {
    const cacheKey = `${from.toISOString()}|${to.toISOString()}`;
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.events;

    const list = await google.get(`${API}/users/me/calendarList`, calendarList);
    // Cody's own primary calendar is empty. The shared ones are what matter.
    const calendars = list.items.filter((c) => !c.primary);
    const seen = new Set<string>();
    const events: CalendarEvent[] = [];

    for (const cal of calendars) {
      let pageToken: string | undefined;
      do {
        const params = new URLSearchParams({
          timeMin: from.toISOString(),
          timeMax: to.toISOString(),
          singleEvents: "true",
          orderBy: "startTime",
          maxResults: "250",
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
          // An event both people are invited to shows on both calendars. Show it once.
          const dedupe = `${item.iCalUID ?? `${cal.id}/${item.id}`}@${start}`;
          if (seen.has(dedupe)) continue;
          seen.add(dedupe);
          events.push({
            key: `${cal.id}/${item.id}`,
            calendar: cal.summaryOverride ?? cal.summary ?? "Calendar",
            color: cal.backgroundColor ?? "#888888",
            // Private events shared as "busy" come back without a title.
            title: item.summary?.trim() || "Busy",
            allDay,
            start,
            end,
            time: allDay ? "All day" : `${clock(start, timezone)} to ${clock(end, timezone)}`,
            free: item.transparency === "transparent",
            ...hiddenAs(cal.accessRole, item.visibility, item.summary),
            overlapsWith: [],
          });
        }
        pageToken = page.nextPageToken;
      } while (pageToken);
    }

    events.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    // Each range a page asks for gets its own entry. Drop the stale ones so
    // paging through months does not grow the map without limit.
    const now = Date.now();
    for (const [key, entry] of cache) {
      if (now - entry.at >= CACHE_MS) cache.delete(key);
    }
    cache.set(cacheKey, { at: now, events });
    return events;
  }

  return {
    eventsBetween,
    details: detailsFor(google, timezone),
    async range(from, days, now = new Date()) {
      const first = from ?? localDate(now, timezone);
      try {
        const events = await eventsBetween(
          dayStart(first, timezone),
          dayStart(addDays(first, days), timezone),
        );
        return { status: "ok", days: groupByDay(events, first, days, timezone) };
      } catch (error) {
        if (error instanceof GoogleNotConnected) return { status: "not-connected" };
        if (error instanceof GoogleAccessLost) return { status: "access-lost" };
        if (error instanceof GoogleUnavailable) return { status: "unavailable" };
        throw error;
      }
    },
  };
}
