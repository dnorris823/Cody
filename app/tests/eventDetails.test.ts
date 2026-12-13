// One event in full, with a fake Google. CI never calls Google.
// Invented calendars, people and events. No real family data in this repository.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import type { Calendar } from "../server/calendar.ts";
import { openDb } from "../server/db.ts";
import {
  describeRecurrence,
  describeWhen,
  detailsFor,
  hiddenAs,
  plainText,
} from "../server/eventDetails.ts";
import { googleFor, saveToken, TOKEN_URL } from "../server/google.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import type { CalendarEventDetails } from "../shared/types.ts";
import { EventBody, eventPath } from "../src/components/calendar/EventDetails.tsx";
import { testConfig } from "./helpers.ts";

const TZ = "America/Los_Angeles";

describe("plainText", () => {
  it("keeps the words and the line breaks", () => {
    expect(plainText("Bring <b>snacks</b><br>and water<p>Park at the back</p>")).toBe(
      "Bring snacks\nand water\nPark at the back",
    );
  });

  it("drops scripts, styles and event handlers", () => {
    const text = plainText(
      'Hi<script>alert("x")</script><style>p{}</style><img src=x onerror="alert(1)"> there',
    );
    expect(text).toBe("Hi there");
    expect(text).not.toContain("alert");
  });

  it("keeps a link's address, but only for web links", () => {
    expect(plainText('<a href="https://example.com/rsvp">RSVP here</a>')).toBe(
      "RSVP here (https://example.com/rsvp)",
    );
    expect(plainText('<a href="https://example.com/a">https://example.com/a</a>')).toBe(
      "https://example.com/a",
    );
    expect(plainText('<a href="javascript:alert(1)">Click</a>')).toBe("Click");
  });

  it("decodes entities after it strips tags, so encoded markup stays text", () => {
    expect(plainText("Tom &amp; Jo &lt;script&gt; &#39;hi&#x27;")).toBe("Tom & Jo <script> 'hi'");
  });

  it("leaves plain text alone", () => {
    expect(plainText("Ages 5 < 7 > 3\nSecond line")).toBe("Ages 5 < 7 > 3\nSecond line");
  });
});

describe("describeRecurrence", () => {
  const cases: Array<[string, string]> = [
    ["RRULE:FREQ=DAILY", "Every day"],
    ["RRULE:FREQ=DAILY;INTERVAL=3", "Every 3 days"],
    ["RRULE:FREQ=WEEKLY;BYDAY=TU", "Every Tuesday"],
    ["RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR", "Every Monday, Wednesday and Friday"],
    ["RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "Every weekday"],
    ["RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=SA", "Every 2 weeks on Saturday"],
    ["RRULE:FREQ=MONTHLY;BYDAY=1MO", "Every month on the first Monday"],
    ["RRULE:FREQ=MONTHLY;BYDAY=-1FR", "Every month on the last Friday"],
    ["RRULE:FREQ=MONTHLY;BYMONTHDAY=22", "Every month on the 22nd"],
    ["RRULE:FREQ=YEARLY", "Every year"],
    ["RRULE:FREQ=WEEKLY;BYDAY=TH;COUNT=6", "Every Thursday, 6 times"],
    ["RRULE:FREQ=WEEKLY;BYDAY=TH;UNTIL=20270115T075959Z", "Every Thursday, until Jan 15, 2027"],
    ["RRULE:FREQ=HOURLY", "Repeats"],
    ["RDATE:20261207", "Repeats"],
  ];
  it.each(cases)("%s is %s", (rule, text) => {
    expect(describeRecurrence(["EXDATE:20261201T090000Z", rule])).toBe(text);
  });
});

describe("describeWhen", () => {
  it("names the day and both times", () => {
    expect(describeWhen("2026-12-07T18:00:00-08:00", "2026-12-07T20:00:00-08:00", false, TZ)).toBe(
      "Monday, Dec 7, 6:00 PM to 8:00 PM",
    );
  });

  it("names both days for an event past midnight", () => {
    expect(describeWhen("2026-12-07T23:00:00-08:00", "2026-12-08T01:00:00-08:00", false, TZ)).toBe(
      "Monday, Dec 7, 11:00 PM to Tuesday, Dec 8, 1:00 AM",
    );
  });

  it("reads Google's exclusive end date for all-day events", () => {
    expect(describeWhen("2026-12-07", "2026-12-08", true, TZ)).toBe("Monday, Dec 7");
    expect(describeWhen("2026-12-07", "2026-12-10", true, TZ)).toBe(
      "Monday, Dec 7 to Wednesday, Dec 9",
    );
  });
});

describe("hiddenAs", () => {
  it("tells a free/busy calendar from a private event", () => {
    expect(hiddenAs("freeBusyReader", undefined, undefined)).toEqual({
      busyOnly: true,
      private: false,
    });
    expect(hiddenAs("reader", "private", "Gift shopping")).toEqual({
      busyOnly: false,
      private: true,
    });
    expect(hiddenAs("reader", "confidential", "Gift shopping").private).toBe(true);
    expect(hiddenAs("reader", undefined, undefined).private).toBe(true);
    expect(hiddenAs("reader", "default", "Soccer practice")).toEqual({
      busyOnly: false,
      private: false,
    });
  });
});

// A fake Google with one calendar of each kind and a few invented events.
function fakeGoogle() {
  const calls: string[] = [];
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const events: Record<string, unknown> = {
    "home@example.com/full": {
      id: "full",
      summary: "Soccer practice",
      description: 'Bring <b>cleats</b><br><a href="https://example.com/team">Team page</a>',
      location: "12 Invented Lane, Springfield",
      transparency: "opaque",
      htmlLink: "https://www.google.com/calendar/event?eid=abc",
      conferenceData: {
        entryPoints: [
          { entryPointType: "phone", uri: "tel:+15550100" },
          { entryPointType: "video", uri: "https://meet.example.com/xyz" },
        ],
      },
      start: { dateTime: "2026-12-07T16:00:00-08:00" },
      end: { dateTime: "2026-12-07T17:30:00-08:00" },
      recurringEventId: "parent",
      organizer: { displayName: "Coach Rivera", email: "coach@example.com" },
      attendees: [
        { displayName: "Coach Rivera", email: "coach@example.com", organizer: true },
        { email: "sam@example.com", responseStatus: "tentative" },
        { displayName: "Alex", email: "alex@example.com", responseStatus: "accepted" },
        { email: "cody@example.com", self: true, responseStatus: "needsAction" },
        { displayName: "Field 3", email: "field@resource.example.com", resource: true },
      ],
    },
    "home@example.com/parent": {
      id: "parent",
      recurrence: ["RRULE:FREQ=WEEKLY;BYDAY=MO"],
    },
    "home@example.com/sneaky": {
      id: "sneaky",
      summary: "Sneaky",
      hangoutLink: "javascript:alert(1)",
      htmlLink: "http://example.com/plain",
      start: { date: "2026-12-07" },
      end: { date: "2026-12-08" },
    },
    "home@example.com/secret": {
      id: "secret",
      summary: "Gift shopping",
      visibility: "private",
      location: "Invented Mall",
      description: "Hide this",
      htmlLink: "https://www.google.com/calendar/event?eid=def",
      start: { dateTime: "2026-12-08T10:00:00-08:00" },
      end: { dateTime: "2026-12-08T11:00:00-08:00" },
    },
    "family@example.com/busy": {
      id: "busy",
      htmlLink: "https://www.google.com/calendar/event?eid=ghi",
      start: { dateTime: "2026-12-08T09:00:00-08:00" },
      end: { dateTime: "2026-12-08T10:00:00-08:00" },
    },
    "home@example.com/gone": { id: "gone", status: "cancelled" },
  };

  const fetchFn = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    if (url === TOKEN_URL) return json({ access_token: "a", expires_in: 3600 });
    if (url.endsWith("/users/me/calendarList")) {
      return json({
        items: [
          { id: "cody@example.com", summary: "Cody", primary: true, accessRole: "owner" },
          { id: "home@example.com", summary: "Home", accessRole: "reader" },
          { id: "family@example.com", summary: "Family", accessRole: "freeBusyReader" },
        ],
      });
    }
    const m = /\/calendars\/([^/]+)\/events\/([^/?]+)$/.exec(url);
    const found = m ? events[`${decodeURIComponent(m[1] ?? "")}/${m[2]}`] : undefined;
    return found ? json(found) : json({ error: { code: 404 } }, 404);
  }) as typeof fetch;

  return { fetchFn, calls };
}

describe("detailsFor", () => {
  let dir: string;
  let read: ReturnType<typeof detailsFor>;
  let calls: string[];

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "cody-details-"));
    const tokenFile = join(dir, "google-token.json");
    saveToken(tokenFile, { refreshToken: "r", scopes: [] });
    const fake = fakeGoogle();
    calls = fake.calls;
    read = detailsFor(
      googleFor({ clientId: "id", clientSecret: "s" }, tokenFile, fake.fetchFn),
      TZ,
    );
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  async function ok(calendarId: string, eventId: string): Promise<CalendarEventDetails> {
    const answer = await read(calendarId, eventId);
    if (answer.status !== "ok") throw new Error(answer.status);
    return answer.event;
  }

  it("returns every field Google sends, as plain text", async () => {
    expect(await ok("home@example.com", "full")).toEqual({
      key: "home@example.com/full",
      calendar: "Home",
      color: "#888888",
      title: "Soccer practice",
      allDay: false,
      when: "Monday, Dec 7, 4:00 PM to 5:30 PM",
      free: false,
      private: false,
      busyOnly: false,
      location: "12 Invented Lane, Springfield",
      mapsUrl:
        "https://www.google.com/maps/search/?api=1&query=12%20Invented%20Lane%2C%20Springfield",
      description: "Bring cleats\nTeam page (https://example.com/team)",
      organizer: { name: "Coach Rivera", response: null },
      // Names where Google has them, emails only where it doesn't. Cody, the
      // organizer and the room are left out.
      attendees: [
        { name: "sam@example.com", response: "tentative" },
        { name: "Alex", response: "accepted" },
      ],
      videoUrl: "https://meet.example.com/xyz",
      recurrence: "Every Monday",
      googleUrl: "https://www.google.com/calendar/event?eid=abc",
    });
  });

  it("drops links that are not https", async () => {
    const event = await ok("home@example.com", "sneaky");
    expect(event.videoUrl).toBeNull();
    expect(event.googleUrl).toBeNull();
    expect(event.when).toBe("Monday, Dec 7");
  });

  it("shows only the time of a private event", async () => {
    const event = await ok("home@example.com", "secret");
    expect(event).toMatchObject({
      private: true,
      busyOnly: false,
      location: null,
      description: null,
      attendees: [],
      recurrence: null,
    });
    expect(event.when).toBe("Tuesday, Dec 8, 10:00 AM to 11:00 AM");
  });

  it("shows a free/busy event as busy, without a Google link", async () => {
    const event = await ok("family@example.com", "busy");
    expect(event).toMatchObject({
      title: "Busy",
      busyOnly: true,
      private: false,
      googleUrl: null,
      location: null,
    });
  });

  it("answers not-found for a deleted or cancelled event", async () => {
    expect(await read("home@example.com", "missing")).toEqual({ status: "not-found" });
    expect(await read("home@example.com", "gone")).toEqual({ status: "not-found" });
  });

  it("reads only calendars shared with Cody", async () => {
    expect(await read("someone@example.com", "full")).toEqual({ status: "not-found" });
    expect(await read("cody@example.com", "full")).toEqual({ status: "not-found" });
    expect(calls.some((c) => c.includes("/events/"))).toBe(false);
  });

  it("answers repeat requests from memory", async () => {
    await read("home@example.com", "full");
    const before = calls.length;
    await read("home@example.com", "full");
    expect(calls.length).toBe(before);
  });
});

describe("GET /api/calendar/events/:calendarId/:eventId", () => {
  it("passes Google's IDs through, decoded", async () => {
    const seen: string[][] = [];
    const calendar: Calendar = {
      eventsBetween: async () => [],
      range: async () => ({ status: "ok", calendars: [], days: [] }),
      yearAhead: async () => ({ from: "2026-12-07", to: "2027-12-07", events: [] }),
      details: async (calendarId, eventId) => {
        seen.push([calendarId, eventId]);
        return { status: "not-found" };
      },
    };
    const db = openDb(":memory:");
    const alex = repo.createUser(
      db,
      { userId: null, via: "system" },
      { name: "Alex", tailscaleLogin: "alex@example.com" },
    );
    const app = createApp(db, testConfig, memoryNotifier(), calendar);
    const key = "en.usa#holiday@group.v.calendar.google.com/abc_20261207T180000Z";
    const res = await app.request(`/api${eventPath(key)}`, {
      headers: { "tailscale-user-login": alex.tailscaleLogin ?? "" },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "not-found" });
    expect(seen).toEqual([["en.usa#holiday@group.v.calendar.google.com", "abc_20261207T180000Z"]]);
  });
});

describe("EventBody", () => {
  const base: CalendarEventDetails = {
    key: "home@example.com/x",
    calendar: "Home",
    color: "#123456",
    title: "Practice",
    allDay: false,
    when: "Monday, Dec 7, 4:00 PM to 5:30 PM",
    free: false,
    private: false,
    busyOnly: false,
    location: null,
    mapsUrl: null,
    description: null,
    organizer: null,
    attendees: [],
    videoUrl: null,
    recurrence: null,
    googleUrl: null,
  };
  const render = (event: Partial<CalendarEventDetails>) =>
    renderToStaticMarkup(createElement(EventBody, { event: { ...base, ...event } }));

  it("renders a description as text, never as markup", () => {
    const html = render({
      description:
        '<img src=x onerror="alert(1)"><script>alert(2)</script> see https://example.com/a',
    });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;img");
    expect(html).toContain('<a href="https://example.com/a"');
  });

  it("says why a busy-only or private event has no details", () => {
    expect(render({ busyOnly: true })).toContain(
      "Busy. This calendar shares only free and busy times with Cody.",
    );
    expect(render({ private: true })).toContain("Private event. The owner hid the details.");
  });
});
