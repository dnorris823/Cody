/**
 * The key two titles share when they mean the same thing. Case, punctuation
 * and a leading "the" don't make two chores, areas or perks different.
 */
export function sameTask(a: string): string {
  return a
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^the /, "");
}

const SMALL_WORDS = new Set(["the", "a", "an", "my", "our", "your", "and", "of", "all"]);

/**
 * A looser key, for a long list where the same job comes up twice in other words:
 * "Take out the trash" and "take the trash out", or "Wash towel" and "Wash the
 * towels". It ignores small words, word order and a plural s.
 */
export function sameWords(title: string): string {
  return sameTask(title)
    .split(" ")
    .filter((w) => w !== "" && !SMALL_WORDS.has(w))
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .sort()
    .join(" ");
}
