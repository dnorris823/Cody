// The tired-evening features: the nudge before the couch (issue 31) and the
// shared tidy timer (issue 33). The minimum evening (issue 32) is the
// built-in Minimum tag on a chore, and it shapes the nudge.

import { staysQuiet } from "../shared/made.ts";
import { byGoesFirst, goesFirst, isMinimum } from "../shared/tags.ts";
import { inNudge, upForGrabs } from "../shared/tasks.ts";
import type { Chore, Timer, User } from "../shared/types.ts";
import type { Config } from "./config.ts";
import { localDate } from "./dates.ts";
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
function startWith(chores: Chore[]): string {
  const step = chores.find((c) => c.firstStep)?.firstStep;
  if (!step) return "";
  return ` Start with: ${midSentence(step).replace(/[.!]+$/, "")}.`;
}

/** "Open the door" as "open the door". Leaves "TV" and other capitals alone. */
function midSentence(text: string): string {
  return /^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/** `Nobody has "Book the pet sitter" yet.` Empty when every task has someone. */
function nobodyHas(free: Chore[]): string {
  if (free.length === 0) return "";
  const shown = free.slice(0, 3).map((c) => `"${c.title}"`);
  const more = free.length - shown.length;
  return `Nobody has ${list(more > 0 ? [...shown, `${more} more`] : shown)} yet.`;
}

/**
 * What the nudge says. `due` is the person's own, and `free` is the tasks
 * nobody owns, which go to everyone (issue 198). Null when there's nothing to
 * nudge about. A nudge about one thing gets that thing's buttons.
 */
export function nudgeMessage(due: Chore[], free: Chore[] = []): PushMessage | null {
  const [mine, task] = [due[0], free[0]];
  if (!mine) {
    if (!task) return null;
    const message = { title: "Up for grabs", body: nobodyHas(free), url: "/", tag: "nudge" };
    return free.length === 1 ? aboutTaskToTake(message, task.id) : message;
  }
  const message = nudgeText(due, free);
  return due.length + free.length === 1 ? aboutChore(message, mine.id) : message;
}

function nudgeText(due: Chore[], free: Chore[]): PushMessage {
  const nobody = free.length > 0 ? ` ${nobodyHas(free)}` : "";
  const minimum = due.filter(isMinimum);
  // Other tags can go first too. They get named, and only the rest can wait.
  const next = due.filter((c) => goesFirst(c) && !isMinimum(c));
  const rest = due.length - minimum.length - next.length;
  if (minimum.length > 0) {
    const titles = list(minimum.map((c) => c.title));
    const then = next.length > 0 ? ` Then ${list(next.map((c) => midSentence(c.title)))}.` : "";
    return {
      title: "Tonight's minimum",
      body:
        (rest > 0
          ? `${titles}.${then} The other ${rest} can wait if tonight is hard.`
          : `${titles}.${then} That's all tonight.`) +
        nobody +
        startWith([...minimum, ...next]),
      url: "/",
      tag: "nudge",
    };
  }
  const shown = due.slice(0, 3);
  const titles = shown.map((c) => c.title);
  const more = due.length - shown.length;
  return {
    title: due.length === 1 ? "One thing tonight" : `${due.length} things tonight`,
    body:
      (more > 0 ? `${titles.join(", ")} and ${more} more.` : `${list(titles)}.`) +
      nobody +
      startWith(shown),
    url: "/",
    tag: "nudge",
  };
}

/** How many days before its due day a task joins this person's nudge and brief. */
export function taskNudgeDays(db: Db, userId: number): number {
  return Number(setting(db, userId, "taskNudgeDays"));
}

/** One nudge job per person, at their own nudge time. */
export function nudgeJobs(db: Db, notifier: Notifier, timezone: string): Job[] {
  return listUsers(db).map((user) =>
    daily(
      `nudge:${user.id}`,
      () => String(setting(db, user.id, "nudgeTime") ?? "20:00"),
      async (ctx) => {
        if (setting(db, user.id, "eveningNudge") !== true) return;
        const today = localDate(ctx.now, timezone);
        const days = taskNudgeDays(db, user.id);
        const ready = listChores(db, timezone, user.id, ctx.now).filter(
          (c) => inNudge(c, today, days) && !staysQuiet(c),
        );
        const due = ready.filter((c) => c.effectiveAssigneeId === user.id).sort(byGoesFirst);
        const message = nudgeMessage(due, upForGrabs(ready));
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
