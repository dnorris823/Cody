// Tell Cody (issue 109): someone says everything on their mind about the house, for
// as long as they like, and Cody turns it into areas, chores, tasks, plans and
// notes. One save keeps it all. People check it later, on the page for that.

import type { Guess, MadeKind } from "./made.ts";
import type { ResetFields } from "./reset.ts";
import type { QuestionsStep, TalkEvent } from "./talk.ts";
import { countChoresAndTasks } from "./tasks.ts";
import type { ChatChoice, ChatModelOption, PlanDraft } from "./types.ts";

/** Cody asks once at most. People check everything later anyway. */
export const TELL_ROUNDS = 1;
export const TELL_QUESTIONS = 5;
/** What one session can hold. More than anyone says in one go. */
export const TELL_MAX = { areas: 30, chores: 200, plans: 10, notes: 30, groceries: 100 } as const;
export const NOTE_BODY_MAX = 4000;

export interface TellArea {
  name: string;
  ownerId: number | null;
  description: string;
}

/** A new chore or task. Everything a reset can set, and which of it Cody guessed. */
export interface TellChore extends ResetFields {
  /** The name of an area in the same answer. Null when `areaId` is set or none fits. */
  newArea: string | null;
  guessed: Guess[];
  /** What Cody couldn't match, such as twice a week. Shown once, never saved. */
  note: string | null;
}

export interface TellNote {
  title: string;
  body: string;
  aboutUserId: number | null;
  sensitive: boolean;
}

/** Something to buy. It goes on the grocery list and never becomes a task as well. */
export interface TellGrocery {
  name: string;
  amount: string;
  storeId: number | null;
}

/** Something they said that Cody has already. */
export interface TellKnown {
  kind: MadeKind;
  id: number;
  title: string;
  /** Where what they said differs from what is there. Cody never changes it by itself. */
  differs: string | null;
}

/** What Cody would save. */
export interface TellFound {
  areas: TellArea[];
  chores: TellChore[];
  plans: PlanDraft[];
  notes: TellNote[];
  /** Left out in a talk that this device kept from before the grocery list. */
  groceries?: TellGrocery[];
  known: TellKnown[];
  /** What they said that Cody could make nothing of, in a few words each. */
  leftOut: string[];
}

export type TellStep = QuestionsStep | { kind: "found"; heard: string[]; found: TellFound };
export type TellEvent = TalkEvent<TellStep>;

export interface TellState {
  /** False until an Anthropic API key is set on the server. */
  enabled: boolean;
  models: ChatModelOption[];
  defaults: ChatChoice;
}

export interface TellSaved {
  areas: number;
  chores: number;
  tasks: number;
  plans: number;
  notes: number;
  groceries: number;
  /** Things that were in Cody by the time of the save, so it made no second copy. */
  skipped: number;
  /** The line in the history that undoes all of it. Null when it saved nothing. */
  undoId: number | null;
}

export interface TellGroup {
  title: string;
  /** Whether the area itself is new. */
  isNew: boolean;
  chores: TellChore[];
}

/** The chores by area: the new areas and the old ones by name, then those with none. */
export function tellGroups(
  found: Pick<TellFound, "areas" | "chores">,
  areas: ReadonlyArray<{ id: number; name: string }>,
): TellGroup[] {
  const groups = new Map<string, TellGroup>();
  for (const { name } of found.areas) groups.set(name, { title: name, isNew: true, chores: [] });
  const loose: TellChore[] = [];
  for (const chore of found.chores) {
    const title = chore.newArea ?? areas.find((a) => a.id === chore.areaId)?.name;
    if (title === undefined) {
      loose.push(chore);
      continue;
    }
    const group = groups.get(title) ?? { title, isNew: false, chores: [] };
    group.chores.push(chore);
    groups.set(title, group);
  }
  return [
    ...[...groups.values()].sort((a, b) => a.title.localeCompare(b.title)),
    ...(loose.length > 0 ? [{ title: "No area", isNew: false, chores: loose }] : []),
  ];
}

const count = (n: number, one: string, many = `${one}s`) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** "2 areas, 31 chores, 6 tasks, 1 plan and 3 notes". "nothing" for none. */
export function tellCount(
  n: Pick<TellSaved, "areas" | "chores" | "tasks" | "plans" | "notes"> & { groceries?: number },
) {
  const parts = [
    n.areas > 0 && count(n.areas, "area"),
    n.chores > 0 && count(n.chores, "chore"),
    n.tasks > 0 && count(n.tasks, "task"),
    n.plans > 0 && count(n.plans, "plan"),
    n.notes > 0 && count(n.notes, "note"),
    (n.groceries ?? 0) > 0 && count(n.groceries ?? 0, "grocery", "groceries"),
  ].filter((p) => p !== false);
  const last = parts.pop();
  if (last === undefined) return "nothing";
  return parts.length > 0 ? `${parts.join(", ")} and ${last}` : last;
}

/** What is in one area, such as "6 chores and 1 task". */
export const groupCount = (group: TellGroup): string => countChoresAndTasks(group.chores);

/** What to ask before undo takes back a whole talk. */
export function removeTellQuestion({ going, staying }: { going: number; staying: number }) {
  const what = going === 1 ? "the 1 thing" : `the ${going} things`;
  const rest =
    staying === 0
      ? ""
      : staying === 1
        ? " 1 that someone checked, changed or did stays."
        : ` ${staying} that someone checked, changed or did stay.`;
  return `Remove ${what} Cody made from this?${rest}`;
}
