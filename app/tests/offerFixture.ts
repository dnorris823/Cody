// A fake calendar, a fake Agent SDK and a household for the plan offer tests
// (issue 206). Invented people and events only.

import type { Options } from "@anthropic-ai/claude-agent-sdk";
import { vi } from "vitest";
import type { QueryFn } from "../server/agent/chat.ts";
import { SORT_MODEL } from "../server/agent/sortEvents.ts";
import { createApp } from "../server/app.ts";
import type { Calendar, UpcomingEvent } from "../server/calendar.ts";
import { lookForEvents } from "../server/offerJob.ts";
import { listOfferRows, offersFor } from "../server/offers.ts";
import * as repo from "../server/repo.ts";
import { addDays, yearAfter } from "../shared/calendarDates.ts";
import type { SettingKey } from "../shared/settings.ts";
import type { Plan, PlanOffer, User } from "../shared/types.ts";
import { makeApp, testConfig } from "./helpers.ts";

export const tz = testConfig.timezone;
/** Monday. */
export const TODAY = "2027-05-03";

/** Midday in Los Angeles. */
export const noon = (ymd: string) => new Date(`${ymd}T20:00:00Z`);

const DRAFT = {
  title: "Beach trip",
  kind: "other",
  event_on: null,
  ends_on: null,
  note: null,
  tasks: [
    { n: 1, title: "Book the travel", days_before: 21 },
    { n: 2, title: "Unpack", days_after: 1 },
  ],
};

export function offerHome() {
  const t = makeApp();
  // A fake key in the right shape. Never a real one.
  const config = { ...testConfig, anthropicApiKey: "test-key" };
  /** The kind the fake model gives each title. */
  const kinds: Record<string, string> = {};

  /** What the fakes hold and what they were sent. Tests change and read it. */
  const world = {
    events: [] as UpcomingEvent[],
    /** Google's error, if it can't answer. */
    google: null as Error | null,
    /** Each sorting run. */
    sorted: [] as Array<{ prompt: string; options: Options }>,
    /** The prompt of each draft. */
    drafted: [] as string[],
    /** These replace the model's answers. */
    sortAnswer: null as string | null,
    draftAnswer: null as string | null,
  };

  const calendar: Calendar = {
    eventsBetween: async () => [],
    range: async () => ({ status: "not-connected" }),
    details: async () => ({ status: "not-found" }),
    // Like the real one: what is over has left, and it looks a year ahead.
    yearAhead: async (now = new Date()) => {
      if (world.google) throw world.google;
      const from = now.toISOString().slice(0, 10);
      const to = yearAfter(from);
      return { from, to, events: world.events.filter((e) => e.end > from && e.start <= to) };
    },
  };

  /** Answers both runs: the sorting one by its model, and any other as a draft. */
  const queryFn = ((params: { prompt: string; options: Options }) => {
    const sorting = params.options.model === SORT_MODEL;
    let text: string;
    if (sorting) {
      world.sorted.push(params);
      const answer = params.prompt.split("\n").map((line) => {
        const [, n, title] = /^(\d+)\. (.*?)(?: \(\d+ days\))?$/.exec(line) ?? [];
        return [n, kinds[title ?? ""] ?? "none"];
      });
      text = world.sortAnswer ?? JSON.stringify(Object.fromEntries(answer));
    } else {
      world.drafted.push(params.prompt);
      text = world.draftAnswer ?? JSON.stringify(DRAFT);
    }
    return (async function* () {
      yield { type: "assistant", message: { content: [{ type: "text", text }] } };
      yield {
        type: "result",
        subtype: "success",
        num_turns: 1,
        total_cost_usd: sorting ? 0.0002 : 0.04,
        usage: {
          input_tokens: 500,
          output_tokens: 50,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      };
    })();
  }) as unknown as QueryFn;

  /** An event that lasts whole days, and its kind once sorted. */
  function add(title: string, first: string, kind = "none", days = 1, more = {}): UpcomingEvent {
    kinds[title] = kind;
    const event: UpcomingEvent = {
      eventId: `event-${Object.keys(kinds).indexOf(title)}@google.com`,
      seriesId: null,
      key: `home/${title}`,
      calendarIds: ["home"],
      calendar: "Home",
      color: "#336699",
      title,
      allDay: true,
      start: first,
      end: addDays(first, days),
      time: "All day",
      free: false,
      holiday: false,
      private: false,
      busyOnly: false,
      overlapsWith: [],
      ...more,
    };
    world.events.push(event);
    return event;
  }

  /** Every occurrence of a repeating event. */
  function series(title: string, days: string[], kind = "none") {
    for (const day of days) add(title, day, kind, 1, { seriesId: `series-${title}` });
  }

  /** Put an event on another day, with a length in days. */
  function move(event: UpcomingEvent, first: string, days: number) {
    event.start = first;
    event.end = addDays(first, days);
  }

  const deps = { db: t.db, timezone: tz, calendar };

  /** The daily job on this day, which becomes today. */
  async function look(day = TODAY) {
    vi.setSystemTime(noon(day));
    await lookForEvents({ db: t.db, config, calendar, queryFn });
  }

  const titles = async (user: User) => (await offersFor(deps, user.id)).map((o) => o.title);
  const offer = async (user: User) => (await offersFor(deps, user.id))[0] as PlanOffer;
  const row = () => listOfferRows(t.db)[0];
  const set = (user: User | null, key: SettingKey, value: string | number) =>
    repo.setSetting(
      t.db,
      { userId: null, via: "system" },
      { userId: user?.id ?? null },
      key,
      value,
    );

  /** The API with the fakes plugged in. */
  async function call<T>(user: User, path: string, method = "GET", body?: unknown) {
    const app = createApp(t.db, config, t.notifier, calendar, queryFn, null);
    const res = await app.request(`/api${path}`, {
      method,
      headers: {
        "tailscale-user-login": user.tailscaleLogin ?? "",
        "content-type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
  }

  /** "Not this one" on the first offer this person sees. */
  const sayNo = async (user: User) =>
    call(user, `/plans/offers/${(await offer(user)).id}/hide`, "POST");

  /** Save a plan from the sheet an offer opened. */
  const save = (user: User, from: PlanOffer) =>
    call<Plan & { error: string }>(user, "/plans", "POST", {
      title: from.title,
      kind: from.kind,
      eventOn: from.eventOn,
      endsOn: from.endsOn,
      fromCody: true,
      tasks: [{ title: "Find the beach towels", dueOffset: -3 }],
      offer: { id: from.id, eventOn: from.eventOn },
    });

  const summaries = () => repo.listHistory(t.db, 500, t.alex.id).map((h) => h.summary);

  /** Everything in the database, to look for a word that shouldn't be there. */
  function everything(): string {
    const tables = t.db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as Array<{ name: string }>;
    return tables
      .map(({ name }) => JSON.stringify(t.db.prepare(`SELECT * FROM ${name}`).all()))
      .join("\n");
  }

  return {
    ...t,
    config,
    world,
    calendar,
    deps,
    add,
    series,
    move,
    look,
    titles,
    offer,
    row,
    set,
    call,
    sayNo,
    save,
    summaries,
    everything,
  };
}
