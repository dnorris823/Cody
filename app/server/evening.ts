// The nudge before the couch (issue 31), which reads out tonight's list, and the shared
// tidy timer (issue 33).

import { addDays } from "../shared/calendarDates.ts";
import { minutesFor } from "../shared/load.ts";
import { staysQuiet } from "../shared/made.ts";
import { inNudge, isTask, upForGrabs } from "../shared/tasks.ts";
import { dayWord, lasts } from "../shared/tonightWords.ts";
import type { Chore, Timer, TonightChore, User } from "../shared/types.ts";
import type { Calendar } from "./calendar.ts";
import type { Config } from "./config.ts";
import { localDate, localMidnight } from "./dates.ts";
import type { Db } from "./db.ts";
import {
  aboutChore,
  aboutTaskToTake,
  type Notifier,
  notifyUser,
  type PushMessage,
} from "./push.ts";
import { isRunning, latestTimer, listChores, listUsers, resolveSettings } from "./repo.ts";
import { daily, type Job } from "./scheduler.ts";
import { tonight } from "./tonight.ts";

function setting(db: Db, userId: number, key: string) {
  return resolveSettings(db, userId).find((s) => s.key === key)?.effective;
}

function list(titles: string[]): string {
  if (titles.length <= 1) return titles.join("");
  return `${titles.slice(0, -1).join(", ")} and ${titles.at(-1)}`;
}

/**
 * "Start with: open the dishwasher." The first step of the first chore that
 * has one, so the nudge ends on a move small enough to make (issue 87).
 */
function startWith(chores: readonly Chore[]): string {
  const step = chores.find((c) => c.firstStep)?.firstStep;
  if (!step) return "";
  return `Start with: ${midSentence(step).replace(/[.!]+$/, "")}.`;
}

/** "Open the door" as "open the door". Leaves "TV" and other capitals alone. */
function midSentence(text: string): string {
  return /^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/** `Nobody has "Book the pet sitter" yet.` */
function nobodyHas(free: readonly Chore[]): string {
  const shown = free.slice(0, 3).map((c) => `"${c.title}"`);
  const more = free.length - shown.length;
  return `Nobody has ${list(more > 0 ? [...shown, `${more} more`] : shown)} yet.`;
}

/** What one person's evening holds, for the nudge. */
export interface Evening {
  /** YYYY-MM-DD in the family's timezone. */
  today: string;
  /** What is on their list and still to do, in Cody's order. */
  left: readonly Chore[];
  /** "8:00 Book club", for each event still to come tonight. */
  events?: readonly string[];
  /** Their tasks with a day close by that aren't on tonight's list. */
  soon?: readonly Chore[];
  /** What nobody has: tasks with no person, and chores for whoever gets to them. */
  free?: readonly Chore[];
}

/** How many of each kind the nudge names. A lock screen shows about four lines. */
const NAMED = { left: 4, events: 3, soon: 2 };

/**
 * What the nudge says: the events still to come, then tonight's list, then what else is
 * close. Each is a line of its own, because a phone cuts off the end first. Null when there
 * is nothing to do, whatever the calendar says. A nudge about one thing gets that thing's
 * buttons.
 */
export function nudgeMessage(evening: Evening): PushMessage | null {
  const { today, left, events = [], soon = [], free = [] } = evening;
  const all = [...left, ...soon, ...free];
  const [only] = all;
  if (!only) return null;
  const lines = [...events.slice(0, NAMED.events)];
  if (left.length > 0) {
    const names = left
      .slice(0, NAMED.left)
      .map((c, n) => (n === 0 ? c.title : midSentence(c.title)));
    const more = left.length - names.length;
    const minutes = left.reduce((sum, c) => sum + minutesFor(c), 0);
    lines.push(
      `Tonight, ${lasts(minutes)}: ${list(more > 0 ? [...names, `${more} more`] : names)}.`,
    );
  }
  if (soon.length > 0) {
    const day = ({ dueOn }: Chore) =>
      dueOn === null || dueOn <= today ? "today" : dayWord(dueOn, today);
    const names = soon.slice(0, NAMED.soon).map((c) => `${c.title}, ${day(c)}`);
    lines.push(`Due soon: ${names.join("; ")}.`);
  }
  if (free.length > 0) lines.push(nobodyHas(free));
  const step = startWith(left);
  if (step) lines.push(step);
  const message: PushMessage = {
    title: dayName(today),
    body: lines.join("\n"),
    url: "/",
    tag: "nudge",
  };
  if (all.length > 1) return message;
  // "I'll take it" on the phone is only for a task. A chore opens its card instead.
  if (free.length === 1) {
    return isTask(only)
      ? aboutTaskToTake(message, only.id)
      : { ...message, url: `/#chore-${only.id}` };
  }
  return aboutChore(message, only.id);
}

const dayName = (ymd: string): string =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });

/** What is left of one person's evening. Things Cody made that nobody checked stay quiet. */
function eveningOf(db: Db, timezone: string, userId: number, now: Date): Evening {
  const { date: today, chores, list, anyone } = tonight(db, timezone, userId, now);
  const byId = new Map(chores.map((c) => [c.id, c]));
  const named = (items: readonly TonightChore[]) =>
    items.flatMap((t) => {
      const chore = t.done === null ? byId.get(t.choreId) : undefined;
      return chore && !staysQuiet(chore) ? [chore] : [];
    });
  const left = named(list);
  const listed = new Set(list.map((t) => t.choreId));
  const days = taskNudgeDays(db, userId);
  const ready = listChores(db, timezone, userId, now).filter(
    (c) => inNudge(c, today, days) && !staysQuiet(c) && !listed.has(c.id),
  );
  const either = named(anyone);
  const eitherIds = new Set(either.map((c) => c.id));
  return {
    today,
    left,
    soon: ready.filter((c) => isTask(c) && c.dueOn !== null && c.effectiveAssigneeId === userId),
    free: [...either, ...upForGrabs(ready).filter((c) => !eitherIds.has(c.id))],
  };
}

/** How long the nudge waits for Google. The chores matter more than the events. */
const CALENDAR_WAIT_MS = 8000;

/** "8:00 Book club", for each event that starts later today. None when Google doesn't answer. */
async function eventsToCome(
  calendar: Calendar | undefined,
  timezone: string,
  now: Date,
): Promise<string[]> {
  if (!calendar) return [];
  const midnight = localMidnight(addDays(localDate(now, timezone), 1), timezone);
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<[]>((done) => {
    timer = setTimeout(() => done([]), CALENDAR_WAIT_MS);
  });
  try {
    const events = await Promise.race([calendar.eventsBetween(now, midnight), late]);
    return events
      .filter((e) => !e.allDay && !e.holiday && Date.parse(e.start) >= now.getTime())
      .map((e) => `${e.time.replace(/ .*/, "")} ${e.title}`);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** How many days before its due day a task joins this person's nudge and brief. */
export function taskNudgeDays(db: Db, userId: number): number {
  return Number(setting(db, userId, "taskNudgeDays"));
}

/** One nudge job per person, at their own nudge time. */
export function nudgeJobs(
  db: Db,
  notifier: Notifier,
  timezone: string,
  calendar?: Calendar,
): Job[] {
  return listUsers(db).map((user) =>
    daily(
      `nudge:${user.id}`,
      () => String(setting(db, user.id, "nudgeTime") ?? "20:00"),
      async (ctx) => {
        if (setting(db, user.id, "eveningNudge") !== true) return;
        const evening = eveningOf(db, timezone, user.id, ctx.now);
        // Nothing to do, so Google isn't asked either.
        if (!nudgeMessage(evening)) return;
        const events = await eventsToCome(calendar, timezone, ctx.now);
        const message = nudgeMessage({ ...evening, events });
        if (message) await notifyUser(db, notifier, user.id, message);
      },
    ),
  );
}

function clock(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/**
 * Tell everyone else a tidy started, then tell everyone when it ends.
 *
 * The end notice uses an in-process timer. If the server restarts mid-tidy
 * the end notice is lost, which is acceptable for a 15-minute nudge.
 */
export async function timerStarted(
  db: Db,
  notifier: Notifier,
  config: Config,
  by: User,
  timer: Timer,
): Promise<void> {
  const others = listUsers(db).filter((u) => u.id !== by.id);
  for (const user of others) {
    await notifyUser(db, notifier, user.id, {
      title: `${by.name} started a ${timer.minutes}-minute tidy`,
      body: `Join in? It ends at ${clock(timer.endsAt, config.timezone)}.`,
      url: "/",
      tag: `timer-${timer.id}`,
    });
  }
  const wait = Math.max(0, Date.parse(timer.endsAt) - Date.now());
  setTimeout(() => {
    const current = latestTimer(db);
    // Stopped early, or replaced: no end notice.
    if (!current || current.id !== timer.id || current.stoppedAt !== null) return;
    if (isRunning(current)) return;
    for (const user of listUsers(db)) {
      void notifyUser(db, notifier, user.id, {
        title: "Time's up",
        body: "That's the tidy done. You're off duty.",
        url: "/",
        tag: `timer-${timer.id}`,
      });
    }
  }, wait).unref();
}
