// Plans (issue 201): an event with a date, and the tasks to do for it. A task
// in a plan is an ordinary task, a row in `chores` with a `plan`. So points,
// steps, sessions and history work on it with no code of their own.

import { addDays } from "./calendarDates.ts";
import { byGoesFirst } from "./tags.ts";
import { isFinished, isUnowned } from "./tasks.ts";
import type { Chore, Plan, PlanCard, PlanKind } from "./types.ts";

/**
 * Where a plan's tasks show, apart from the plan's own page and its card on
 * Summary. This layout is a first try, so every such choice sits here. Turn one
 * on and that list treats a plan's tasks like any other task. A place that isn't
 * listed always shows them: the evening nudge, the briefs, the Family page with its
 * own "Up for grabs", the Calendar page, Me and an area's page.
 */
export const PLAN_TASKS_SHOW = {
  /** "Yours tonight" on Summary, and the minimum count at its top. */
  yoursTonight: false,
  /** "Up for grabs" on Summary. The card has the same button. */
  upForGrabs: false,
  /** Just one, which walks through the same list. */
  justOne: false,
  /** The Chores list as it opens. Its Plan filter can always ask for them. */
  choresList: false,
} as const satisfies Record<string, boolean>;

/** Whether `place` shows this chore. Anything outside a plan always shows. */
export function showsIn(place: keyof typeof PLAN_TASKS_SHOW, chore: Pick<Chore, "plan">): boolean {
  return chore.plan === null || PLAN_TASKS_SHOW[place];
}

export const PLAN_KIND_LABEL: Record<PlanKind, string> = {
  trip: "Trip",
  birthday: "Birthday",
  holiday: "Holiday",
  visitors: "Visitors",
  school: "School",
  other: "Something else",
};

/** How long before its due day a plan's task first shows, unless someone says. */
export const SHOW_DAYS_DEFAULT = 7;
/** The furthest a plan's task can be from the event, and the earliest it can show. */
export const PLAN_DAYS_MAX = 366;

/** How many tasks the Summary card names. The plan's page has the rest. */
export const CARD_TASKS = 3;
/** With nothing ready, the card still shows this many days before the event. */
export const CARD_DAYS = 7;

/** Whole days from one YYYY-MM-DD day to another. Negative when `to` is earlier. */
export function daysFrom(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** "3 weeks before", "10 days before", "On the day", "1 day after". */
export function offsetLabel(offset: number): string {
  if (offset === 0) return "On the day";
  const days = Math.abs(offset);
  const [n, unit] = days >= 14 && days % 7 === 0 ? [days / 7, "week"] : [days, "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"} ${offset < 0 ? "before" : "after"}`;
}

/** "21 days left", "Tomorrow", "Today", "On now" during a longer event, then "Over". */
export function daysLeftLabel(plan: Pick<Plan, "eventOn" | "endsOn">, today: string): string {
  const left = daysFrom(today, plan.eventOn);
  if (left > 1) return `${left} days left`;
  if (left === 1) return "Tomorrow";
  if (left === 0) return "Today";
  return today <= plan.endsOn ? "On now" : "Over";
}

/** Whether the event's last day has passed. Cody then asks once what to do with what is left. */
export function isOver(plan: Pick<Plan, "endsOn">, today: string): boolean {
  return today > plan.endsOn;
}

/**
 * A task nobody finished before its plan was over (issue 204). It is no longer
 * ready and never late. The plan's card asks about it instead. A task due after the
 * event, such as "Unpack", isn't one until its own day has passed too.
 */
export function isLeftover(
  chore: Pick<Chore, "plan" | "cadence" | "lastDoneAt" | "dueOn">,
  today: string,
): boolean {
  const { plan, dueOn } = chore;
  return (
    plan !== null && !isFinished(chore) && isOver(plan, today) && dueOn !== null && dueOn < today
  );
}

/** How an event that is over reads. A name fits where the kind says too little. */
const OVER: Partial<Record<PlanKind, string>> = {
  trip: "The trip",
  birthday: "The birthday",
  holiday: "The holiday",
  visitors: "The visit",
};

/** "The trip is over. 3 tasks are left." */
export function overLabel(plan: Pick<Plan, "title" | "kind" | "tasks" | "done">): string {
  const left = plan.tasks - plan.done;
  const over = `${OVER[plan.kind] ?? plan.title} is over.`;
  if (left > 0) return `${over} ${count(left)} ${left === 1 ? "is" : "are"} left.`;
  return plan.tasks === 0 ? over : `${over} Everything is done.`;
}

/** "June 12, 2027", or "June 12 to June 19, 2027" for more than one day. */
export function planDates(plan: Pick<Plan, "eventOn" | "endsOn">): string {
  const day = (ymd: string, withYear: boolean) =>
    new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      ...(withYear ? { year: "numeric" } : {}),
      timeZone: "UTC",
    });
  if (plan.eventOn === plan.endsOn) return day(plan.eventOn, true);
  const sameYear = plan.eventOn.slice(0, 4) === plan.endsOn.slice(0, 4);
  return `${day(plan.eventOn, !sameYear)} to ${day(plan.endsOn, true)}`;
}

const count = (n: number) => (n === 1 ? "1 task" : `${n} tasks`);

/** "dropped 3 tasks", "kept 1 task", "dropped 3 tasks and kept 1". Null for neither. */
export function leftoversLabel(dropped: number, kept: number): string | null {
  if (dropped === 0 && kept === 0) return null;
  if (dropped === 0) return `kept ${count(kept)}`;
  return `dropped ${count(dropped)}${kept === 0 ? "" : ` and kept ${kept}`}`;
}

/** "with 12 tasks", for a history line. Empty for none. */
export function withTasks(n: number): string {
  return n === 0 ? "" : ` with ${count(n)}`;
}

/**
 * What to ask before a plan goes: "Remove the plan and its 12 tasks? 3 are
 * done. The points stay." The plan's page asks it, and so does undo. The last
 * sentence is only for a person who sees points.
 */
export function removePlanQuestion(
  { tasks, done }: { tasks: number; done: number },
  showPoints: boolean,
): string {
  if (tasks === 0) return "Remove the plan? It has no tasks.";
  const its = tasks === 1 ? "its task" : `its ${tasks} tasks`;
  if (done === 0) return `Remove the plan and ${its}?`;
  const finished =
    done === tasks
      ? `${tasks === 1 ? "It is" : "All of them are"} done.`
      : `${done} ${done === 1 ? "is" : "are"} done.`;
  return `Remove the plan and ${its}? ${finished}${showPoints ? " The points stay." : ""}`;
}

/** Date order: by due day, then one with a "goes first" tag, then by name. */
export function byPlanOrder(a: Chore, b: Chore): number {
  return (
    (a.dueOn ?? "").localeCompare(b.dueOn ?? "") ||
    byGoesFirst(a, b) ||
    a.title.localeCompare(b.title) ||
    a.id - b.id
  );
}

/**
 * The plan's card on one person's Summary page. Null while it hides: the plan is
 * closed, or nothing in it is ready for this person or for anyone, and the event
 * is over a week away. `tasks` can hold other chores too.
 *
 * Once the event is over, the card asks everyone about the tasks that are left. A
 * plan with nothing left asks nothing and closes itself (issue 204).
 */
export function planCard(
  plan: Plan,
  tasks: readonly Chore[],
  viewerId: number,
  today: string,
  /** Just made from an offer, so its card takes the offer's place on everyone's page. */
  fresh = false,
): PlanCard | null {
  if (plan.closedAt !== null) return null;
  const over = isOver(plan, today);
  if (over && plan.done === plan.tasks) return null;
  const ready = tasks
    .filter(
      (c) =>
        c.plan?.id === plan.id && c.due && (c.effectiveAssigneeId === viewerId || isUnowned(c)),
    )
    .sort(byPlanOrder);
  const soon = plan.eventOn <= addDays(today, CARD_DAYS);
  if (ready.length === 0 && !soon && !fresh) return null;
  return {
    plan,
    over,
    ready: ready.slice(0, CARD_TASKS),
    more: Math.max(0, ready.length - CARD_TASKS),
  };
}
