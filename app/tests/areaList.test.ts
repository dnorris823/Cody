// Which areas the Areas tab shows, and in what order. Invented areas.

import { beforeEach, describe, expect, it } from "vitest";
import type { AreaWithHealth } from "../shared/types.ts";
import {
  AREA_VIEW_KEY,
  type AreaView,
  DEFAULT_AREA_VIEW,
  readAreaView,
  viewAreas,
  writeAreaView,
} from "../src/lib/areaList.ts";

const ME = 1;
const SAM = 2;

const area = (id: number, name: string, fields: Partial<AreaWithHealth> = {}): AreaWithHealth => ({
  id,
  name,
  ownerId: ME,
  description: "",
  made: null,
  health: null,
  ...fields,
});

const AREAS = [
  area(1, "Kitchen", { health: 0.9 }),
  area(2, "Garage", { ownerId: SAM, health: 0.2 }),
  area(3, "Attic", { ownerId: null }),
];
const COUNTS: Record<number, number> = { 1: 4, 2: 1, 3: 0 };
const count = (id: number) => COUNTS[id] ?? 0;
const view = (patch: Partial<AreaView>): AreaView => ({ ...DEFAULT_AREA_VIEW, ...patch });
const names = (areas: AreaWithHealth[]) => areas.map((a) => a.name);

describe("the Areas tab list", () => {
  it("shows every area A to Z by default", () => {
    expect(names(viewAreas(AREAS, DEFAULT_AREA_VIEW, ME, count))).toEqual([
      "Attic",
      "Garage",
      "Kitchen",
    ]);
  });

  it("filters by owner", () => {
    expect(names(viewAreas(AREAS, view({ owner: "mine" }), ME, count))).toEqual(["Kitchen"]);
    expect(names(viewAreas(AREAS, view({ owner: SAM }), ME, count))).toEqual(["Garage"]);
    expect(names(viewAreas(AREAS, view({ owner: "nobody" }), ME, count))).toEqual(["Attic"]);
  });

  it("puts the least fresh area first, and areas with no meter last", () => {
    expect(names(viewAreas(AREAS, view({ sort: "attention" }), ME, count))).toEqual([
      "Garage",
      "Kitchen",
      "Attic",
    ]);
  });

  it("sorts by how many chores an area has", () => {
    expect(names(viewAreas(AREAS, view({ sort: "chores" }), ME, count))).toEqual([
      "Kitchen",
      "Garage",
      "Attic",
    ]);
  });

  it("leaves the input list alone", () => {
    viewAreas(AREAS, DEFAULT_AREA_VIEW, ME, count);
    expect(names(AREAS)).toEqual(["Kitchen", "Garage", "Attic"]);
  });
});

describe("the saved area view", () => {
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
    writeAreaView(view({ owner: "mine", sort: "attention" }));
    expect(readAreaView()).toEqual(view({ owner: "mine", sort: "attention" }));
  });

  it("falls back to the default when the saved value is broken", () => {
    store.set(AREA_VIEW_KEY, JSON.stringify({ owner: "mine", sort: "size" }));
    expect(readAreaView()).toEqual(DEFAULT_AREA_VIEW);
  });
});
