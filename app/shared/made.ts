// Who made a chore, an area, a plan or a note, when Cody did, and whether a person
// has looked at it since. Each row stores it, so nothing works it out from the
// history. A person's own work carries nothing.

import type { Chore, PlanKind } from "./types.ts";

/** Where Cody was when it made something. */
export const MADE_FROM = ["tell", "reset", "chat", "plan"] as const;
export type MadeFrom = (typeof MADE_FROM)[number];

/** What Cody filled in without being told. It names the field and never the words. */
export const GUESSES = ["often", "who", "when", "area"] as const;
export type Guess = (typeof GUESSES)[number];

export interface Made {
  from: MadeFrom;
  /** Who Cody was working for. */
  byId: number | null;
  at: string;
  guessed: Guess[];
  /**
   * When a person kept it, changed it, or approved it on a screen before it was
   * saved. Null while nobody has.
   */
  checkedAt: string | null;
  checkedById: number | null;
}

/** The kinds of thing Cody makes. */
export const MADE_KINDS = ["area", "chore", "plan", "note"] as const;
export type MadeKind = (typeof MADE_KINDS)[number];

interface HasMade {
  made: Made | null;
}

/** Cody made it, and nobody has checked it. */
export const needsCheck = ({ made }: HasMade): boolean => made !== null && made.checkedAt === null;

/**
 * Whether Cody says nothing about this chore in a notification. That is one from a
 * long talk that nobody has checked: Cody guessed most of it, and one save can hold
 * a hundred. A chore someone asked for in the chat was asked for by name, so it
 * notifies like any other.
 */
export const staysQuiet = (chore: Pick<Chore, "made">): boolean =>
  needsCheck(chore) && chore.made?.from === "tell";

const GUESS_LABEL: Record<Guess, string> = {
  often: "how often",
  who: "who does it",
  when: "the dates",
  area: "the area",
};

/** "Cody guessed how often and who does it." Null when it guessed nothing. */
export function guessLine(guessed: readonly Guess[]): string | null {
  const names = GUESSES.filter((g) => guessed.includes(g)).map((g) => GUESS_LABEL[g]);
  if (names.length === 0) return null;
  const last = names.pop();
  return `Cody guessed ${names.length > 0 ? `${names.join(", ")} and ${last}` : last}.`;
}

/** "when Alex told Cody about the house", for "Made with Cody on December 23, ...". */
export function madeWhere(from: MadeFrom, by: string): string {
  switch (from) {
    case "tell":
      return `when ${by} told Cody about the house`;
    case "reset":
      return `in the Sunday reset ${by} saved`;
    case "chat":
      return `in a chat with ${by}`;
    case "plan":
      return `in a plan ${by} saved`;
  }
}

// ---------------------------------------------------------------- the list to check

/** Everything Cody made that nobody has checked, as `GET /check` returns it. */
export interface ToCheck {
  areas: Array<{ id: number; name: string; ownerId: number | null; made: Made | null }>;
  /** Not the tasks of a plan in `plans`. Those are checked with it. */
  chores: Chore[];
  plans: Array<{
    id: number;
    title: string;
    kind: PlanKind;
    eventOn: string;
    endsOn: string;
    tasks: number;
    made: Made | null;
  }>;
  notes: Array<{ id: number; title: string; body: string; sensitive: boolean; made: Made | null }>;
}

export interface CheckItem {
  kind: MadeKind;
  id: number;
}

export type CheckRow =
  | { kind: "area"; id: number; area: ToCheck["areas"][number] }
  | { kind: "chore"; id: number; chore: Chore }
  | { kind: "plan"; id: number; plan: ToCheck["plans"][number] }
  | { kind: "note"; id: number; note: ToCheck["notes"][number] };

export interface CheckSection {
  key: string;
  title: string;
  rows: CheckRow[];
}

export const countToCheck = (list: ToCheck): number =>
  list.areas.length + list.chores.length + list.plans.length + list.notes.length;

/**
 * The list in sections: one for each area by name, with the area itself first when
 * it is new, then chores with no area, plans and notes.
 */
export function checkSections(
  list: ToCheck,
  areas: ReadonlyArray<{ id: number; name: string }>,
): CheckSection[] {
  const chores = (areaId: number | null): CheckRow[] =>
    list.chores
      .filter((c) => c.areaId === areaId)
      .map((chore) => ({ kind: "chore", id: chore.id, chore }));
  const known = new Set(areas.map((a) => a.id));
  const byArea = [...areas]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((area): CheckSection => {
      const isNew = list.areas.find((a) => a.id === area.id);
      return {
        key: `area-${area.id}`,
        title: area.name,
        rows: [
          ...(isNew ? [{ kind: "area", id: area.id, area: isNew } as const] : []),
          ...chores(area.id),
        ],
      };
    });
  const loose = list.chores
    .filter((c) => c.areaId === null || !known.has(c.areaId))
    .map((chore): CheckRow => ({ kind: "chore", id: chore.id, chore }));
  return [
    ...byArea,
    { key: "none", title: "No area", rows: loose },
    {
      key: "plans",
      title: "Plans",
      rows: list.plans.map((plan): CheckRow => ({ kind: "plan", id: plan.id, plan })),
    },
    {
      key: "notes",
      title: "Notes",
      rows: list.notes.map((note): CheckRow => ({ kind: "note", id: note.id, note })),
    },
  ].filter((s) => s.rows.length > 0);
}
