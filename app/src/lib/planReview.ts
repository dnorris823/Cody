// The state of the sheet where someone looks over a drafted plan (issue 202).
// It starts from any `PlanDraft`, and `planBody` turns it into what POST /plans
// takes. The sheet changes nothing on the server until then.

import { addDays, isYmd } from "../../shared/calendarDates.ts";
import { TYPED_MAX } from "../../shared/estimate.ts";
import { scanForNeverStore } from "../../shared/neverStore.ts";
import { MAX_NEW_PLAN_TASKS, wouldCircle } from "../../shared/planDraft.ts";
import { daysFrom, offsetLabel, PLAN_DAYS_MAX } from "../../shared/plans.ts";
import { cleanSteps } from "../../shared/steps.ts";
import type { PlanDraft, PlanDraftTask, PlanKind, PlanTemplateTask } from "../../shared/types.ts";
import { NEW_TASK, type TaskDays, taskDaysInput, taskDaysOf } from "./taskDays.ts";

/** One task in the sheet. Numbers and steps stay as typed until the save. */
export interface ReviewTask {
  key: number;
  /** Ticked, so it gets saved. */
  keep: boolean;
  title: string;
  days: TaskDays;
  /**
   * Days after the event's last day, for a task that came after it in the draft.
   * It then follows the last day, until someone picks a day for it. Null for the
   * rest, which count as `days` says.
   */
  afterEnd: number | null;
  minutes: string;
  /** One step on each line. */
  steps: string;
  tagIds: number[];
  /** Keys of the tasks it waits for. Only the ticked ones count. */
  waitsFor: number[];
  suggestedId: number | null;
  /** Who a person picked, or null for nobody. Undefined until someone picks. */
  pickedId: number | null | undefined;
}

export interface PlanReview {
  title: string;
  kind: PlanKind;
  /** Blank while nobody has said. */
  eventOn: string;
  /** Blank for an event of one day. */
  endsOn: string;
  note: string | null;
  /** "Suggest who does each". Off to start with. */
  suggest: boolean;
  /** Cody wrote the draft, so history records the save as Cody's. */
  fromCody: boolean;
  /** The template it started from, which the saved plan keeps. */
  templateId: number | null;
  tasks: ReviewTask[];
}

// Starts from the clock, because the Sunday reset keeps a review through a reload.
// A counter that started again would give a new task the key of a kept one.
let nextKey = Date.now();

/** The sheet's state for a draft from anywhere: Cody, a template or a stored one. */
export function startReview(draft: PlanDraft, fromCody: boolean): PlanReview {
  const length = draft.eventOn && draft.endsOn ? daysFrom(draft.eventOn, draft.endsOn) : 0;
  const keys = draft.tasks.map(() => nextKey++);
  return {
    title: draft.title,
    kind: draft.kind,
    eventOn: draft.eventOn ?? "",
    endsOn: draft.endsOn && draft.endsOn !== draft.eventOn ? draft.endsOn : "",
    note: draft.note,
    suggest: false,
    fromCody,
    templateId: draft.templateId ?? null,
    tasks: draft.tasks.map((task, i) => ({
      key: keys[i] as number,
      keep: true,
      title: task.title,
      days: taskDaysOf(task, null),
      afterEnd: afterEndOf(task, length),
      minutes: task.estimateMinutes === null ? "" : String(task.estimateMinutes),
      steps: task.steps.join("\n"),
      tagIds: task.tagIds,
      waitsFor: task.waitsFor.flatMap((at) => keys[at] ?? []),
      suggestedId: task.suggestedId,
      pickedId: undefined,
    })),
  };
}

/** Days after the last day. A template's task says so itself, because no day is known yet. */
function afterEndOf({ dueOffset, fromEnd }: PlanDraftTask, length: number): number | null {
  if (fromEnd !== undefined) return fromEnd ? dueOffset : null;
  return dueOffset > length ? dueOffset - length : null;
}

/** A blank task for someone to fill in. */
export function blankTask(): ReviewTask {
  return {
    key: nextKey++,
    keep: true,
    title: "",
    days: NEW_TASK,
    afterEnd: null,
    minutes: "",
    steps: "",
    tagIds: [],
    waitsFor: [],
    suggestedId: null,
    pickedId: undefined,
  };
}

/** Days from the event's first day to its last. 0 while a day is blank or wrong. */
function lengthOf({ eventOn, endsOn }: PlanReview): number {
  return isYmd(eventOn) && isYmd(endsOn) && endsOn > eventOn ? daysFrom(eventOn, endsOn) : 0;
}

/** When a task is due, as its fields show it. */
export function daysOf(review: PlanReview, task: ReviewTask): TaskDays {
  if (task.afterEnd === null) return task.days;
  return { ...task.days, unit: "days-after", count: String(lengthOf(review) + task.afterEnd) };
}

/** Days after the event, when that is what the fields say. Null for anything else. */
export function daysAfter({ unit, count }: TaskDays): number | null {
  return unit === "days-after" && wholeNumber(count, 1, PLAN_DAYS_MAX) ? Number(count) : null;
}

interface When {
  /** Days from the event. Null for an exact date. */
  dueOffset: number | null;
  /** The real day. Null while the event has none. */
  dueOn: string | null;
  /** The day it would have been, when that has passed and it is due today instead. */
  passed: string | null;
}

/**
 * When a task falls due. An event can be too close for a list made for six weeks,
 * so a task whose day has passed is due today.
 */
export function whenDue(review: PlanReview, task: ReviewTask, today: string): When {
  const input = taskDaysInput(daysOf(review, task));
  if (input.dueOffset === null) {
    return { dueOffset: null, dueOn: input.dueOn ?? null, passed: null };
  }
  if (!isYmd(review.eventOn)) return { dueOffset: input.dueOffset, dueOn: null, passed: null };
  const dueOn = addDays(review.eventOn, input.dueOffset);
  if (dueOn >= today) return { dueOffset: input.dueOffset, dueOn, passed: null };
  return { dueOffset: daysFrom(review.eventOn, today), dueOn: today, passed: dueOn };
}

/** "May 22". The year shows only when it isn't the event's, which the sheet names at the top. */
const dayLabel = (ymd: string, eventOn: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(ymd.slice(0, 4) === eventOn.slice(0, 4) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });

/** "May 22, 3 weeks before", "3 weeks before" with no day yet, or "Today, because May 1 has passed". */
export function whenLabel(review: PlanReview, task: ReviewTask, today: string): string {
  if (daysProblem(task)) return "Pick when it's due";
  const { dueOffset, dueOn, passed } = whenDue(review, task, today);
  if (passed) return `Today, because ${dayLabel(passed, review.eventOn)} has passed`;
  const counted =
    task.afterEnd !== null && lengthOf(review) > 0
      ? `${offsetLabel(task.afterEnd)} it ends`
      : dueOffset === null
        ? null
        : offsetLabel(dueOffset);
  if (dueOn === null) return counted ?? "";
  const day = dayLabel(dueOn, review.eventOn);
  return counted === null ? day : `${day}, ${counted.toLowerCase()}`;
}

/** Who a task goes to: whoever a person picked, else Cody's pick while the switch is on. */
export function personFor(review: PlanReview, task: ReviewTask): number | null {
  if (task.pickedId !== undefined) return task.pickedId;
  return review.suggest ? task.suggestedId : null;
}

/** The ticked tasks this one waits for. */
export function waitsOf(review: PlanReview, task: ReviewTask): ReviewTask[] {
  return review.tasks.filter((t) => t.keep && task.waitsFor.includes(t.key));
}

/** The ticked tasks this one could wait for too, without going round in a circle. */
export function waitChoices(review: PlanReview, task: ReviewTask): ReviewTask[] {
  // Unticked tasks count, so ticking one again can't close a circle.
  const waits = new Map(review.tasks.map((t) => [t.key, t.waitsFor]));
  return review.tasks.filter(
    (t) =>
      t.keep &&
      t.title.trim() !== "" &&
      !task.waitsFor.includes(t.key) &&
      !wouldCircle(waits, task.key, t.key),
  );
}

const wholeNumber = (text: string, least: number, most: number) => {
  const n = Number(text);
  return text.trim() !== "" && Number.isInteger(n) && n >= least && n <= most;
};

function daysProblem(task: ReviewTask): string | null {
  const { unit, count, date, showDays } = task.days;
  if (!wholeNumber(showDays, 0, PLAN_DAYS_MAX)) return "Say how many days early to show it.";
  if (task.afterEnd !== null || unit === "day") return null;
  if (unit === "date") return isYmd(date) ? null : "Pick the day it's due.";
  const most = unit === "weeks-before" ? Math.floor(PLAN_DAYS_MAX / 7) : PLAN_DAYS_MAX;
  return wholeNumber(count, 1, most) ? null : "Say how many days or weeks from the event it's due.";
}

/** The first thing wrong with any of these tasks. */
function tasksProblem(kept: readonly ReviewTask[]): { key: number; message: string } | null {
  const about = (key: number, message: string) => ({ key, message });
  for (const task of kept) {
    if (task.title.trim() === "") return about(task.key, "Give this task a name, or untick it.");
    if (scanForNeverStore(`${task.title}\n${task.steps}`).length > 0) {
      return about(task.key, "This looks like it has a password or a number Cody never stores.");
    }
    const days = daysProblem(task);
    if (days) return about(task.key, days);
    if (task.minutes.trim() !== "" && !wholeNumber(task.minutes, 1, TYPED_MAX)) {
      return about(task.key, `Minutes go from 1 to ${TYPED_MAX}, or stay blank.`);
    }
  }
  return null;
}

/**
 * What stops the save, with the task it is about, or null for the plan itself.
 * The server checks all of this again.
 */
export function reviewProblem(
  review: PlanReview,
  today: string,
): { key: number | null; message: string } | null {
  const about = (key: number | null, message: string) => ({ key, message });
  if (review.title.trim() === "") return about(null, "Say what's coming up.");
  if (!isYmd(review.eventOn)) return about(null, "Pick the day, or the first day.");
  if (review.endsOn && !(isYmd(review.endsOn) && review.endsOn >= review.eventOn)) {
    return about(null, "The last day comes after the first.");
  }
  if ((review.endsOn || review.eventOn) < today) return about(null, "That day has passed.");
  const kept = review.tasks.filter((t) => t.keep);
  if (kept.length > MAX_NEW_PLAN_TASKS) {
    return about(null, `A new plan holds ${MAX_NEW_PLAN_TASKS} tasks at most. Untick a few.`);
  }
  return tasksProblem(kept);
}

/** What POST /plans takes: the plan, and the ticked tasks with their waits by place. */
export function planBody(review: PlanReview, today: string) {
  const kept = review.tasks.filter((t) => t.keep);
  const place = new Map(kept.map((t, i) => [t.key, i]));
  return {
    title: review.title.trim(),
    kind: review.kind,
    eventOn: review.eventOn,
    endsOn: review.endsOn || review.eventOn,
    fromCody: review.fromCody,
    templateId: review.templateId,
    tasks: kept.map((task) => {
      const { dueOffset, dueOn } = whenDue(review, task, today);
      return {
        title: task.title.trim(),
        dueOffset,
        // An offset sets the day. Only an exact date goes along.
        dueOn: dueOffset === null ? dueOn : null,
        showDays: Number(task.days.showDays),
        typedEstimateMinutes: task.minutes.trim() === "" ? null : Number(task.minutes),
        steps: cleanSteps(task.steps.split("\n")),
        tagIds: task.tagIds,
        assigneeId: personFor(review, task),
        waitsFor: task.waitsFor.flatMap((key) => place.get(key) ?? []),
      };
    }),
  };
}

/**
 * What saving a template takes: the ticked tasks, each counted from the event's
 * first day, or from its last for one after it. The template has no day, so the
 * fields show the same "days after" for both.
 */
export function templateBody(review: PlanReview) {
  const kept = review.tasks.filter((t) => t.keep);
  const place = new Map(kept.map((t, i) => [t.key, i]));
  return {
    title: review.title.trim(),
    kind: review.kind,
    tasks: kept.map(
      (task): PlanTemplateTask => ({
        title: task.title.trim(),
        dueOffset: task.afterEnd ?? taskDaysInput(task.days).dueOffset ?? 0,
        fromEnd: task.afterEnd !== null,
        showDays: Number(task.days.showDays),
        estimateMinutes: task.minutes.trim() === "" ? null : Number(task.minutes),
        steps: cleanSteps(task.steps.split("\n")),
        tagIds: task.tagIds,
        waitsFor: task.waitsFor.flatMap((key) => place.get(key) ?? []),
      }),
    ),
  };
}

/** What stops a template's save, with the task it is about, or null for its name. */
export function templateProblem(
  review: PlanReview,
): { key: number | null; message: string } | null {
  if (review.title.trim() === "") return { key: null, message: "Give the template a name." };
  const kept = review.tasks.filter((t) => t.keep);
  if (kept.length === 0) return { key: null, message: "Keep at least one task." };
  return tasksProblem(kept);
}
