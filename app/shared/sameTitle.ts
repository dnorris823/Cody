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
