// What the files with Cody's tools share: how a tool answers, and the fields many of them have.

import { z } from "zod";
import { isYmd } from "../../shared/calendarDates.ts";
import { NeverStoreError } from "../../shared/neverStore.ts";
import { CHORE_DESCRIPTION_MAX, ENERGIES, WEEKDAYS, WHO_DOES } from "../../shared/types.ts";
import { AttachmentError } from "../attachments.ts";
import { GroceryError } from "../groceries.ts";
import { HandoffError } from "../handoffs.ts";
import { MealError } from "../meals.ts";
import { NoteError } from "../notes.ts";
import { PauseError } from "../pause.ts";
import { PerkError } from "../perks.ts";
import { TemplateError } from "../planTemplates.ts";
import {
  AreaError,
  ChoreInputError,
  NotFoundError,
  PlanError,
  SessionError,
  TagError,
  TakeError,
  WaitError,
} from "../repo.ts";
import { SlipError } from "../slips.ts";
import { TonightError } from "../tonight.ts";

/** A draft that didn't work, in a sentence for the person. */
export class DraftPlanError extends Error {
  override name = "DraftPlanError";
}

export type Shown =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string };
export type Result = { content: Shown[]; isError?: boolean };

export const ok = (value: unknown): Result => ({
  content: [{ type: "text", text: JSON.stringify(value) }],
});
export const fail = (message: string): Result => ({
  content: [{ type: "text", text: message }],
  isError: true,
});

/** Something a tool can't do with what it got, in a sentence for the model. */
export class ToolError extends Error {
  override name = "ToolError";
}

/** Errors whose words a person can act on. Any other one is a fault, and its words stay here. */
const SAYS_WHY = [
  AreaError,
  AttachmentError,
  ChoreInputError,
  DraftPlanError,
  GroceryError,
  HandoffError,
  MealError,
  NotFoundError,
  NoteError,
  PauseError,
  PerkError,
  PlanError,
  SessionError,
  SlipError,
  TagError,
  TakeError,
  TemplateError,
  TonightError,
  ToolError,
  WaitError,
];

/** Turn the errors a person can fix into a message for the model. */
export async function guarded(run: () => unknown | Promise<unknown>): Promise<Result> {
  try {
    return ok(await run());
  } catch (error) {
    if (error instanceof NeverStoreError) {
      return fail(`Cody can't store that: ${error.message} Ask the person to rephrase it.`);
    }
    if (SAYS_WHY.some((kind) => error instanceof kind)) return fail((error as Error).message);
    throw error;
  }
}

export const id = z.number().int().positive();
export const cadence = z.enum(["daily", "weekly", "every", "once"]);
const weekdayNames = WEEKDAYS.map((d) => d.name.toLowerCase()) as [string, ...string[]];
export const weekday = z.enum(weekdayNames);
export const energy = z.enum(ENERGIES);
export const whoDoes = z.enum(WHO_DOES);
export const WHO_DOES_HELP =
  "For a chore that repeats, who_does 'turns' passes it round to whoever did it longest ago, " +
  "'either' leaves it for whoever gets to it first, and 'owner' is one person every time.";
export const assigneeIds = z.array(id).min(2).max(20);
export const ASSIGNEE_IDS_HELP =
  "When several people each have to do it for themselves, send assignee_ids with all of them. Each gets a copy to tick, " +
  "and list_chores shows one line for each.";
export const title = z.string().trim().min(1).max(200);
export const ymd = z.string().refine(isYmd, "Use a YYYY-MM-DD date.");
export const choreDescription = z.string().trim().max(CHORE_DESCRIPTION_MAX);

/** A weekday's number, 0 for Sunday, from its lowercase name. */
export function dayNumber(name: string): number | null {
  return WEEKDAYS.find((d) => d.name.toLowerCase() === name)?.value ?? null;
}
