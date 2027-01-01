// A person's own notes, as both sides see them. What Cody knows about the household is a note too,
// one without an owner.

import { addDays, weekday } from "./calendarDates.ts";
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

/** What a note says, with what Cody read in its photos. */
export const allWords = ({ body, photos }: Pick<Note, "body" | "photos">): string =>
  [body, ...photos.flatMap((p) => (p.words ? [`In a photo: ${p.words}`] : []))]
    .filter(Boolean)
    .join("\n");

/** Whether a note has every word in it, in any order. Its photos and its chore count too. */
export function hasWords(
  note: Pick<Note, "title" | "body" | "photos" | "chore">,
  search: string,
): boolean {
  const text = `${note.title}\n${allWords(note)}\n${note.chore?.title ?? ""}`.toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/** Pinned ones first, then the newest. */
export const byStream = (a: Note, b: Note): number =>
  Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id;

/** The most photos in one note. */
export const NOTE_PHOTOS_MAX = 6;
/** What a note is called that is only a photo. */
export const PHOTO_TITLE = "A photo";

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

// ---------------------------------------------------------------- coming back, and fading

/** What happens to a note nobody touched for a long time. */
export const NOTE_FADING = [
  { value: "fade", label: "They leave the main list" },
  { value: "ask", label: "Cody asks about a few each weekend" },
  { value: "stay", label: "They stay" },
];
export type NoteFading = "fade" | "ask" | "stay";
export const DEFAULT_NOTE_FADING: NoteFading = "fade";
export const FADE_DAYS = 60;
/** How many old notes the weekend asks about. Ideas come on top of these. */
export const OLD_ASKED = 5;
/** An idea that was looked at less than this many days ago waits for the next weekend. */
const IDEA_DAYS = 6;

/** The soonest and the latest day for "Surprise me". */
const SURPRISE = { from: 4, to: 30 };
/** A day to see a note again that nobody can guess. `chance` is from 0 to 1. */
export const surpriseDay = (today: string, chance = Math.random()): string =>
  addDays(today, SURPRISE.from + Math.floor(chance * (SURPRISE.to - SURPRISE.from + 1)));

/** The next Saturday after today. On a Saturday it is the one in a week. */
export const nextWeekend = (today: string): string =>
  addDays(today, (6 - weekday(today) + 7) % 7 || 7);

const daysSince = (note: Note, today: string): number => {
  const touched = [note.updatedAt, note.keptAt ?? ""].sort().at(-1) ?? note.updatedAt;
  return Math.round((Date.parse(today) - Date.parse(touched.slice(0, 10))) / 86_400_000);
};

/** Asked to see it again, and the day is here. */
export const isBack = (note: Note, today: string): boolean =>
  note.backOn !== null && note.backOn <= today;

/** Nobody touched it for a long time. One that is pinned or that comes back never gets old. */
export const isOld = (note: Note, today: string): boolean =>
  !note.pinned && note.backOn === null && daysSince(note, today) >= FADE_DAYS;

/** What to look through this weekend: the parked ideas, then a few old notes for who wants that. */
export function toReview(notes: readonly Note[], today: string, fading: NoteFading): Note[] {
  const day = weekday(today);
  if (day !== 6 && day !== 0) return [];
  const oldest = [...notes].sort((a, b) => daysSince(b, today) - daysSince(a, today));
  const ideas = oldest.filter((n) => n.label === "idea" && daysSince(n, today) >= IDEA_DAYS);
  const old = fading === "ask" ? oldest.filter((n) => n.label !== "idea" && isOld(n, today)) : [];
  return [...ideas, ...old.slice(0, OLD_ASKED)];
}

/** What `GET /notes/today` says. All of it is the person's own. */
export interface NotesToday {
  /** What they were in the middle of, the newest first. */
  leftOff: Note[];
  /** The notes they asked to see again by today. */
  back: Note[];
  review: Note[];
}
