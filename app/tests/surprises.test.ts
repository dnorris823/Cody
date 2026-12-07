// The surprise on a chore done: how often it comes, which kind, and the lines.

import { describe, expect, it } from "vitest";
import {
  CHEERS,
  JOKES,
  pickSurprise,
  type Random,
  SURPRISE_SOUND,
  type SurpriseKind,
  type SurpriseOptions,
} from "../src/lib/surprises.ts";

/** Mulberry32: a small seeded source, so every run draws the same numbers. */
function seeded(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALL: SurpriseOptions = { reducedMotion: false, sound: true };

/** Mark `n` chores done in a row and return each result's kind, or null. */
function run(n: number, seed: number, options: SurpriseOptions): (SurpriseKind | null)[] {
  const random = seeded(seed);
  let last: SurpriseKind | null = null;
  const kinds: (SurpriseKind | null)[] = [];
  for (let i = 0; i < n; i++) {
    const surprise = pickSurprise(random, last, options);
    if (surprise) last = surprise.kind;
    kinds.push(surprise?.kind ?? null);
  }
  return kinds;
}

describe("pickSurprise", () => {
  it("surprises about one completion in four", () => {
    for (const seed of [1, 42, 2026]) {
      const kinds = run(4000, seed, ALL);
      const share = kinds.filter((k) => k !== null).length / kinds.length;
      expect(share).toBeGreaterThan(0.22);
      expect(share).toBeLessThan(0.28);
    }
  });

  it("gives the normal checkmark when the draw misses", () => {
    expect(pickSurprise(() => 0.25, null, ALL)).toBeNull();
    expect(pickSurprise(() => 0.99, null, ALL)).toBeNull();
    expect(pickSurprise(() => 0, null, ALL)).not.toBeNull();
  });

  it("draws the same surprises from the same seed", () => {
    expect(run(200, 7, ALL)).toEqual(run(200, 7, ALL));
  });

  it("never shows the same kind twice in a row", () => {
    for (const options of [ALL, { reducedMotion: true, sound: false }]) {
      const shown = run(4000, 99, options).filter((k) => k !== null);
      expect(shown.length).toBeGreaterThan(500);
      for (let i = 1; i < shown.length; i++) expect(shown[i]).not.toBe(shown[i - 1]);
    }
  });

  it("rotates through every kind", () => {
    expect(new Set(run(400, 3, ALL))).toEqual(
      new Set([null, "confetti", "sound", "joke", "cheer"]),
    );
  });

  it("never shows confetti to a person who asked for less motion", () => {
    const kinds = run(2000, 5, { reducedMotion: true, sound: true });
    expect(kinds).not.toContain("confetti");
    expect(kinds).toContain("sound");
  });

  it("never plays a sound unless sound is on", () => {
    const kinds = run(2000, 11, { reducedMotion: false, sound: false });
    expect(kinds).not.toContain("sound");
    expect(kinds).toContain("confetti");
  });

  it("gives jokes and cheers a line from the right list", () => {
    const random = seeded(13);
    for (let i = 0; i < 2000; i++) {
      const surprise = pickSurprise(random, null, ALL);
      if (surprise?.kind === "joke") expect(JOKES).toContain(surprise.line);
      if (surprise?.kind === "cheer") expect(CHEERS).toContain(surprise.line);
    }
  });
});

describe("the lines", () => {
  const lines = [...CHEERS, ...JOKES];

  it("has 50 different lines", () => {
    expect(lines).toHaveLength(50);
    expect(new Set(lines).size).toBe(50);
  });

  it("keeps every line short", () => {
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(60);
  });

  it("counts what got done, never what got missed", () => {
    // See "Count what got done" in docs/DECISIONS.md.
    const banned =
      /\b(streak|missed|miss|behind|overdue|late|finally|left|still|remaining|again|should)\b/i;
    for (const line of lines) expect(line).not.toMatch(banned);
  });
});

describe("sound", () => {
  it("stays off until each person can turn it on", () => {
    expect(SURPRISE_SOUND).toBe(false);
  });
});
