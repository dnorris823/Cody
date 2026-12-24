// The order of the areas on the House page. Invented areas.

import { beforeEach, describe, expect, it } from "vitest";
import type { AreaWithHealth } from "../shared/types.ts";
import { AREA_VIEW_KEY, readAreaSort, sortAreas, writeAreaSort } from "../src/lib/areaList.ts";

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
const names = (areas: AreaWithHealth[]) => areas.map((a) => a.name);

describe("the areas on the House page", () => {
  it("sorts A to Z", () => {
    expect(names(sortAreas(AREAS, "name", count))).toEqual(["Attic", "Garage", "Kitchen"]);
  });

  it("puts the least fresh area first, and areas with no meter last", () => {
    expect(names(sortAreas(AREAS, "attention", count))).toEqual(["Garage", "Kitchen", "Attic"]);
  });

  it("sorts by how many chores an area has", () => {
    expect(names(sortAreas(AREAS, "chores", count))).toEqual(["Kitchen", "Garage", "Attic"]);
  });

  it("leaves the input list alone", () => {
    sortAreas(AREAS, "name", count);
    expect(names(AREAS)).toEqual(["Kitchen", "Garage", "Attic"]);
  });
});

describe("the saved order", () => {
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
    writeAreaSort("attention");
    expect(readAreaSort()).toBe("attention");
  });

  it("reads what the old Areas tab saved", () => {
    store.set(AREA_VIEW_KEY, JSON.stringify({ owner: "mine", sort: "chores" }));
    expect(readAreaSort()).toBe("chores");
  });

  it("falls back to A to Z when the saved value is broken", () => {
    store.set(AREA_VIEW_KEY, JSON.stringify({ sort: "size" }));
    expect(readAreaSort()).toBe("name");
    store.set(AREA_VIEW_KEY, "not json");
    expect(readAreaSort()).toBe("name");
  });
});
