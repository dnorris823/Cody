// Which chores the Chores page list shows, and in what order. Invented chores.

import { beforeEach, describe, expect, it } from "vitest";
import { ALWAYS } from "../shared/choreDates.ts";
import type { Chore } from "../shared/types.ts";
import {
  type ChoreView,
  DEFAULT_VIEW,
  readView,
  VIEW_KEY,
  viewChores,
  writeView,
} from "../src/lib/choreList.ts";
import { pointsWorth } from "./pointsFixture.ts";
import { MINIMUM, tagOf } from "./tagFixture.ts";

const ME = 1;
const SAM = 2;
const AREAS: Record<number, string> = { 10: "Kitchen", 20: "Garage" };
const areaName = (id: number | null) => (id === null ? undefined : AREAS[id]);

function chore(id: number, fields: Partial<Chore> = {}): Chore {
  return {
    id,
    title: `Chore ${id}`,
    areaId: null,
    assigneeId: null,
    effectiveAssigneeId: ME,
    cadence: "daily",
    everyDays: null,
    weekday: null,
    ...ALWAYS,
    closed: null,
    flexible: false,
    tags: [],
    energy: "medium",
    firstStep: null,
    steps: [],
    points: pointsWorth(),
    estimateMinutes: null,
    estimateSource: null,
    typedEstimateMinutes: null,
    plan: null,
    handoff: null,
    made: null,
    waiting: false,
    whoDoes: "owner",
    turnOrder: [],
    movedTo: null,
    movedFrom: null,
    waitsFor: [],
    holdsUp: [],
    lastDoneAt: null,
    lastDoneBy: null,
    due: true,
    freshness: "due",
    createdAt: "2026-11-01T12:00:00.000Z",
    ...fields,
  };
}

const view = (patch: Partial<ChoreView>): ChoreView => ({ ...DEFAULT_VIEW, ...patch });
const ids = (chores: Chore[]) => chores.map((c) => c.id);

describe("filters", () => {
  const chores = [
    chore(1, { areaId: 10 }),
    chore(2, { areaId: 20, effectiveAssigneeId: SAM }),
    chore(3, { effectiveAssigneeId: null, due: false, lastDoneAt: "2026-11-05T12:00:00.000Z" }),
  ];

  it("shows everything by default", () => {
    expect(ids(viewChores(chores, DEFAULT_VIEW, ME, areaName))).toHaveLength(3);
  });

  it("filters by whose chore it is", () => {
    expect(ids(viewChores(chores, view({ who: "mine" }), ME, areaName))).toEqual([1]);
    expect(ids(viewChores(chores, view({ who: SAM }), ME, areaName))).toEqual([2]);
    expect(ids(viewChores(chores, view({ who: "nobody" }), ME, areaName))).toEqual([3]);
  });

  it("filters by area, including chores with no area", () => {
    expect(ids(viewChores(chores, view({ area: 20 }), ME, areaName))).toEqual([2]);
    expect(ids(viewChores(chores, view({ area: "none" }), ME, areaName))).toEqual([3]);
  });

  it("filters by tag, including chores with no tag", () => {
    const tagged = [
      chore(1, { tags: [MINIMUM, tagOf("Outside")] }),
      chore(2, { tags: [tagOf("Outside")] }),
      chore(3),
    ];
    const outside = tagOf("Outside").id;
    expect(ids(viewChores(tagged, view({ tag: outside }), ME, areaName))).toEqual([1, 2]);
    expect(ids(viewChores(tagged, view({ tag: MINIMUM.id }), ME, areaName))).toEqual([1]);
    expect(ids(viewChores(tagged, view({ tag: "none" }), ME, areaName))).toEqual([3]);
  });

  it("filters by due or done", () => {
    expect(ids(viewChores(chores, view({ show: "due" }), ME, areaName))).toEqual([1, 2]);
    expect(ids(viewChores(chores, view({ show: "done" }), ME, areaName))).toEqual([3]);
  });
});

describe("sorting", () => {
  it("puts due chores first, the longest waiting first", () => {
    const chores = [
      chore(1, { due: false, title: "A" }),
      chore(2, { createdAt: "2026-11-20T12:00:00.000Z" }),
      chore(3, { createdAt: "2026-11-02T12:00:00.000Z" }),
    ];
    expect(ids(viewChores(chores, DEFAULT_VIEW, ME, areaName))).toEqual([3, 2, 1]);
  });

  it("puts due chores with a goes-first tag on top, and leaves done ones in place", () => {
    const chores = [
      chore(1, { createdAt: "2026-10-01T12:00:00.000Z" }),
      chore(2, { tags: [MINIMUM] }),
      chore(3, { title: "Z", due: false, tags: [MINIMUM] }),
      chore(4, { title: "A", due: false }),
    ];
    expect(ids(viewChores(chores, DEFAULT_VIEW, ME, areaName))).toEqual([2, 1, 4, 3]);
  });

  it("sorts quickest first, with no estimate last", () => {
    const chores = [
      chore(1, { estimateMinutes: null }),
      chore(2, { estimateMinutes: 15 }),
      chore(3, { estimateMinutes: 0 }),
    ];
    expect(ids(viewChores(chores, view({ sort: "quickest" }), ME, areaName))).toEqual([3, 2, 1]);
  });

  it("sorts by points, highest first", () => {
    const chores = [
      chore(1, { points: pointsWorth(1) }),
      chore(2, { points: pointsWorth(7) }),
      chore(3, { points: pointsWorth(3) }),
    ];
    expect(ids(viewChores(chores, view({ sort: "points" }), ME, areaName))).toEqual([2, 3, 1]);
  });

  it("sorts by area name, with no area last", () => {
    const chores = [chore(1), chore(2, { areaId: 10 }), chore(3, { areaId: 20 })];
    expect(ids(viewChores(chores, view({ sort: "area" }), ME, areaName))).toEqual([3, 2, 1]);
  });

  it("sorts A to Z", () => {
    const chores = [chore(1, { title: "Mop" }), chore(2, { title: "Dust" })];
    expect(ids(viewChores(chores, view({ sort: "name" }), ME, areaName))).toEqual([2, 1]);
  });

  it("leaves the input list alone", () => {
    const chores = [chore(1, { title: "Mop" }), chore(2, { title: "Dust" })];
    viewChores(chores, view({ sort: "name" }), ME, areaName);
    expect(ids(chores)).toEqual([1, 2]);
  });
});

describe("the saved view", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    globalThis.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    } as Storage;
  });

  it("comes back after a reload", () => {
    writeView(view({ who: "mine", sort: "quickest" }));
    expect(readView()).toEqual(view({ who: "mine", sort: "quickest" }));
  });

  it("keeps a view saved before the tag filter", () => {
    const { tag, ...old } = view({ who: "mine", area: 20 });
    store.set(VIEW_KEY, JSON.stringify(old));
    expect(readView()).toEqual(view({ who: "mine", area: 20 }));
  });

  it("falls back to the default when the saved value is broken", () => {
    store.set(VIEW_KEY, "{not json");
    expect(readView()).toEqual(DEFAULT_VIEW);
    store.set(VIEW_KEY, JSON.stringify({ ...DEFAULT_VIEW, sort: "colour" }));
    expect(readView()).toEqual(DEFAULT_VIEW);
  });
});
