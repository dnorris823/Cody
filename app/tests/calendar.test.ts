// Calendar reading, with a fake Google. CI never calls Google.
// Invented calendars and events. No real family data in this repository.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app.ts";
import {
  CACHE_MS,
  type Calendar,
  calendarFor,
  findOverlaps,
  groupByDay,
  isHolidayCalendar,
} from "../server/calendar.ts";
import { openDb } from "../server/db.ts";
import { googleFor, saveToken, TOKEN_URL } from "../server/google.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import { monthGrid } from "../shared/calendarDates.ts";
import type { CalendarEvent, CalendarResponse } from "../shared/types.ts";
import { testConfig } from "./helpers.ts";

const TZ = "America/Los_Angeles";
const client = { clientId: "id", clientSecret: "secret" };

function event(overrides: Partial<CalendarEvent>): CalendarEvent {
  return {
    key: "cal/x",
    calendarIds: ["cal"],
    calendar: "Home",
    color: "#123456",
    title: "Something",
    allDay: false,
    start: "2026-12-07T09:00:00-08:00",
    end: "2026-12-07T10:00:00-08:00",
    time: "",
    free: false,
    holiday: false,
    private: false,
    busyOnly: false,
    overlapsWith: [],
    ...overrides,
  };
}

describe("findOverlaps", () => {
  it("does not count back-to-back events", () => {
    const a = event({ key: "a", end: "2026-12-07T10:00:00-08:00" });
    const b = event({
      key: "b",
      start: "2026-12-07T10:00:00-08:00",
      end: "2026-12-07T11:00:00-08:00",
    });
    expect(findOverlaps([a, b])).toEqual([]);
  });

  it("counts nested and partial overlaps", () => {
    const long = event({ key: "long", end: "2026-12-07T12:00:00-08:00" });
    const inside = event({
      key: "in",
      start: "2026-12-07T10:00:00-08:00",
      end: "2026-12-07T10:30:00-08:00",
    });
    const late = event({
      key: "late",
      start: "2026-12-07T11:30:00-08:00",
      end: "2026-12-07T13:00:00-08:00",
    });
    expect(findOverlaps([late, inside, long])).toEqual([
      ["long", "in"],
      ["long", "late"],
    ]);
  });

  it("ignores all-day events and events marked free", () => {
    const meeting = event({ key: "meeting" });
    const holiday = event({ key: "holiday", allDay: true, start: "2026-12-07", end: "2026-12-08" });
    const free = event({ key: "free", free: true });
    expect(findOverlaps([meeting, holiday, free])).toEqual([]);
  });

  it("never counts holidays, even a timed one from a school feed", () => {
    const meeting = event({ key: "meeting" });
    const allDay = event({
      key: "holiday",
      holiday: true,
      allDay: true,
      start: "2026-12-07",
      end: "2026-12-08",
    });
    const earlyRelease = event({
      key: "early",
      holiday: true,
      start: "2026-12-07T09:30:00-08:00",
      end: "2026-12-07T12:00:00-08:00",
    });
    expect(findOverlaps([meeting, allDay, earlyRelease])).toEqual([]);
  });
});

describe("isHolidayCalendar", () => {
  it("knows Google's public holiday calendars by their ID", () => {
    expect(isHolidayCalendar("en.example#holiday@group.v.calendar.google.com", "Holidays")).toBe(
      true,
    );
  });

  it("knows a calendar named No school in Cody's account", () => {
    expect(isHolidayCalendar("abc123@import.calendar.google.com", "No school")).toBe(true);
    expect(isHolidayCalendar("abc123@import.calendar.google.com", " no SCHOOL ")).toBe(true);
  });

  it("leaves every other calendar alone", () => {
    expect(isHolidayCalendar("home@example.com", "Home")).toBe(false);
    expect(isHolidayCalendar("home@example.com", "No school night plans")).toBe(false);
    expect(isHolidayCalendar("x#holiday@example.com", "Holidays")).toBe(false);
  });
});

describe("groupByDay", () => {
  // Clocks go back at 2 a.m. on Sunday, November 1, 2026 in Los Angeles.
  const days = (events: CalendarEvent[]) =>
    groupByDay(events, "2026-10-30", 4, TZ).map((d) => ({
      date: d.date,
      keys: d.events.map((e) => e.key),
    }));

  it("counts family days across the daylight saving change", () => {
    const early = event({
      key: "early",
      start: "2026-11-01T01:30:00-07:00",
      end: "2026-11-01T02:30:00-08:00",
    });
    const evening = event({
      key: "evening",
      start: "2026-11-01T22:00:00-08:00",
      end: "2026-11-01T23:00:00-08:00",
    });
    expect(days([early, evening])).toEqual([
      { date: "2026-10-30", keys: [] },
      { date: "2026-10-31", keys: [] },
      { date: "2026-11-01", keys: ["early", "evening"] },
      { date: "2026-11-02", keys: [] },
    ]);
  });

  it("shows events on every day they touch", () => {
    const late = event({
      key: "late",
      start: "2026-10-30T23:00:00-07:00",
      end: "2026-10-31T01:00:00-07:00",
    });
    const trip = event({ key: "trip", allDay: true, start: "2026-10-31", end: "2026-11-02" });
    expect(days([late, trip])).toEqual([
      { date: "2026-10-30", keys: ["late"] },
      { date: "2026-10-31", keys: ["trip", "late"] },
      { date: "2026-11-01", keys: ["trip"] },
      { date: "2026-11-02", keys: [] },
    ]);
  });

  it("marks each event with the events it overlaps", () => {
    const a = event({
      key: "a",
      start: "2026-10-30T09:00:00-07:00",
      end: "2026-10-30T10:00:00-07:00",
    });
    const b = event({
      key: "b",
      start: "2026-10-30T09:30:00-07:00",
      end: "2026-10-30T10:30:00-07:00",
    });
    const first = groupByDay([a, b], "2026-10-30", 1, TZ)[0];
    expect(first?.events.map((e) => [e.key, e.overlapsWith])).toEqual([
      ["a", ["b"]],
      ["b", ["a"]],
    ]);
  });
});

// An invented holiday calendar. Google's real ones end the same way.
const HOLIDAYS = "en.example#holiday@group.v.calendar.google.com";

describe("groupByDay over a month grid", () => {
  it("shows an all-day event that spans two months in both", () => {
    // December 2026 starts on a Tuesday, so its grid starts on Sunday, November 29.
    const grid = monthGrid("2026-12-15");
    const visit = event({ key: "visit", allDay: true, start: "2026-11-30", end: "2026-12-02" });
    const days = groupByDay([visit], grid.from, grid.weeks * 7, TZ);
    expect(days[0]?.date).toBe("2026-11-29");
    expect(days.filter((d) => d.events.length > 0).map((d) => d.date)).toEqual([
      "2026-11-30",
      "2026-12-01",
    ]);
  });
});

// A fake Google: one token endpoint and the two Calendar API calls Cody makes.
function fakeGoogle(options: { token?: () => Response } = {}) {
  const calls: string[] = [];
  const urls: string[] = [];
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  const fetchFn = (async (input: string | URL | Request) => {
    const url = String(input);
    urls.push(url);
    calls.push(url.split("?")[0] ?? url);
    if (url === TOKEN_URL) {
      return options.token ? options.token() : json({ access_token: "a", expires_in: 3600 });
    }
    if (url.endsWith("/users/me/calendarList")) {
      return json({
        items: [
          { id: "cody@example.com", summary: "Cody", primary: true },
          { id: "home@example.com", summary: "Home", backgroundColor: "#4a90d9" },
          { id: "work@example.com", summaryOverride: "Alex at work", backgroundColor: "#d94a4a" },
          { id: HOLIDAYS, summary: "Holidays", backgroundColor: "#0b8043" },
          { id: "family@example.com", summary: "Family", accessRole: "freeBusyReader" },
        ],
      });
    }
    if (url.includes("/calendars/home%40example.com/events")) {
      return json({
        items: [
          {
            id: "1",
            iCalUID: "dinner@example",
            summary: "Dinner with friends",
            start: { dateTime: "2026-12-07T18:00:00-08:00" },
            end: { dateTime: "2026-12-07T20:00:00-08:00" },
          },
          {
            id: "2",
            status: "cancelled",
            summary: "Cancelled thing",
            start: { dateTime: "2026-12-07T09:00:00-08:00" },
            end: { dateTime: "2026-12-07T10:00:00-08:00" },
          },
          {
            id: "3",
            start: { dateTime: "2026-12-07T19:00:00-08:00" },
            end: { dateTime: "2026-12-07T19:30:00-08:00" },
          },
          {
            id: "5",
            summary: "Surprise party planning",
            visibility: "private",
            start: { dateTime: "2026-12-08T18:00:00-08:00" },
            end: { dateTime: "2026-12-08T19:00:00-08:00" },
          },
          {
            id: "4",
            summary: "Working from home",
            transparency: "transparent",
            start: { dateTime: "2026-12-07T08:00:00-08:00" },
            end: { dateTime: "2026-12-07T23:00:00-08:00" },
          },
        ],
      });
    }
    if (url.includes(`/calendars/${encodeURIComponent(HOLIDAYS)}/events`)) {
      return json({
        items: [
          {
            id: "h1",
            summary: "Founders Day",
            start: { date: "2026-12-08" },
            end: { date: "2026-12-09" },
          },
        ],
      });
    }
    if (url.includes("/calendars/work%40example.com/events")) {
      return json({
        items: [
          {
            id: "9",
            iCalUID: "dinner@example",
            summary: "Dinner with friends",
            start: { dateTime: "2026-12-07T18:00:00-08:00" },
            end: { dateTime: "2026-12-07T20:00:00-08:00" },
          },
        ],
      });
    }
    if (url.includes("/calendars/family%40example.com/events")) {
      // A free/busy calendar sends times and nothing else.
      return json({
        items: [
          {
            id: "7",
            start: { dateTime: "2026-12-08T09:00:00-08:00" },
            end: { dateTime: "2026-12-08T10:00:00-08:00" },
          },
        ],
      });
    }
    return json({ error: "unexpected" }, 404);
  }) as typeof fetch;

  return { fetchFn, calls, urls };
}

describe("calendarFor", () => {
  let dir: string;
  let tokenFile: string;
  const now = new Date("2026-12-07T15:00:00Z");

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "cody-calendar-"));
    tokenFile = join(dir, "google-token.json");
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const connect = () => saveToken(tokenFile, { refreshToken: "r", scopes: [] });

  it("is not connected without a saved token", async () => {
    const { fetchFn, calls } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    expect(await calendar.range(undefined, 7, now)).toEqual({ status: "not-connected" });
    expect(calls).toEqual([]);
  });

  it("is not connected without an OAuth client", async () => {
    connect();
    const { fetchFn } = fakeGoogle();
    const calendar = calendarFor(googleFor(null, tokenFile, fetchFn), TZ);
    expect(await calendar.range(undefined, 7, now)).toEqual({ status: "not-connected" });
  });

  it("reports lost access when Google refuses the saved token", async () => {
    connect();
    const { fetchFn } = fakeGoogle({
      token: () =>
        new Response(JSON.stringify({ error: "invalid_grant" }), {
          status: 400,
          headers: { "content-type": "application/json" },
        }),
    });
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    expect(await calendar.range(undefined, 7, now)).toEqual({ status: "access-lost" });
  });

  it("reports Google as unavailable when it can't be reached", async () => {
    connect();
    const down = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    const calendar = calendarFor(googleFor(client, tokenFile, down), TZ);
    expect(await calendar.range(undefined, 7, now)).toEqual({ status: "unavailable" });
  });

  it("merges shared calendars into one week", async () => {
    connect();
    const { fetchFn } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    const result = await calendar.range(undefined, 7, now);
    if (result.status !== "ok") throw new Error(result.status);

    expect(result.days).toHaveLength(7);
    expect(result.days[0]?.date).toBe("2026-12-07");
    const today = result.days[0]?.events ?? [];
    // Cancelled events are gone, and the dinner on both calendars shows once.
    expect(today.map((e) => e.title)).toEqual(["Working from home", "Dinner with friends", "Busy"]);
    expect(today.map((e) => e.calendar)).toEqual(["Home", "Home", "Home"]);
    expect(today[1]?.time).toBe("6:00 PM to 8:00 PM");
  });

  it("marks events from a holiday calendar", async () => {
    connect();
    const { fetchFn } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    const result = await calendar.range(undefined, 7, now);
    if (result.status !== "ok") throw new Error(result.status);
    const tomorrow = result.days[1]?.events ?? [];
    expect(tomorrow.filter((e) => e.holiday).map((e) => [e.title, e.calendar])).toEqual([
      ["Founders Day", "Holidays"],
    ]);
    expect(result.days[0]?.events.every((e) => !e.holiday)).toBe(true);
  });

  it("lists every shared calendar, even one with nothing booked", async () => {
    connect();
    const { fetchFn } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    const result = await calendar.range(undefined, 7, now);
    if (result.status !== "ok") throw new Error(result.status);
    expect(result.calendars).toEqual([
      { id: "home@example.com", name: "Home", color: "#4a90d9" },
      { id: "work@example.com", name: "Alex at work", color: "#d94a4a" },
      { id: HOLIDAYS, name: "Holidays", color: "#0b8043" },
      { id: "family@example.com", name: "Family", color: "#888888" },
    ]);
  });

  it("remembers every calendar that holds a shared event", async () => {
    connect();
    const { fetchFn } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    const result = await calendar.range(undefined, 7, now);
    if (result.status !== "ok") throw new Error(result.status);
    const ids = new Map(result.days[0]?.events.map((e) => [e.title, e.calendarIds]));
    expect(ids.get("Dinner with friends")).toEqual(["home@example.com", "work@example.com"]);
    expect(ids.get("Busy")).toEqual(["home@example.com"]);
  });

  it("marks busy-only and private events", async () => {
    connect();
    const { fetchFn } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    const result = await calendar.range(undefined, 7, now);
    if (result.status !== "ok") throw new Error(result.status);
    const flags = (day: number) =>
      result.days[day]?.events.map((e) => [e.title, e.busyOnly, e.private]);
    // The untitled event on a full-detail calendar is private.
    expect(flags(0)).toEqual([
      ["Working from home", false, false],
      ["Dinner with friends", false, false],
      ["Busy", false, true],
    ]);
    expect(flags(1)).toEqual([
      ["Founders Day", false, false],
      ["Busy", true, false],
      ["Surprise party planning", false, true],
    ]);
  });

  it("flags overlaps, but not with events marked free", async () => {
    connect();
    const { fetchFn } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    const result = await calendar.range(undefined, 7, now);
    if (result.status !== "ok") throw new Error(result.status);
    const byTitle = new Map(result.days[0]?.events.map((e) => [e.title, e.overlapsWith.length]));
    expect(byTitle.get("Dinner with friends")).toBe(1);
    expect(byTitle.get("Busy")).toBe(1);
    expect(byTitle.get("Working from home")).toBe(0);
  });

  it("skips Cody's own empty calendar and reuses the access token", async () => {
    connect();
    const { fetchFn, calls } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    await calendar.range(undefined, 7, now);
    await calendar.range(undefined, 3, now);
    expect(calls.filter((c) => c === TOKEN_URL)).toHaveLength(1);
    expect(calls.some((c) => c.includes("cody%40example.com"))).toBe(false);
  });

  it("answers repeat requests from its cache", async () => {
    connect();
    const { fetchFn, calls } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    await calendar.range(undefined, 7, now);
    const before = calls.length;
    await calendar.range(undefined, 7, now);
    expect(calls.length).toBe(before);
  });

  it("asks Google again once the cache expires", async () => {
    connect();
    const { fetchFn, calls } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    const clock = vi.spyOn(Date, "now");
    try {
      clock.mockReturnValue(1_000_000);
      await calendar.range(undefined, 7, now);
      const before = calls.length;
      clock.mockReturnValue(1_000_000 + CACHE_MS);
      await calendar.range(undefined, 7, now);
      expect(calls.length).toBeGreaterThan(before);
    } finally {
      clock.mockRestore();
    }
  });

  it("starts a range on the date it is given", async () => {
    connect();
    const { fetchFn } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    const result = await calendar.range("2026-12-06", 7, now);
    if (result.status !== "ok") throw new Error(result.status);
    expect(result.days.map((d) => d.date)).toEqual([
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
    ]);
    expect(result.days[1]?.events.map((e) => e.title)).toContain("Dinner with friends");
  });

  it("asks Google for whole family days across a daylight saving change", async () => {
    connect();
    const { fetchFn, urls } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    // Clocks go back on November 1, 2026: midnight is 07:00 UTC before, 08:00 after.
    const result = await calendar.range("2026-10-25", 14, now);
    if (result.status !== "ok") throw new Error(result.status);
    expect(result.days).toHaveLength(14);
    expect(result.days.at(-1)?.date).toBe("2026-11-07");
    const asked = new URL(urls.find((u) => u.includes("/events?")) ?? "");
    expect(asked.searchParams.get("timeMin")).toBe("2026-10-25T07:00:00.000Z");
    expect(asked.searchParams.get("timeMax")).toBe("2026-11-08T08:00:00.000Z");
  });

  it("caches each range on its own", async () => {
    connect();
    const { fetchFn, calls } = fakeGoogle();
    const calendar = calendarFor(googleFor(client, tokenFile, fetchFn), TZ);
    await calendar.range("2026-12-06", 7, now);
    const afterWeek = calls.length;
    await calendar.range("2026-11-29", 35, now);
    expect(calls.length).toBeGreaterThan(afterWeek);
    const afterMonth = calls.length;
    await calendar.range("2026-12-06", 7, now);
    await calendar.range("2026-11-29", 35, now);
    expect(calls.length).toBe(afterMonth);
  });
});

describe("GET /api/calendar", () => {
  function appWith(calendar: Calendar) {
    const db = openDb(":memory:");
    const alex = repo.createUser(
      db,
      { userId: null, via: "system" },
      { name: "Alex", tailscaleLogin: "alex@example.com" },
    );
    const app = createApp(db, testConfig, memoryNotifier(), calendar);
    const get = (path: string) =>
      app.request(path, { headers: { "tailscale-user-login": alex.tailscaleLogin ?? "" } });
    return { get };
  }

  type Asked = { from: string | undefined; days: number };
  const stub = (answer: CalendarResponse, seen: Asked[] = []): Calendar => ({
    eventsBetween: async () => [],
    yearAhead: async () => ({ from: "2026-12-07", to: "2027-12-07", events: [] }),
    details: async () => ({ status: "not-found" }),
    range: async (from, days) => {
      seen.push({ from, days });
      return answer;
    },
  });

  it("returns the next 7 days by default", async () => {
    const seen: Asked[] = [];
    const { get } = appWith(stub({ status: "ok", calendars: [], days: [] }, seen));
    const res = await get("/api/calendar");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", calendars: [], days: [] });
    expect(seen).toEqual([{ from: undefined, days: 7 }]);
  });

  it("passes a start date and up to 42 days through", async () => {
    const seen: Asked[] = [];
    const { get } = appWith(stub({ status: "ok", calendars: [], days: [] }, seen));
    expect((await get("/api/calendar?from=2026-04-26&days=42")).status).toBe(200);
    expect(seen).toEqual([{ from: "2026-04-26", days: 42 }]);
  });

  it("refuses a start that is not a real date", async () => {
    const { get } = appWith(stub({ status: "ok", calendars: [], days: [] }));
    expect((await get("/api/calendar?from=2026-02-30")).status).toBe(400);
    expect((await get("/api/calendar?from=tomorrow")).status).toBe(400);
  });

  it("passes the setup state through", async () => {
    const { get } = appWith(stub({ status: "not-connected" }));
    expect(await (await get("/api/calendar")).json()).toEqual({ status: "not-connected" });
  });

  it("refuses a range outside 1 to 42 days", async () => {
    const { get } = appWith(stub({ status: "ok", calendars: [], days: [] }));
    expect((await get("/api/calendar?days=0")).status).toBe(400);
    expect((await get("/api/calendar?days=43")).status).toBe(400);
  });

  it("needs a known person", async () => {
    const { get } = appWith(stub({ status: "ok", calendars: [], days: [] }));
    expect((await get("/api/calendar")).status).toBe(200);
    const db = openDb(":memory:");
    const app = createApp(
      db,
      testConfig,
      memoryNotifier(),
      stub({ status: "ok", calendars: [], days: [] }),
    );
    expect((await app.request("/api/calendar")).status).toBe(401);
  });
});
