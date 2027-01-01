// A person's own notes, as both sides see them. What Cody knows about the household is a note too,
// one without an owner.

import type { Note } from "./types.ts";

export const NOTE_LABELS = [
  { value: "idea", label: "Idea" },
  { value: "where", label: "Where it is" },
  { value: "works", label: "What works for me" },
  { value: "info", label: "Good to know" },
] as const;
export type NoteLabel = (typeof NOTE_LABELS)[number]["value"];
export const NOTE_LABEL_IDS = NOTE_LABELS.map((l) => l.value) as [NoteLabel, ...NoteLabel[]];

export const labelName = (value: NoteLabel): string =>
  NOTE_LABELS.find((l) => l.value === value)?.label ?? value;

export const NOTE_BODY_LIMIT = 20_000;
const TITLE_LENGTH = 80;

/** A name for a note nobody named: its first line, without list marks, cut at a word. */
export function titleFrom(body: string): string {
  const line =
    body
      .split("\n")
      .map((l) => l.replace(/^\s*(?:[-*#>]+|\d+[.)])\s+/, "").trim())
      .find(Boolean) ?? "Note";
  if (line.length <= TITLE_LENGTH) return line;
  const cut = line.slice(0, TITLE_LENGTH - 3);
  const space = cut.lastIndexOf(" ");
  return `${(space > TITLE_LENGTH / 2 ? cut.slice(0, space) : cut).trimEnd()}...`;
}

/** What a note says after its name, for a row in a list. */
export function restOf({ title, body }: Pick<Note, "title" | "body">): string {
  const text = body.trim();
  if (title !== titleFrom(text)) return text;
  const [, ...more] = text.split("\n");
  // A first line that was cut shows whole.
  return title.endsWith("...") ? text : more.join("\n").trim();
}

/** Whether a note has every word in it, in any order. */
export function hasWords({ title, body }: Pick<Note, "title" | "body">, search: string): boolean {
  const text = `${title}\n${body}`.toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/** Pinned ones first, then the newest. */
export const byStream = (a: Note, b: Note): number =>
  Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id;

// ---------------------------------------------------------------- what Cody finds in a note

/** The most things one note gives. */
export const FINDS_MAX = 20;

/** Something in a note that belongs somewhere else. `private` ones never leave by themselves. */
export type NoteFind =
  | { kind: "task"; text: string; dueOn: string | null; minutes: number | null; private: boolean }
  | { kind: "grocery"; text: string; amount: string | null; private: boolean }
  | { kind: "note"; text: string; label: NoteLabel | null; private: boolean };

/** What Cody does with a note once it is saved. */
export const NOTE_SORTING = [
  { value: "suggest", label: "Suggest what's in it" },
  { value: "auto", label: "Sort it by itself" },
  { value: "tap", label: "Nothing until I tap Sort" },
];
export type NoteSorting = "suggest" | "auto" | "tap";
export const DEFAULT_NOTE_SORTING: NoteSorting = "suggest";

export interface NoteAnswer {
  answer: string;
  /** The notes it comes from, the best one first. */
  notes: Array<{ id: number; title: string }>;
  /** How many sensitive notes it didn't look in. */
  leftOut: number;
}
