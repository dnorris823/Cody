// Jet Age v2: the map of the house, the teleprinter's printing, and the promise
// that its chat panel has every piece the app's own panel has.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pages } from "../src/pages/registry.tsx";
import { punches, ready, units, upTo } from "../src/themes/jet-age-v2/printed.ts";
import { DESKTOP, placeOf, viewOf } from "../src/themes/jet-age-v2/views.ts";
import { airportCodes, angle, buildWorld, lonLat } from "../src/themes/jet-age-v2/world.ts";

const areas = [
  { id: 1, name: "Kitchen" },
  { id: 2, name: "Garage" },
  { id: 3, name: "Yard" },
];
const chore = (id: number, title: string, areaId: number | null, once = false) => ({
  id,
  title,
  areaId,
  once,
});
const chores = [
  chore(1, "Run the dishwasher", 1),
  chore(2, "Wash bottles", 1),
  chore(3, "Sweep the floor", 2),
  chore(4, "Rake the leaves", 3),
  chore(5, "Buy a birthday card", null),
];

describe("airport codes", () => {
  it("gives every chore three letters of its own", () => {
    const many = Array.from({ length: 300 }, (_, i) => ({ id: i + 1, title: "Water the plants" }));
    const codes = [...airportCodes(many).values()];
    expect(new Set(codes).size).toBe(300);
    for (const code of codes) expect(code).toMatch(/^[A-Z]{3}$/);
  });

  it("keeps a chore's code when the list comes in another order or grows", () => {
    const before = airportCodes(chores);
    const after = airportCodes([...chores, { id: 9, title: "Run the dryer" }].reverse());
    for (const [id, code] of before) expect(after.get(id)).toBe(code);
  });

  it("copes with titles that have no letters", () => {
    const codes = [
      ...airportCodes([
        { id: 1, title: "123" },
        { id: 2, title: "🧺" },
        { id: 3, title: "Ñandú" },
      ]).values(),
    ];
    expect(new Set(codes).size).toBe(3);
    for (const code of codes) expect(code).toMatch(/^[A-Z]{3}$/);
  });
});

describe("the map", () => {
  const spots = (list = chores) =>
    new Map([...buildWorld(areas, list).airports].map(([id, a]) => [id, lonLat(a.at)]));

  it("is the same every time, so a chore is always in the same place", () => {
    expect(spots()).toEqual(spots([...chores].reverse()));
  });

  it("doesn't move a chore when a task comes or goes", () => {
    const before = spots();
    const after = spots([...chores, chore(20, "Fix the shelf", 1, true)]);
    for (const { id } of chores) {
      if (id !== 5) expect(after.get(id)).toEqual(before.get(id));
    }
  });

  it("puts a chore on its own area's land, and one with no area on the islands", () => {
    const { countries, airports } = buildWorld(areas, chores);
    for (const c of chores) {
      const spot = airports.get(c.id);
      expect(spot?.country.id ?? null).toBe(c.areaId);
      const nearest = [...countries].sort(
        (a, b) => angle(a.centre, spot?.at ?? a.centre) - angle(b.centre, spot?.at ?? b.centre),
      )[0];
      if (c.areaId !== null) expect(nearest?.id).toBe(c.areaId);
    }
  });

  it("draws a house with no areas and no chores", () => {
    expect(buildWorld([], []).airports.size).toBe(0);
  });
});

describe("the window", () => {
  it("has a place for every page in the app", () => {
    for (const page of pages) {
      const { scene } = placeOf(page.path.replace(":id", "7"));
      const view = viewOf(scene, 390, 288, false, null);
      expect(view.r).toBeGreaterThan(0);
    }
    expect(placeOf("/chores/7")).toMatchObject({ scene: "detail", chore: 7, area: null });
    expect(placeOf("/chores/areas/3")).toMatchObject({ scene: "detail", chore: null, area: 3 });
    expect(placeOf("/plans/2")).toMatchObject({ scene: "detail", plan: 2 });
  });

  it("changes to the desktop layout at the width its styles do", () => {
    for (const name of ["desk", "board", "printer", "pages", "controls"]) {
      const css = readFileSync(`src/themes/jet-age-v2/${name}.css`, "utf8");
      expect(css).toContain(DESKTOP);
    }
  });
});

describe("printing an answer", () => {
  const shown = (text: string) => units(text).map((u) => upTo(text, u.end));

  it("prints a word at a time, and never half a mark", () => {
    const text = "Marked **Run the dishwasher** done.\n- See [the guide](https://example.com/a)";
    for (const part of shown(text)) {
      expect(part.split("**").length % 2).toBe(1);
      expect(part).not.toMatch(/\[[^\]]*$|\]\([^)]*$/);
    }
    expect(shown(text).at(-1)).toBe(text);
  });

  it("strikes a link's words and not its address", () => {
    expect(units("[the guide](https://example.com/a)")).toEqual([{ end: 34, letters: 9 }]);
  });

  it("waits for the end of a word and of a link", () => {
    expect(ready("Run the dish", false)).toBe(8);
    expect(ready("Run the dishwasher ", false)).toBe(19);
    expect(ready("See [the gui", false)).toBe(4);
    expect(ready("See [the guide](https://exam", false)).toBe(4);
    expect(ready("See [the guide](https://exam", true)).toBe(28);
  });

  it("uses up every letter of the text", () => {
    const text = "Two chores.\n- **Wash bottles**, 15 minutes\n\nThat's all [1] for now.";
    expect(units(text).at(-1)?.end).toBe(text.length);
    let at = 0;
    for (const u of units(text)) {
      expect(u.end).toBeGreaterThan(at);
      at = u.end;
    }
  });

  it("punches a title in the card code of the time", () => {
    // A is a hole in the top zone and one in row 1. A space punches nothing.
    expect(punches("A").split("M").length - 1).toBe(2);
    expect(punches("a b").split("M").length - 1).toBe(4);
    expect(punches("42")).toBe("");
  });
});

describe("Cody on the teleprinter", () => {
  it("has every piece the app's own chat panel has", () => {
    const pieces = readFileSync("src/components/ChatParts.tsx", "utf8").matchAll(
      /export function (\w+)/g,
    );
    const panel = readFileSync("src/themes/jet-age-v2/Teleprinter.tsx", "utf8");
    for (const [, piece] of pieces) expect(panel).toMatch(new RegExp(`<${piece}|${piece}\\(`));
  });
});
