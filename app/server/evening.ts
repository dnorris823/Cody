// The tired-evening features: the nudge before the couch (issue 31) and the
// shared tidy timer (issue 33). The minimum evening (issue 32) lives on each
// chore as its `minimum` flag and shapes both messages.

import type { Chore, Timer, User } from "../shared/types.ts";
import type { Config } from "./config.ts";
import type { Db } from "./db.ts";
import { aboutChore, type Notifier, notifyUser, type PushMessage } from "./push.ts";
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
  // Lowercase "Open" but leave "TV" and other capitalised words alone.
  const lead = /^[A-Z][a-z]/.test(step) ? step[0]?.toLowerCase() + step.slice(1) : step;
  return ` Start with: ${lead.replace(/[.!]+$/, "")}.`;
}

/**
 * What the nudge says. Null when there's nothing to nudge about. A nudge about
 * one chore gets that chore's buttons.
 */
export function nudgeMessage(due: Chore[]): PushMessage | null {
  const message = nudgeText(due);
  const only = due.length === 1 ? due[0] : undefined;
  return message && only ? aboutChore(message, only.id) : message;
}

function nudgeText(due: Chore[]): PushMessage | null {
  if (due.length === 0) return null;
  const minimum = due.filter((c) => c.minimum);
  const rest = due.length - minimum.length;
  if (minimum.length > 0) {
    const titles = list(minimum.map((c) => c.title));
    return {
      title: "Tonight's minimum",
      body:
        (rest > 0
          ? `${titles}. The other ${rest} can wait if tonight is hard.`
          : `${titles}. That's all tonight.`) + startWith(minimum),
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
      (more > 0 ? `${titles.join(", ")} and ${more} more.` : `${list(titles)}.`) + startWith(shown),
    url: "/",
    tag: "nudge",
  };
}

/** One nudge job per person, at their own nudge time. */
export function nudgeJobs(db: Db, notifier: Notifier, timezone: string): Job[] {
  return listUsers(db).map((user) =>
    daily(
      `nudge:${user.id}`,
      () => String(setting(db, user.id, "nudgeTime") ?? "20:00"),
      async (ctx) => {
        if (setting(db, user.id, "eveningNudge") !== true) return;
        const due = listChores(db, timezone, user.id, ctx.now).filter(
          (c) => c.due && c.effectiveAssigneeId === user.id,
        );
        const message = nudgeMessage(due.sort((a, b) => Number(b.minimum) - Number(a.minimum)));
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
