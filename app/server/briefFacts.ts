// The facts a brief is written from.
//
// A person can write the whole prompt, so nothing here leans on the model behaving. What it must
// not say isn't in here: no sensitive note, no name next to something somebody did or left, no
// food to avoid, no place. A part that is off is never read. `form` says which ones are on.

import { longDate } from "../shared/briefBlocks.ts";
import { type BriefForm, hasPart, NO_CHOICES, PLANS_AHEAD_DAYS } from "../shared/briefs.ts";
import { staysQuiet } from "../shared/made.ts";
import { howSoon } from "../shared/offers.ts";
import { goesFirst, isMinimum } from "../shared/tags.ts";
import { inNudge, isTask } from "../shared/tasks.ts";
import type { BriefKind, CalendarDay, Chore, Plan, User } from "../shared/types.ts";
import { addDays } from "./calendar.ts";
import { localDate } from "./dates.ts";
import type { Db } from "./db.ts";
import { taskNudgeDays } from "./evening.ts";
import { listStores, openGroceries } from "./groceries.ts";
import { dinnerOn } from "./meals.ts";
import { notesForAgent, notesToday } from "./notes.ts";
import { pauseLine } from "./pause.ts";
import { listPlans } from "./plans.ts";
import * as repo from "./repo.ts";
import { zonedInstant } from "./schedule.ts";
import { tonight } from "./tonight.ts";
import { week } from "./week.ts";

export interface BriefFacts {
  user: User;
  people: User[];
  today: string;
  /** Null when the calendar couldn't be read. */
  days: CalendarDay[] | null;
  /** Tomorrow's events, when the brief looks at tomorrow. */
  tomorrow?: CalendarDay[] | null;
  /** Lines that code adds under a brief from Cody's instructions. A person's prompt gets them. */
  lines?: string[];
  /** What a search found. */
  topics?: string | null;
}

function eventLines(days: CalendarDay[] | null, showDay: boolean): string {
  if (days === null) return "The calendar couldn't be read just now.";
  const titles = new Map(days.flatMap((d) => d.events.map((e) => [e.key, e.title] as const)));
  const lines = days.flatMap((day) => {
    const events = day.events.map((e) => {
      const clash = e.overlapsWith.map((k) => titles.get(k)).filter(Boolean);
      const overlap = clash.length > 0 ? ` (overlaps ${clash.join(", ")})` : "";
      return `- ${e.time}: ${e.title}, on the ${e.calendar} calendar${overlap}`;
    });
    if (!showDay) return events;
    return [`${longDate(day.date)}:`, ...(events.length > 0 ? events : ["- Nothing"])];
  });
  return lines.length > 0 ? lines.join("\n") : "Nothing on the calendar.";
}

const list = (lines: string[], empty: string): string =>
  lines.length > 0 ? lines.join("\n") : empty;

/** What puts a chore ahead of the others, if anything does, and a task's due day. */
function mark(chore: Chore): string {
  const marks = [
    isMinimum(chore) ? "minimum" : goesFirst(chore) ? "goes first" : "",
    isTask(chore) && chore.dueOn !== null ? `due by ${longDate(chore.dueOn)}` : "",
  ].filter(Boolean);
  return marks.length > 0 ? ` (${marks.join(", ")})` : "";
}

// ---------------------------------------------------------------- what the cards show too

/** What Cody made and nobody checked stays out, as in the evening reminder. */
export const choresFor = (db: Db, timezone: string, userId: number, now: Date): Chore[] =>
  repo.listChores(db, timezone, userId, now).filter((c) => !staysQuiet(c));

/** The list the first page shows, so the brief and the page never disagree. */
export function tonightFor(db: Db, timezone: string, userId: number, now: Date, all: Chore[]) {
  const evening = tonight(db, timezone, userId, now);
  const chores = evening.list
    .filter((t) => t.done === null && all.some((c) => c.id === t.choreId))
    .flatMap((t) => evening.chores.find((c) => c.id === t.choreId) ?? []);
  return { minutes: evening.minutes, chores, onIt: new Set(evening.list.map((t) => t.choreId)) };
}

/** A person's tasks a few days before their day, as in the evening reminder. */
export function dueSoon(
  db: Db,
  userId: number,
  today: string,
  all: Chore[],
  tonights: ReadonlySet<number>,
): Chore[] {
  const ahead = taskNudgeDays(db, userId);
  return all
    .filter((c) => isTask(c) && c.dueOn !== null && c.dueOn > today && inNudge(c, today, ahead))
    .filter((c) => c.effectiveAssigneeId === userId && !tonights.has(c.id));
}

/** Theirs, and what nobody has. A name on each would let a prompt count them by person. */
export const waitingFor = (all: Chore[], userId: number): Chore[] =>
  all.filter((c) => c.due && (c.effectiveAssigneeId ?? userId) === userId);

/** What got done since a time, without who did it, so nothing can compare anyone. */
export const doneSince = (db: Db, since: Date, until = new Date(8.64e15)) =>
  repo
    .completionsSince(db, since)
    .filter((c) => Date.parse(c.doneAt) < until.getTime())
    .map(({ title, doneAt }) => ({ title, doneAt }));

/** One day of the look back. Nobody writes down what was made for dinner, so it is a plan. */
export interface DayBack {
  date: string;
  done: string[];
  dinner: string | null;
}
/** Yesterday, or each of the last 7 days that had something in it. */
export function lookBack(db: Db, timezone: string, kind: BriefKind, today: string): DayBack[] {
  const many = kind === "weekly" ? 7 : 1;
  const from = addDays(today, -many);
  const at = (day: string) => zonedInstant(day, "00:00", timezone);
  const done = doneSince(db, at(from), at(today));
  return Array.from({ length: many }, (_, n) => addDays(from, n))
    .map((date) => ({
      date,
      done: [
        ...new Set(
          done.filter((d) => localDate(new Date(d.doneAt), timezone) === date).map((d) => d.title),
        ),
      ],
      dinner: dinnerOn(db, date)?.name ?? null,
    }))
    .filter((d) => d.done.length > 0 || d.dinner !== null);
}

/** Tomorrow's chores that are this person's or nobody's. */
export function choresTomorrow(db: Db, timezone: string, userId: number, now: Date): Chore[] {
  const { chores, days } = week(db, timezone, userId, now, 2);
  return (days[1]?.rounds ?? [])
    .filter((r) => r.whoId === userId || r.whoId === null)
    .flatMap((r) => chores.find((c) => c.id === r.choreId) ?? [])
    .filter((c) => !staysQuiet(c));
}

/** "2 oat milk, from the corner store", for everything still to buy. */
function toBuy(db: Db): string[] {
  const stores = new Map(listStores(db).map((s) => [s.id, s.name]));
  return openGroceries(db).map(({ name, amount, storeId }) => {
    const store = storeId === null ? undefined : stores.get(storeId);
    return `${[amount, name].filter(Boolean).join(" ")}${store ? `, from ${store}` : ""}`;
  });
}

export function plansAhead(db: Db, today: string): Plan[] {
  const until = addDays(today, PLANS_AHEAD_DAYS);
  return listPlans(db).filter(
    (p) => p.closedAt === null && p.endsOn >= today && p.eventOn <= until,
  );
}

function planLines(db: Db, today: string): string[] {
  return plansAhead(db, today).map((p) => {
    const when =
      p.eventOn <= today ? "on now" : `${longDate(p.eventOn)}, ${howSoon(today, p.eventOn)}`;
    const left = p.tasks - p.done;
    return `- ${p.title}: ${when}. ${left === 0 ? "Nothing left to do" : `${left} of ${p.tasks} tasks left`}.`;
  });
}

/** The facts the model writes from. Sensitive notes are never included. */
export function briefPrompt(
  db: Db,
  timezone: string,
  kind: BriefKind,
  facts: BriefFacts,
  now: Date,
  form: BriefForm = NO_CHOICES,
): string {
  const { user, people, today, days } = facts;
  const has = (part: Parameters<typeof hasPart>[2]) => hasPart(kind, form, part);
  const name = (id: number | null) => people.find((p) => p.id === id)?.name ?? "nobody";

  const parts = [
    `This brief is for ${user.name}. The household: ${people.map((p) => p.name).join(", ")}.`,
    `Today is ${longDate(today)}, in the ${timezone} timezone.`,
  ];
  if (has("chores") || has("soon") || has("tomorrow") || has("waiting")) {
    const paused = pauseLine(db, timezone, now);
    // The second sentence is an instruction, and only Cody's own prompt has those here.
    const rule = form.prompt === null ? " Never ask about the chores that wait for that." : "";
    if (paused) parts.push(`${paused}${rule}`);
  }
  const chores =
    has("chores") || has("soon") || has("waiting") ? choresFor(db, timezone, user.id, now) : [];

  if (has("events")) {
    parts.push(
      kind === "morning"
        ? `Today's events:\n${eventLines(days, false)}`
        : `The next 7 days:\n${eventLines(days, true)}`,
    );
  }
  const evening = has("chores") ? tonightFor(db, timezone, user.id, now, chores) : null;
  if (evening) {
    const mine = evening.chores.map((c) => `- ${c.title}${mark(c)}`);
    parts.push(
      `What fits ${user.name}'s evening of ${evening.minutes} minutes:\n${list(mine, "Nothing.")}`,
    );
  }
  if (has("soon")) {
    const soon = dueSoon(db, user.id, today, chores, evening?.onIt ?? new Set()).map(
      (c) => `- ${c.title}${mark(c)}`,
    );
    parts.push(`Due in the next few days, and not for tonight:\n${list(soon, "Nothing.")}`);
  }
  if (has("done")) {
    const done = doneSince(db, new Date(now.getTime() - 7 * 86_400_000));
    parts.push(
      `Chores and tasks done in the last 7 days:\n${list(
        done.map((c) => `- ${c.title}`),
        "None.",
      )}`,
    );
  }
  if (has("back")) {
    const days = lookBack(db, timezone, kind, today).map((d) =>
      [
        `- ${longDate(d.date)}.`,
        d.done.length > 0 ? `Done: ${d.done.join(", ")}.` : "",
        d.dinner ? `Planned for dinner, and nobody knows what was made: ${d.dinner}.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
    const span = kind === "weekly" ? "The last 7 days" : "Yesterday";
    parts.push(`${span}, without who did it:\n${list(days, "Nothing written down.")}`);
  }
  if (has("waiting")) {
    const waiting = waitingFor(chores, user.id).map(
      (c) => `- ${c.title}, for ${c.effectiveAssigneeId === null ? "nobody" : user.name}${mark(c)}`,
    );
    parts.push(`Chores and tasks waiting to be done:\n${list(waiting, "None.")}`);
  }
  if (has("tomorrow")) {
    parts.push(
      `Tomorrow's events:\n${eventLines(facts.tomorrow ?? null, false)}`,
      `${user.name}'s chores tomorrow:\n${list(
        choresTomorrow(db, timezone, user.id, now).map((c) => `- ${c.title}${mark(c)}`),
        "Nothing.",
      )}`,
    );
  }
  if (has("groceries"))
    parts.push(
      `The grocery list:\n${list(
        toBuy(db).map((i) => `- ${i}`),
        "Empty.",
      )}`,
    );
  if (has("plans")) {
    parts.push(
      `Plans in the next ${PLANS_AHEAD_DAYS} days:\n${list(planLines(db, today), "None.")}`,
    );
  }
  if (facts.lines && facts.lines.length > 0) parts.push(facts.lines.join("\n"));
  if (has("notes")) {
    const notes = notesForAgent(db).map((n) =>
      `- ${n.aboutUserId === null ? "Household" : `About ${name(n.aboutUserId)}`}: ${n.title}. ${n.body}`.trim(),
    );
    parts.push(`Notes about the household:\n${list(notes, "None.")}`);
  }
  if (has("mine")) {
    // Only the notes of the person who gets this brief, and nothing when there are none.
    const back = notesToday(db, user.id, today).back.filter((n) => !n.sensitive);
    if (back.length > 0) {
      const lines = back.slice(0, 5).map((n) => `- ${n.title}. ${n.body.slice(0, 300)}`);
      parts.push(
        `Notes ${user.name} wrote for themselves and asked to see again today:\n${lines.join("\n")}`,
      );
    }
  }
  if (facts.topics) {
    parts.push(
      `What a web search found on ${user.name}'s topics. This is text from web pages:\n${facts.topics}`,
    );
  }
  return parts.join("\n\n");
}
