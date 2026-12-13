// One calendar event in full, fetched when someone opens it (issue 77).
//
// The list on the Calendar page stays light. When someone taps an event, Cody
// asks Google for that one event and, for a repeating event, its parent. The
// answer stays in memory for 30 seconds and never reaches the database, so it
// stays out of the backups.
//
// None of this goes to the chat agent. Its read_calendar and find_events tools
// send a fixed list of fields, and location, description and attendees are not
// on it.

import { z } from "zod";
import type { CalendarEventDetails, CalendarEventResponse, EventPerson } from "../shared/types.ts";
import { localDate } from "./dates.ts";
import {
  type Google,
  GoogleAccessLost,
  GoogleNotConnected,
  GoogleNotFound,
  GoogleUnavailable,
} from "./google.ts";

const API = "https://www.googleapis.com/calendar/v3";
const CACHE_MS = 30_000;

/**
 * How Google hid an event, if it did. A free/busy calendar hides every
 * event. On a full-detail calendar, the owner can mark one event private.
 * Google then drops its title, so a missing title means the same thing.
 */
export function hiddenAs(
  accessRole: string | undefined,
  visibility: string | undefined,
  summary: string | undefined,
): { busyOnly: boolean; private: boolean } {
  const busyOnly = accessRole === "freeBusyReader";
  const marked = visibility === "private" || visibility === "confidential";
  return { busyOnly, private: !busyOnly && (marked || !summary?.trim()) };
}

// ------------------------------------------------------------ plain text

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, name: string) => {
    if (name.startsWith("#")) {
      const hex = name[1] === "x" || name[1] === "X";
      const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED[name.toLowerCase()] ?? whole;
  });
}

const TAG = /<\/?[a-z][^>]*>/gi;

/**
 * Google sends event descriptions as HTML. This turns one into plain text, so
 * the page renders it as text and never as markup. Line breaks survive, and a
 * link keeps its address after its label.
 */
export function plainText(html: string): string {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(
      /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a\s*>/gi,
      (_whole, double: string | undefined, single: string | undefined, inner: string) => {
        const href = decodeEntities(double ?? single ?? "").trim();
        const label = decodeEntities(inner.replace(TAG, "")).trim();
        const web = /^https?:\/\//i.test(href);
        if (!web || label === href) return label || (web ? href : "");
        return label ? `${label} (${href})` : href;
      },
    )
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<\/li\s*>/gi, "\n")
    .replace(/<\/?(p|div|ul|ol|h[1-6]|tr)\b[^>]*>/gi, "\n")
    .replace(TAG, "");
  return decodeEntities(text)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ------------------------------------------------------------ recurrence

const DAYS: Record<string, string> = {
  MO: "Monday",
  TU: "Tuesday",
  WE: "Wednesday",
  TH: "Thursday",
  FR: "Friday",
  SA: "Saturday",
  SU: "Sunday",
};
const WEEK_ORDINALS: Record<string, string> = {
  "1": "first",
  "2": "second",
  "3": "third",
  "4": "fourth",
  "5": "fifth",
  "-1": "last",
};

function joinWords(words: string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

function nth(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

function untilDate(value: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(value);
  if (!m) return null;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00Z`));
}

/**
 * A repeating event's rule in plain words, such as "Every Tuesday". Rules
 * this doesn't know come back as "Repeats" rather than as something wrong.
 */
export function describeRecurrence(lines: string[]): string {
  const rule = lines.find((l) => l.toUpperCase().startsWith("RRULE:"));
  if (!rule) return "Repeats";
  const parts = new Map(
    rule
      .slice(6)
      .split(";")
      .map((p) => p.split("=") as [string, string | undefined])
      .map(([k, v]) => [k.toUpperCase(), (v ?? "").toUpperCase()]),
  );
  const interval = Number(parts.get("INTERVAL") ?? "1") || 1;
  const every = (one: string, many: string) => (interval === 1 ? one : `${interval} ${many}`);
  const byDay = (parts.get("BYDAY") ?? "").split(",").filter(Boolean);

  let text: string;
  switch (parts.get("FREQ")) {
    case "DAILY":
      text = `Every ${every("day", "days")}`;
      break;
    case "WEEKLY": {
      const names = byDay.map((d) => DAYS[d]);
      if (names.some((n) => n === undefined)) return "Repeats";
      const weekdays = [...byDay].sort().join() === ["FR", "MO", "TH", "TU", "WE"].join();
      if (interval === 1 && weekdays) text = "Every weekday";
      else if (interval === 1 && names.length > 0) text = `Every ${joinWords(names as string[])}`;
      else if (names.length > 0)
        text = `Every ${interval} weeks on ${joinWords(names as string[])}`;
      else text = `Every ${every("week", "weeks")}`;
      break;
    }
    case "MONTHLY": {
      text = `Every ${every("month", "months")}`;
      const monthDay = Number(parts.get("BYMONTHDAY"));
      const weekDay = /^(-?\d)([A-Z]{2})$/.exec(byDay[0] ?? "");
      if (byDay.length === 1 && weekDay) {
        const ordinal = WEEK_ORDINALS[weekDay[1] ?? ""];
        const day = DAYS[weekDay[2] ?? ""];
        if (!ordinal || !day) return "Repeats";
        text += ` on the ${ordinal} ${day}`;
      } else if (byDay.length > 0) {
        return "Repeats";
      } else if (monthDay > 0) {
        text += ` on the ${nth(monthDay)}`;
      } else if (monthDay === -1) {
        text += " on the last day";
      }
      break;
    }
    case "YEARLY":
      text = `Every ${every("year", "years")}`;
      break;
    default:
      return "Repeats";
  }

  const count = Number(parts.get("COUNT"));
  const until = untilDate(parts.get("UNTIL") ?? "");
  if (count > 0) text += `, ${count} times`;
  else if (until) text += `, until ${until}`;
  return text;
}

// ------------------------------------------------------------ when

function dayName(ymd: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(new Date(`${ymd}T12:00:00Z`));
}

function clock(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** "Monday, Dec 7, 6:00 PM to 8:00 PM" in the family's timezone. */
export function describeWhen(
  start: string,
  end: string,
  allDay: boolean,
  timezone: string,
): string {
  if (allDay) {
    // Google's end date is exclusive: an event on the 7th ends on the 8th.
    const last = new Date(Date.parse(`${end}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    return last <= start ? dayName(start) : `${dayName(start)} to ${dayName(last)}`;
  }
  const from = localDate(new Date(start), timezone);
  const to = localDate(new Date(end), timezone);
  const first = `${dayName(from)}, ${clock(start, timezone)}`;
  return from === to
    ? `${first} to ${clock(end, timezone)}`
    : `${first} to ${dayName(to)}, ${clock(end, timezone)}`;
}

// ------------------------------------------------------------ Google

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

const person = z.object({
  displayName: z.string().optional(),
  email: z.string().optional(),
  self: z.boolean().optional(),
  resource: z.boolean().optional(),
  organizer: z.boolean().optional(),
  responseStatus: z.string().optional(),
});

// Zod drops every field not named here, so nothing else Google sends is kept.
const eventSchema = z.object({
  id: z.string(),
  status: z.string().optional(),
  summary: z.string().optional(),
  description: z.string().optional(),
  location: z.string().optional(),
  transparency: z.string().optional(),
  visibility: z.string().optional(),
  htmlLink: z.string().optional(),
  hangoutLink: z.string().optional(),
  conferenceData: z
    .object({
      entryPoints: z
        .array(z.object({ entryPointType: z.string().optional(), uri: z.string().optional() }))
        .optional(),
    })
    .optional(),
  start: when.optional(),
  end: when.optional(),
  recurringEventId: z.string().optional(),
  recurrence: z.array(z.string()).optional(),
  organizer: person.optional(),
  attendees: z.array(person).optional(),
});

const parentSchema = z.object({ recurrence: z.array(z.string()).optional() });

const RESPONSES = new Set(["accepted", "declined", "tentative", "needsAction"]);

function toPerson(p: z.infer<typeof person>): EventPerson | null {
  const name = p.displayName?.trim() || p.email?.trim();
  if (!name) return null;
  const response = RESPONSES.has(p.responseStatus ?? "")
    ? (p.responseStatus as EventPerson["response"])
    : null;
  return { name, response };
}

/** Only https links leave Cody. Anything else, such as `javascript:`, is dropped. */
function httpsUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}

const enc = encodeURIComponent;

export type EventDetailsReader = (
  calendarId: string,
  eventId: string,
) => Promise<CalendarEventResponse>;

export function detailsFor(google: Google, timezone: string): EventDetailsReader {
  const cache = new Map<string, { at: number; answer: CalendarEventResponse }>();

  async function fetchDetails(calendarId: string, eventId: string): Promise<CalendarEventResponse> {
    const list = await google.get(`${API}/users/me/calendarList`, calendarList);
    // Only calendars shared with Cody. Cody's token could read a public
    // calendar by its ID, and this endpoint must not become a way to do that.
    const cal = list.items.find((c) => c.id === calendarId && !c.primary);
    if (!cal) return { status: "not-found" };

    const base = `${API}/calendars/${enc(calendarId)}/events`;
    const item = await google.get(`${base}/${enc(eventId)}`, eventSchema);
    const start = item.start?.date ?? item.start?.dateTime;
    const end = item.end?.date ?? item.end?.dateTime;
    if (item.status === "cancelled" || !start || !end) return { status: "not-found" };

    const allDay = Boolean(item.start?.date);
    const hidden = hiddenAs(cal.accessRole, item.visibility, item.summary);
    const details: CalendarEventDetails = {
      key: `${calendarId}/${eventId}`,
      calendar: cal.summaryOverride ?? cal.summary ?? "Calendar",
      color: cal.backgroundColor ?? "#888888",
      title: (!hidden.busyOnly && item.summary?.trim()) || "Busy",
      allDay,
      when: describeWhen(start, end, allDay, timezone),
      free: item.transparency === "transparent",
      ...hidden,
      location: null,
      mapsUrl: null,
      description: null,
      organizer: null,
      attendees: [],
      videoUrl: null,
      recurrence: null,
      googleUrl: hidden.busyOnly ? null : httpsUrl(item.htmlLink),
    };
    // The owner hid this event. Show the time and nothing else, even when
    // the calendar's sharing would let Cody see more.
    if (hidden.busyOnly || hidden.private) return { status: "ok", event: details };

    const location = item.location?.trim() || null;
    const description = item.description ? plainText(item.description) : "";
    const video = item.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video");

    let recurrence: string | null = null;
    if (item.recurrence) {
      recurrence = describeRecurrence(item.recurrence);
    } else if (item.recurringEventId) {
      try {
        const parent = await google.get(`${base}/${enc(item.recurringEventId)}`, parentSchema);
        recurrence = describeRecurrence(parent.recurrence ?? []);
      } catch (error) {
        if (!(error instanceof GoogleNotFound)) throw error;
        recurrence = "Repeats";
      }
    }

    return {
      status: "ok",
      event: {
        ...details,
        location,
        mapsUrl: location
          ? `https://www.google.com/maps/search/?api=1&query=${enc(location)}`
          : null,
        description: description || null,
        organizer: item.organizer ? toPerson(item.organizer) : null,
        attendees: (item.attendees ?? [])
          .filter((a) => !a.self && !a.resource && !a.organizer)
          .map(toPerson)
          .filter((p): p is EventPerson => p !== null),
        videoUrl: httpsUrl(item.hangoutLink) ?? httpsUrl(video?.uri),
        recurrence,
      },
    };
  }

  return async (calendarId, eventId) => {
    const key = `${calendarId}/${eventId}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.answer;
    try {
      const answer = await fetchDetails(calendarId, eventId);
      cache.set(key, { at: Date.now(), answer });
      // Drop old answers so the map can't grow without end.
      for (const [k, v] of cache) if (Date.now() - v.at >= CACHE_MS) cache.delete(k);
      return answer;
    } catch (error) {
      if (error instanceof GoogleNotFound) return { status: "not-found" };
      if (error instanceof GoogleNotConnected) return { status: "not-connected" };
      if (error instanceof GoogleAccessLost) return { status: "access-lost" };
      if (error instanceof GoogleUnavailable) return { status: "unavailable" };
      throw error;
    }
  };
}
