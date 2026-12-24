import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { notifyChanged } from "../src/lib/api.ts";
import { sharing } from "../src/lib/sharing.ts";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", new EventTarget());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("shares one request, until time passes or something changes", async () => {
  let calls = 0;
  const ask = sharing(async () => ++calls);
  expect(await Promise.all([ask(), ask(), ask()])).toEqual([1, 1, 1]);
  // Somebody opens a chore's card and taps Start at once.
  notifyChanged();
  expect(await Promise.all([ask(), ask()])).toEqual([2, 2]);
  vi.advanceTimersByTime(1000);
  expect(await ask()).toBe(3);
});
