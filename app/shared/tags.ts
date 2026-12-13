// Tags on chores (issue 199). A tag is a label with two optional rules: extra
// points, and "goes first". The minimum evening is the one built-in tag.

import type { Chore, Tag } from "./types.ts";

/** Long enough for "Before guests come", short enough for a chip. */
export const TAG_NAME_MAX = 40;

/**
 * The colours a tag can have. Like a person's colour, a tag's colour is data:
 * it shows as a dot beside the name and stays the same in every theme.
 */
export const TAG_COLORS = [
  { value: "#2e6fab", label: "Blue" },
  { value: "#1b7f79", label: "Teal" },
  { value: "#3f8f5a", label: "Green" },
  { value: "#c9a227", label: "Yellow" },
  { value: "#d9822b", label: "Orange" },
  { value: "#c8453c", label: "Red" },
  { value: "#b0568a", label: "Pink" },
  { value: "#7a6a5c", label: "Brown" },
] as const;

/** The first colour no tag has yet, so a new tag looks different from the rest. */
export function nextTagColor(tags: readonly Pick<Tag, "color">[]): string {
  const taken = new Set(tags.map((t) => t.color));
  const free = TAG_COLORS.find((c) => !taken.has(c.value));
  return (free ?? TAG_COLORS[tags.length % TAG_COLORS.length] ?? TAG_COLORS[0]).value;
}

type Tagged = Pick<Chore, "tags">;

/** Whether the chore has a tag that puts it ahead of the others. */
export function goesFirst(chore: Tagged): boolean {
  return chore.tags.some((t) => t.goesFirst);
}

/** Sorts chores that go first ahead of the rest, and calls all others equal. */
export function byGoesFirst(a: Tagged, b: Tagged): number {
  return Number(goesFirst(b)) - Number(goesFirst(a));
}

/** Part of the minimum evening: it has the built-in tag. */
export function isMinimum(chore: Tagged): boolean {
  return chore.tags.some((t) => t.builtin);
}
