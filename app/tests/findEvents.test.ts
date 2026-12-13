// Finding events up to a year ahead (issue 205), with a fake Google.
// Invented calendars and events. No real family data in this repository.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { codyTools } from "../server/agent/tools.ts";
import { type Calendar, calendarFor, YEAR_CACHE_MS } from "../server/calendar.ts";
import { type Db, openDb } from "../server/db.ts";
import { type FoundEvents, findEvents, MAX_FOUND } from "../server/findEvents.ts";
import { GoogleAccessLost, googleFor, saveToken, TOKEN_URL } from "../server/google.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import { yearAfter } from "../shared/calendarDates.ts";

const TZ = "America/Los_Angeles";
// Monday, December 7, 2026, at 7 a.m. in Los Angeles.
const NOW = new Date("2026-12-07T15:00:00Z");

type Item = Record<string, unknown> & { id: string };

const allDay = (id: string, summary: string, start: string, end: string, more = {}): Item => ({
  id,
  summary,
  start: { date: start },
  end: { date: end },
  ...more,
});
const timed = (id: string, summary: string | undefined, start: string, end: string, more = {}) => ({
  id,
  ...(summary === undefined ? {} : { summary }),
  start: { dateTime: start },
  end: { dateTime: end },
  ...more,
});

/** Occurrences of one repeating event, as Google sends them, one a week. */
function weekly(id: string, summary: string, first: string, count: number): Item[] {
  return Array.from({ length: count }, (_, i) => {
    const start = new Date(Date.parse(first) + i * 7 * 86_400_000);
    const stamp = start.toISOString().replace(/[-:]|\.000/g, "");
    return timed(
      `${id}_${stamp}`,
      summary,
      start.toISOString(),
      new Date(start.getTime() + 3_600_000).toISOString(),
      { recurringEventId: id, iCalUID: `${id}@google.com` },
    );
  });
}

let dir: string;
let home: Item[];
let work: Item[];
let family: Item[];
let urls: string[];
let calendar: Calendar;

/** Three shared calendars. Family shares only free and busy times. */
const fakeFetch = (async (input: string | URL | Request) => {
  const url = String(input);
  urls.push(url);
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  if (url === TOKEN_URL) return json({ access_token: "a", expires_in: 3600 });
  if (url.endsWith("/users/me/calendarList")) {
    return json({
      items: [
        { id: "family@example.com", summary: "Family", accessRole: "freeBusyReader" },
        { id: "home@example.com", summary: "Home", accessRole: "reader" },
        { id: "work@example.com", summary: "Work", accessRole: "reader" },
      ],
    });
  }
  // Two items a page, so every read follows Google's page tokens.
  const items = url.includes("/home%40") ? home : url.includes("/work%40") ? work : family;
  const at = Number(new URL(url).searchParams.get("pageToken") ?? 0);
  return json({
    items: items.slice(at, at + 2),
    ...(at + 2 < items.length ? { nextPageToken: String(at + 2) } : {}),
  });
}) as typeof fetch;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "cody-find-"));
  const tokenFile = join(dir, "google-token.json");
  saveToken(tokenFile, { refreshToken: "r", scopes: [] });
  home = [];
  work = [];
  family = [];
  urls = [];
  const client = { clientId: "id", clientSecret: "secret" };
  calendar = calendarFor(googleFor(client, tokenFile, fakeFetch), TZ);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const find = (words: string, dates: { firstDate?: string; lastDate?: string } = {}, now = NOW) =>
  findEvents(calendar, TZ, { words, ...dates }, now);
/** The matches, or a failure with the line that came back instead. */
async function found(...args: Parameters<typeof find>): Promise<FoundEvents> {
  const answer = await find(...args);
  if (typeof answer === "string") throw new Error(answer);
  return answer;
}
const titles = async (...args: Parameters<typeof find>) =>
  (await found(...args)).events.map((e) => e.title);

describe("findEvents", () => {
  it("finds an event months away", async () => {
    home = [
      timed("1", "Dentist", "2026-12-09T09:00:00-08:00", "2026-12-09T10:00:00-08:00"),
      allDay("2", "Beach trip", "2027-06-10", "2027-06-18"),
      timed("3", "Piano recital", "2027-05-20T18:00:00-07:00", "2027-05-20T19:30:00-07:00"),
    ];
    expect(await find("the trip")).toEqual({
      events: [
        {
          title: "Beach trip",
          date: "2027-06-10 to 2027-06-17",
          time: "All day",
          calendar: "Home",
        },
      ],
    });
    expect((await found("recital")).events).toEqual([
      {
        title: "Piano recital",
        date: "2027-05-20",
        time: "6:00 PM to 7:30 PM",
        calendar: "Home",
      },
    ]);
  });

  it("asks Google for 12 months of whole family days", async () => {
    await find("trip");
    const asked = new URL(urls.find((u) => u.includes("/events?")) ?? "");
    expect(asked.searchParams.get("timeMin")).toBe("2026-12-07T08:00:00.000Z");
    expect(asked.searchParams.get("timeMax")).toBe("2027-12-08T08:00:00.000Z");
  });

  it("returns a repeating event once, with its next date", async () => {
    home = weekly("swim", "Swim class", "2026-12-08T01:00:00Z", 40);
    expect(await find("swim")).toEqual({
      events: [
        {
          title: "Swim class",
          date: "2026-12-07",
          time: "5:00 PM to 6:00 PM",
          calendar: "Home",
          repeats: true,
        },
      ],
    });
    // After today's class, the next one is a week away.
    const tonight = new Date("2026-12-08T05:00:00Z");
    expect((await found("swim", {}, tonight)).events[0]?.date).toBe("2026-12-14");
    // Asked about later dates, it gives the first one there.
    const spring = await found("swim", { firstDate: "2027-03-02" });
    expect(spring.events.map((e) => e.date)).toEqual(["2027-03-08"]);
  });

  it("keeps one repeating event together across calendars and a changed rule", async () => {
    const [first, second, third] = weekly("swim", "Swim class", "2026-12-08T01:00:00Z", 3);
    // Google starts a new series for "this and following events".
    const split = {
      recurringEventId: "swim_R20261222T010000",
      iCalUID: "swim_R20261222T010000@google.com",
    };
    home = [first as Item, second as Item, { ...(third as Item), ...split }];
    work = [second as Item];
    expect((await found("swim")).events).toHaveLength(1);
    expect(new Set((await calendar.yearAhead(NOW)).events.map((e) => e.seriesId))).toEqual(
      new Set(["swim@google.com"]),
    );
  });

  it("returns the 20 soonest of many matches and counts the rest", async () => {
    home = Array.from({ length: 27 }, (_, i) => {
      const day = `2027-03-${String(27 - i).padStart(2, "0")}`;
      return timed(`g${i}`, `Game ${27 - i}`, `${day}T10:00:00-08:00`, `${day}T11:00:00-08:00`);
    });
    const answer = await found("game");
    expect(answer.events).toHaveLength(MAX_FOUND);
    expect(answer.events[0]?.date).toBe("2027-03-01");
    expect(answer.events.at(-1)?.date).toBe("2027-03-20");
    expect(answer.more).toBe(7);
  });

  it("caps the size of the answer, however long the titles are", async () => {
    const long = `Game ${"a very long title 🎉 ".repeat(50)}`;
    home = Array.from({ length: 60 }, (_, i) =>
      timed(`g${i}`, `${long}${i}`, "2027-03-01T10:00:00-08:00", "2027-03-04T11:00:00-08:00", {
        recurringEventId: `g${i}`,
        location: "12 Invented Street ".repeat(50),
        description: "Invented notes ".repeat(500),
        attendees: [{ email: "guest@example.com" }],
      }),
    );
    const text = JSON.stringify(await find("game"));
    expect(text.length).toBeLessThan(5000);
    // The fields are pinned: location, notes and guests must not reach the
    // model without a separate decision (issue 77).
    const answer = await found("game");
    expect(Object.keys(answer.events[0] ?? {})).toEqual([
      "title",
      "date",
      "time",
      "calendar",
      "repeats",
    ]);
    expect(text).not.toMatch(/Invented|guest/);
  });

  it("says in one short line that nothing matches, and how far it looked", async () => {
    home = [allDay("2", "Beach trip", "2027-06-10", "2027-06-18")];
    const line = await find("wedding");
    expect(line).toBe(
      'No event title matches "wedding" from 2026-12-07 to 2027-12-07. Busy and private events can\'t be searched.',
    );
    expect(await find("trip", { lastDate: "2027-03-01" })).toContain(
      "from 2026-12-07 to 2027-03-01",
    );
    expect(await find("?!")).toContain("No event title matches");
    expect(String(await find("wedding ".repeat(200))).length).toBeLessThan(250);
  });

  it("never returns busy-only or private events", async () => {
    const at = ["2027-02-01T18:00:00-08:00", "2027-02-01T19:00:00-08:00"] as const;
    family = [timed("1", undefined, ...at), timed("2", "Party on a busy calendar", ...at)];
    home = [
      timed("3", undefined, ...at),
      timed("4", "Surprise party", ...at, { visibility: "private" }),
      timed("5", "Party talk", ...at, { visibility: "confidential" }),
    ];
    expect(typeof (await find("party"))).toBe("string");
    expect(typeof (await find("busy"))).toBe("string");
    expect((await calendar.yearAhead(NOW)).events).toEqual([]);
  });

  it("hides an event that one calendar marks private and another shows", async () => {
    const at = ["2027-02-01T18:00:00-08:00", "2027-02-01T19:00:00-08:00"] as const;
    const uid = { iCalUID: "party@example" };
    home = [timed("1", "Surprise party", ...at, uid)];
    // The same instant, as a calendar kept in New York time writes it.
    const east = ["2027-02-01T21:00:00-05:00", "2027-02-01T22:00:00-05:00"] as const;
    work = [timed("1", undefined, ...east, { ...uid, visibility: "private" })];
    expect(typeof (await find("party"))).toBe("string");
  });

  it("finds an event that is busy-only on one calendar and full on another", async () => {
    const at = ["2027-02-01T18:00:00-08:00", "2027-02-01T19:00:00-08:00"] as const;
    const uid = { iCalUID: "picnic@example" };
    family = [timed("1", undefined, ...at, { ...uid, visibility: "private" })];
    home = [timed("1", "Picnic", ...at, uid)];
    expect((await found("picnic")).events.map((e) => e.calendar)).toEqual(["Home"]);
  });

  it("matches whole words from their start, in any order and spelling", async () => {
    home = [
      allDay("1", "Trip to Café Lumière", "2027-01-05", "2027-01-06"),
      allDay("2", "Strip the beds", "2027-01-06", "2027-01-07"),
      allDay("3", "Robin's birthday", "2027-01-07", "2027-01-08"),
    ];
    expect(await titles("trips")).toEqual(["Trip to Café Lumière"]);
    expect(await titles("cafe trip")).toEqual(["Trip to Café Lumière"]);
    expect(await titles("ROBIN birthdays")).toEqual(["Robin's birthday"]);
    expect(typeof (await find("robin trip"))).toBe("string");
  });

  it("keeps to the dates given, and includes an event already under way", async () => {
    home = [
      allDay("1", "Trip north", "2026-12-05", "2026-12-09"),
      allDay("2", "Trip south", "2027-02-10", "2027-02-12"),
      allDay("3", "Trip east", "2027-04-10", "2027-04-12"),
    ];
    expect(await titles("trip")).toEqual(["Trip north", "Trip south", "Trip east"]);
    expect(await titles("trip", { firstDate: "2027-02-11", lastDate: "2027-04-09" })).toEqual([
      "Trip south",
    ]);
    // A date in the past or beyond 12 months is moved to the nearest one it can read.
    expect(await titles("trip", { firstDate: "2020-01-01", lastDate: "2030-01-01" })).toHaveLength(
      3,
    );
    expect(await find("trip", { firstDate: "2028-01-01" })).toContain(
      "from 2026-12-07 to 2027-12-07",
    );
  });
});

describe("yearAhead", () => {
  it("reads Google once in 10 minutes, even for two questions at once", async () => {
    const clock = vi.spyOn(Date, "now");
    try {
      clock.mockReturnValue(1_000_000);
      await Promise.all([find("trip"), find("dentist")]);
      const once = urls.length;
      expect(urls.filter((u) => u.endsWith("/calendarList"))).toHaveLength(1);
      clock.mockReturnValue(1_000_000 + YEAR_CACHE_MS - 1);
      await find("trip");
      expect(urls).toHaveLength(once);
      clock.mockReturnValue(1_000_000 + YEAR_CACHE_MS);
      await find("trip");
      expect(urls.length).toBeGreaterThan(once);
    } finally {
      clock.mockRestore();
    }
  });

  it("leaves the Calendar page's cache alone", async () => {
    await calendar.range(undefined, 7, NOW);
    const before = urls.length;
    await find("trip");
    expect(urls.length).toBeGreaterThan(before);
    const after = urls.length;
    await calendar.range(undefined, 7, NOW);
    expect(urls).toHaveLength(after);
  });

  it("tries again after a read that failed", async () => {
    let down = true;
    const google = {
      get: async () => {
        if (down) throw new GoogleAccessLost("refused");
        return { items: [] } as never;
      },
    };
    const flaky = calendarFor(google, TZ);
    await expect(flaky.yearAhead(NOW)).rejects.toThrow("refused");
    down = false;
    expect((await flaky.yearAhead(NOW)).events).toEqual([]);
  });

  it("ends on the same date next year, or February 28 after a leap day", () => {
    expect(yearAfter("2026-12-07")).toBe("2027-12-07");
    expect(yearAfter("2028-02-29")).toBe("2029-02-28");
  });
});

describe("the calendar tools", () => {
  let db: Db;
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    db = openDb(":memory:");
  });
  afterEach(() => vi.useRealTimers());

  function tool(name: string, cal = calendar) {
    const user = repo.createUser(
      db,
      { userId: null, via: "system" },
      { name: "Alex", tailscaleLogin: "alex@example.com" },
    );
    const list = codyTools({ db, timezone: TZ, notifier: memoryNotifier(), calendar: cal, user });
    const one = list.find((t) => t.name === name);
    if (!one) throw new Error(`no tool ${name}`);
    const call = async (args: Record<string, unknown>) => {
      // biome-ignore lint/suspicious/noExplicitAny: each tool checks its own input
      const result = await one.handler(args as any, undefined);
      const text = (result.content[0] as { text: string }).text;
      return { text, error: result.isError === true };
    };
    return { call, input: z.object(one.inputSchema as z.ZodRawShape) };
  }

  it("find_events sends the matches and nothing is stored", async () => {
    home = [allDay("2", "Beach trip", "2027-06-10", "2027-06-18")];
    const { call } = tool("find_events");
    const before = db.prepare("SELECT total_changes() AS n").get();
    const { text } = await call({ words: "trip", first_date: "2027-06-01" });
    expect(JSON.parse(text).events).toHaveLength(1);
    expect(db.prepare("SELECT total_changes() AS n").get()).toEqual(before);
  });

  it("find_events says why the calendar can't be read", async () => {
    const lost: Calendar = {
      ...calendar,
      yearAhead: async () => {
        throw new GoogleAccessLost("refused");
      },
    };
    expect(await tool("find_events", lost).call({ words: "trip" })).toEqual({
      text: "The calendar isn't available: access-lost.",
      error: true,
    });
  });

  it("read_calendar starts on a date when given one, for 14 days at most", async () => {
    home = [allDay("2", "Beach trip", "2027-06-10", "2027-06-18")];
    const { call, input } = tool("read_calendar");
    const days = JSON.parse((await call({ from: "2027-06-09", days: 2 })).text);
    expect(days.map((d: { date: string }) => d.date)).toEqual(["2027-06-09", "2027-06-10"]);
    expect(days[1].events[0].title).toBe("Beach trip");
    const today = JSON.parse((await call({})).text);
    expect(today).toHaveLength(7);
    expect(today[0].date).toBe("2026-12-07");
    expect(input.safeParse({ from: "2027-06-09", days: 14 }).success).toBe(true);
    expect(input.safeParse({ from: "2027-06-09", days: 15 }).success).toBe(false);
    expect(input.safeParse({ from: "2027-02-30" }).success).toBe(false);
  });
});
