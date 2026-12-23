// The Sunday reset (issue 110): two people talk about the week, Cody asks about
// the gaps, and they approve its changes. This file holds the shapes both sides
// use, which week a reset plans, and the words for each change.
//
// The conversation is never in the database. The browser keeps it, sends it with
// each request, and deletes it at the end.

import { addDays, weekday } from "./calendarDates.ts";
import { type ChoreDates, taskWhenLabel, whenLabel } from "./choreDates.ts";
import { isTask } from "./tasks.ts";
import type {
  Cadence,
  CalendarResponse,
  ChatChoice,
  ChatModelOption,
  Chore,
  PlanDraft,
} from "./types.ts";
import { weekdayName } from "./types.ts";

/** The most talk one reset can hold. About 45 minutes of two people speaking. */
export const TALK_MAX = 40_000;
export const RESET_ANSWER_MAX = 500;
export const SUMMARY_MAX = 4000;
/** Cody asks once, and once more at most. */
export const MAX_ROUNDS = 2;
export const MAX_QUESTIONS = 6;
export const MAX_FOLLOW_UPS = 3;
export const MAX_CHANGES = 40;

const THURSDAY = 4;

/**
 * The Monday of the week a reset plans. From Thursday on, that is the coming
 * week. Before then it is the week that is already running, so a reset someone
 * does late on a Tuesday still counts for its own week.
 */
export function resetWeekOf(today: string): string {
  const fromMonday = (weekday(today) + 6) % 7;
  const monday = addDays(today, -fromMonday);
  return fromMonday >= THURSDAY - 1 ? addDays(monday, 7) : monday;
}

/** The days to talk about: from today, or tomorrow on a Sunday, to the week's Sunday. */
export function resetDays(today: string): { from: string; days: number } {
  const from = weekday(today) === 0 ? addDays(today, 1) : today;
  const last = addDays(resetWeekOf(today), 6);
  return { from, days: Math.round((Date.parse(last) - Date.parse(from)) / 86_400_000) + 1 };
}

/** "December 28". */
export function weekName(weekOf: string): string {
  return new Date(`${weekOf}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** What to talk about. */
export interface ResetAgenda {
  /** What each person finished in the last 7 days, with a few of the rarer things. */
  wins: Array<{ userId: number; count: number; titles: string[] }>;
  /** Chores and tasks that fell due on an earlier day and still wait. */
  waiting: Array<Pick<Chore, "id" | "title" | "effectiveAssigneeId">>;
  calendar: CalendarResponse;
}

export interface ResetState {
  /** False until an Anthropic API key is set on the server. */
  enabled: boolean;
  weekOf: string;
  agenda: ResetAgenda;
  /** The last reset for this week, or null. */
  done: { at: string; userId: number | null } | null;
  models: ChatModelOption[];
  defaults: ChatChoice;
}

export interface ResetQuestion {
  question: string;
  /** Answers to tap. Empty when only typing fits. */
  options: string[];
}

/** A question with what they said. Null means they skipped it. */
export interface ResetAnswer {
  question: string;
  answer: string | null;
}

/** What one chore or task is, as far as a reset can change it. */
export interface ResetFields extends ChoreDates {
  title: string;
  areaId: number | null;
  /** Null means the area's owner does it. */
  assigneeId: number | null;
  cadence: Cadence;
  everyDays: number | null;
  weekday: number | null;
  flexible: boolean;
}

/** One change Cody proposes. Nothing is saved until someone approves it. */
export type ResetChange =
  | {
      kind: "add";
      to: ResetFields;
      /** An open plan the task belongs to. */
      planId: number | null;
      /** Something already on the list that looks the same. It starts unticked. */
      looksLike: string | null;
      note: string | null;
    }
  | { kind: "change"; choreId: number; from: ResetFields; to: ResetFields; note: string | null }
  /** Someone else does a repeating chore once, and then it goes back. */
  | {
      kind: "round";
      choreId: number;
      title: string;
      fromId: number | null;
      toId: number;
      note: string | null;
    }
  | { kind: "drop"; choreId: number; title: string; task: boolean; note: string | null }
  | { kind: "plan"; draft: PlanDraft };

/** What one step of Cody's gives back: more questions, or the changes to look over. */
export type ResetStep =
  | { kind: "questions"; heard: string[]; questions: ResetQuestion[] }
  | { kind: "changes"; heard: string[]; summary: string; changes: ResetChange[] };

export type ResetEvent =
  | { type: "tool"; name: string }
  /** Sent while Cody thinks, so a phone doesn't give up on a quiet connection. */
  | { type: "waiting" }
  | { type: "step"; step: ResetStep }
  | { type: "error"; error: string };

export interface ResetSaved {
  /** The Monday of the week it planned. */
  weekOf: string;
  /** How many changes went in. */
  changes: number;
  noteId: number | null;
}

/** The fields of a chore that a reset can change. */
export function fieldsOf(chore: ResetFields): ResetFields {
  const { title, areaId, assigneeId, cadence, everyDays, weekday, flexible } = chore;
  const { startsOn, endsOn, seasonFrom, seasonTo, dueOn } = chore;
  return {
    title,
    areaId,
    assigneeId,
    cadence,
    everyDays,
    weekday,
    flexible,
    startsOn,
    endsOn,
    seasonFrom,
    seasonTo,
    dueOn,
  };
}

/** The fields that differ, with their new values. */
export function changedFields(from: ResetFields, to: ResetFields): Partial<ResetFields> {
  const entries = Object.entries(fieldsOf(to)).filter(
    ([key, value]) => from[key as keyof ResetFields] !== value,
  );
  return Object.fromEntries(entries) as Partial<ResetFields>;
}

/** Names for the ids in a change, from whoever has them. */
export interface ResetNames {
  person: (id: number | null) => string | undefined;
  area: (id: number | null) => string | undefined;
}

/** "Every day", "Every Tuesday", "Every 3 days or so", "Once". */
export function oftenLabel(
  f: Pick<ResetFields, "cadence" | "everyDays" | "weekday" | "flexible">,
): string {
  const base = {
    daily: "Every day",
    weekly: f.weekday === null ? "Every week" : `Every ${weekdayName(f.weekday)}`,
    every: `Every ${f.everyDays} days`,
    once: "Once",
  }[f.cadence];
  return f.flexible && !isTask(f) ? `${base} or so` : base;
}

const whoLabel = (f: ResetFields, names: ResetNames) =>
  names.person(f.assigneeId) ?? (f.areaId === null ? "Nobody yet" : "The area's owner");

const datesLabel = (f: ResetFields) => (isTask(f) ? taskWhenLabel(f) : whenLabel(f));

export interface ChangeLine {
  label: string;
  from: string;
  to: string;
}

/** What a change does, as one line for each thing that differs. */
export function changeLines(from: ResetFields, to: ResetFields, names: ResetNames): ChangeLine[] {
  const area = (f: ResetFields) => names.area(f.areaId) ?? "No area";
  const lines = [
    { label: "Name", from: from.title, to: to.title },
    { label: "Who", from: whoLabel(from, names), to: whoLabel(to, names) },
    { label: "How often", from: oftenLabel(from), to: oftenLabel(to) },
    { label: "When", from: datesLabel(from), to: datesLabel(to) },
    { label: "Area", from: area(from), to: area(to) },
  ];
  return lines.filter((line) => line.from !== line.to);
}

/** "Every Saturday" as "every Saturday", for the middle of a line. */
const inLine = (label: string) => label.charAt(0).toLowerCase() + label.slice(1);

/** What a new chore or task is, in a few words for its row. */
export function addLines(to: ResetFields, names: ResetNames): string[] {
  const task = isTask(to);
  const dates = datesLabel(to);
  return [
    whoLabel(to, names),
    task ? null : inLine(oftenLabel(to)),
    dates === "Always" || dates === "No dates" ? null : inLine(dates),
    names.area(to.areaId) ?? null,
  ].filter((line) => line !== null);
}

/** One line of the week's note for a change that was approved. */
export function changeSentence(change: ResetChange, names: ResetNames): string {
  switch (change.kind) {
    case "add": {
      const what = isTask(change.to) ? "New task" : "New chore";
      return `${what}: ${change.to.title} (${addLines(change.to, names).join(", ")})`;
    }
    case "change": {
      const isName = (label: string) => ["Name", "Who", "Area"].includes(label);
      const lines = changeLines(change.from, change.to, names).map(
        (l) => `${inLine(l.label)} is now ${isName(l.label) ? l.to : inLine(l.to)}`,
      );
      return `${change.from.title}: ${lines.join(", ")}`;
    }
    case "round":
      return `${change.title}: ${names.person(change.toId) ?? "Someone"} does it this time`;
    case "drop":
      return `Dropped: ${change.title}`;
    case "plan": {
      const { title, tasks } = change.draft;
      return `New plan: ${title}, with ${tasks.length === 1 ? "1 task" : `${tasks.length} tasks`}`;
    }
  }
}
