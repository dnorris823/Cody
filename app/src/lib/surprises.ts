// A small surprise on about one chore done in four, so marking a chore done
// stays worth noticing. Lines live here, not in the API, so a surprise is free
// and instant. Every line counts what got done. None mentions a streak, a gap,
// or what is still on the list (see "Count what got done" in DECISIONS.md).

export type SurpriseKind = "confetti" | "sound" | "joke" | "cheer";

export type Surprise =
  | { kind: "confetti" }
  | { kind: "sound" }
  | {
      kind: "joke" | "cheer";
      line: string;
      /** Points the chore paid, shown before the line so the two never stack. */
      points?: number;
    };

/** A surprise that shows a line of text, in the same spot as the done notice. */
export function speaks(
  surprise: Surprise | null,
): surprise is Extract<Surprise, { kind: "joke" | "cheer" }> {
  return surprise?.kind === "joke" || surprise?.kind === "cheer";
}

export interface SurpriseOptions {
  /** The person asked their device for less motion, so no confetti. */
  reducedMotion: boolean;
  /** The person turned sound on. */
  sound: boolean;
}

/** A source of numbers in [0, 1), such as Math.random. Tests pass a seeded one. */
export type Random = () => number;

/** About one completion in four gets a surprise. */
export const SURPRISE_CHANCE = 0.25;

/**
 * Sound stays off until each person can turn it on. Issue 112 replaces this
 * constant with a per-person setting.
 */
export const SURPRISE_SOUND = false;

export const CHEERS: readonly string[] = [
  "Nicely done.",
  "Look at you go.",
  "The house thanks you.",
  "Small job, real difference.",
  "Done is a good look on you.",
  "That one's handled.",
  "Quietly heroic.",
  "Future you says thanks.",
  "Another one for the done pile.",
  "Smooth.",
  "Like a pro.",
  "You made that look easy.",
  "Tidy work.",
  "That counts. Every time.",
  "Chef's kiss.",
  "Gold star for you.",
  "High five.",
  "Well played.",
  "That's the stuff.",
  "Done and dusted.",
  "Nice work, teammate.",
  "Look at that. Done.",
  "One small win.",
  "Bravo.",
  "You showed up. That's the whole trick.",
  "The family thanks you.",
  "Crushed it.",
  "Ta-da!",
  "Good call doing that one.",
  "That was a kind thing to do for everyone.",
];

export const JOKES: readonly string[] = [
  "The dust bunnies have filed a complaint.",
  "Somewhere, a sock just found its partner.",
  "Breaking news: local hero does chore.",
  "The dishes never saw you coming.",
  "If chores were an Olympic sport, that was gold.",
  "The laundry fears you now.",
  "Mop, meet your match.",
  "The houseplants are applauding. Slowly.",
  "That chore has been officially un-chored.",
  "Achievement unlocked: Did The Thing.",
  "The couch saved your seat.",
  "Cody did a little dance. You can't see it.",
  "Scientists confirm: that was done.",
  "The broom would like your autograph.",
  "So clean it squeaked.",
  "Your cape is in the wash.",
  "Chore? What chore?",
  "Even the fridge is impressed.",
  "The crumbs never stood a chance.",
  "Somewhere, a sponge is very proud of you.",
];

const KINDS: readonly SurpriseKind[] = ["confetti", "sound", "joke", "cheer"];

function pickFrom<T>(items: readonly T[], random: Random): T {
  // min() guards against a random source that returns exactly 1.
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))] as T;
}

/**
 * Decide whether this completion gets a surprise, and which one. `last` is the
 * kind of the previous surprise, so the same kind never shows twice in a row.
 * Returns null for the normal checkmark.
 */
export function pickSurprise(
  random: Random,
  last: SurpriseKind | null,
  options: SurpriseOptions,
): Surprise | null {
  if (random() >= SURPRISE_CHANCE) return null;
  // Jokes and cheers are always allowed, so at least one kind is left.
  const kinds = KINDS.filter(
    (k) =>
      k !== last &&
      (k !== "confetti" || !options.reducedMotion) &&
      (k !== "sound" || options.sound),
  );
  const kind = pickFrom(kinds, random);
  if (kind === "joke") return { kind, line: pickFrom(JOKES, random) };
  if (kind === "cheer") return { kind, line: pickFrom(CHEERS, random) };
  return { kind };
}

/** The event the Surprise component listens for. Null clears any surprise showing. */
export const SURPRISE_EVENT = "cody:surprise";

let lastKind: SurpriseKind | null = null;

/**
 * Called once for every chore marked done, from markDone. A welcome back is
 * its own message, so it never gets a surprise as well.
 */
export function surpriseOnDone(welcomeBack: boolean, points = 0): Surprise | null {
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const picked = welcomeBack
    ? null
    : pickSurprise(Math.random, lastKind, { reducedMotion, sound: SURPRISE_SOUND });
  if (picked) lastKind = picked.kind;
  // A line takes the done notice's place, so it carries the points.
  const surprise = speaks(picked) && points > 0 ? { ...picked, points } : picked;
  window.dispatchEvent(new CustomEvent<Surprise | null>(SURPRISE_EVENT, { detail: surprise }));
  return surprise;
}
