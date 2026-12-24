// Black Mesa v2: which room each area gets, how lit it is, where each page goes,
// and how a chore reads as one sentence. The drawing has no tests here.

import { describe, expect, it } from "vitest";
import type { Chore, Tag } from "../shared/types.ts";
import { sections } from "../src/themes/black-mesa-v2/AreaRuns.tsx";
import scene from "../src/themes/black-mesa-v2/assets/scene.json" with { type: "json" };
import {
  assignRooms,
  type Layout,
  lightLevel,
  placeFor,
  ROOMS,
  roomOf,
  roomRect,
  workByRoom,
} from "../src/themes/black-mesa-v2/rooms.ts";
import { rowWords, statusLine, whenDone } from "../src/themes/black-mesa-v2/words.ts";

const areas = (...names: string[]) =>
  names.map((name, i) => ({ id: i + 1, name, ownerId: null, description: "", made: null }));
/** Each area's room, in the order the areas are named. */
const given = (...names: string[]) => {
  const rooms = assignRooms(areas(...names));
  return areas(...names).map((a) => rooms.get(a.id));
};

const TODAY = "2026-12-22";
const NOW = new Date(2026, 11, 22, 19, 30);
const at = (day: number, hour = 7, minute = 10) =>
  new Date(2026, 11, day, hour, minute).toISOString();

const minimum: Tag = {
  id: 1,
  name: "Minimum",
  color: "teal",
  points: 0,
  goesFirst: true,
  builtin: true,
};

/** A daily chore that is due, with nothing else set. */
function chore(patch: Partial<Chore> = {}): Chore {
  return {
    id: 1,
    title: "Wipe the counters",
    areaId: 1,
    cadence: "daily",
    everyDays: null,
    weekday: null,
    flexible: false,
    tags: [],
    energy: "medium",
    firstStep: null,
    steps: [],
    lastDoneAt: null,
    lastDoneBy: null,
    due: true,
    waiting: false,
    waitsFor: [],
    holdsUp: [],
    closed: null,
    startsOn: null,
    dueOn: null,
    estimateMinutes: null,
    estimateSource: null,
    plan: null,
    handoff: null,
    made: null,
    ...patch,
  } as Chore;
}

describe("a room for each area", () => {
  it("goes by what the area is for", () => {
    expect(given("Kitchen", "Laundry", "Downstairs bathroom", "Kids' room")).toEqual([
      "chamber",
      "machines",
      "coolant",
      "biodome",
    ]);
    expect(given("Garage", "Back yard", "Bedrooms", "Living room", "Office")).toEqual([
      "motorpool",
      "topside",
      "bunks",
      "control",
      "archive",
    ]);
  });

  it("gives an area nobody planned for a room that is free", () => {
    expect(given("Hallway", "Kitchen")).toEqual(["archive", "chamber"]);
    expect(given("Hallway", "Office", "Stairs")).toEqual(["control", "archive", "motorpool"]);
  });

  it("gives a second kitchen a room of its own", () => {
    const [first, second] = given("Kitchen", "Outdoor kitchen");
    expect(first).toBe("chamber");
    expect(second).toBe("topside");
  });

  it("shares only the stores, and only once all nine rooms are taken", () => {
    const rooms = given(..."abcdefghijkl".split("").map((c) => `Area ${c}`));
    expect(new Set(rooms.slice(0, 9)).size).toBe(9);
    expect(rooms.slice(9)).toEqual(["archive", "archive", "archive"]);
  });

  it("keeps an area where it was when another is added", () => {
    const before = assignRooms(areas("Kitchen", "Bathroom"));
    const after = assignRooms(areas("Kitchen", "Bathroom", "Kitchenette", "Guest room"));
    for (const [id, room] of before) expect(after.get(id)).toBe(room);
  });
});

describe("the light in a room", () => {
  it("is full with nothing left, and dark with nothing done", () => {
    expect(lightLevel({ left: 0, done: 0 })).toBe(1);
    expect(lightLevel({ left: 0, done: 3 })).toBe(1);
    expect(lightLevel({ left: 3, done: 0 })).toBe(0);
  });

  it("comes up part way, and never looks finished early", () => {
    const some = lightLevel({ left: 2, done: 1 });
    const more = lightLevel({ left: 1, done: 2 });
    expect(some).toBeGreaterThan(0);
    expect(more).toBeGreaterThan(some);
    expect(more).toBeLessThan(0.75);
  });

  it("counts what is due, and what was done today", () => {
    const rooms = assignRooms(areas("Kitchen", "Laundry"));
    const work = workByRoom(
      [
        chore(),
        chore({ due: false, lastDoneAt: at(22) }),
        chore({ due: false, lastDoneAt: at(20) }),
        chore({ areaId: 2, due: false }),
      ],
      rooms,
      TODAY,
    );
    expect(work.get("chamber")).toEqual({ left: 1, done: 1 });
    expect(work.get("machines")).toEqual({ left: 0, done: 0 });
  });

  it("never counts a chore with no area against an area's room", () => {
    const loose = chore({ areaId: null });
    expect(roomOf(loose, assignRooms(areas("Kitchen")))).toBe("archive");
    expect(roomOf(loose, assignRooms(areas("Kitchen", "Office")))).toBeNull();
    const plan = { id: 1, title: "Trip" } as Chore["plan"];
    expect(roomOf(chore({ plan }), assignRooms(areas("Kitchen")))).toBeNull();
  });
});

describe("where each page goes", () => {
  const none = { tab: null, area: null, bay: null };
  it("has a place for every page, and the lift for one it doesn't know", () => {
    expect(placeFor("/", none)).toEqual({ kind: "whole" });
    expect(placeFor("/chores", none)).toEqual({ kind: "walk" });
    expect(placeFor("/chores", { ...none, tab: "plans" })).toEqual({ kind: "silo" });
    expect(placeFor("/calendar", { ...none, bay: 2 })).toEqual({ kind: "platform", bay: 2 });
    expect(placeFor("/family", none)).toEqual({ kind: "room", room: "bunks", on: true });
    expect(placeFor("/something-new", none)).toEqual({ kind: "shaft" });
  });

  it("stands a chore in its area's room, with the light as it is", () => {
    expect(placeFor("/chores/12", { ...none, area: "coolant" })).toEqual({
      kind: "room",
      room: "coolant",
      on: false,
    });
    expect(placeFor("/chores/12", none)).toEqual({ kind: "silo" });
    expect(placeFor("/one", { ...none, area: "coolant" })).toEqual({
      kind: "alone",
      room: "coolant",
    });
  });

  it("crops every room the right way up, on a phone and a desktop", () => {
    for (const room of ROOMS) {
      for (const wide of [true, false]) {
        const [x0, x1, z0, z1] = roomRect(scene as unknown as Layout, room, wide);
        expect(x1).toBeGreaterThan(x0);
        expect(z1).toBeGreaterThan(z0);
      }
    }
  });
});

describe("the line under the greeting", () => {
  it.each([
    [0, { total: 2, done: 2 }, "All yours are done. Enjoy the couch."],
    [6, { total: 3, done: 1 }, "Six to do. Two are the minimum."],
    [4, { total: 1, done: 0 }, "Four to do. One is the minimum."],
    [1, { total: 1, done: 0 }, "One to do. It's the minimum."],
    [2, { total: 2, done: 0 }, "Two to do. They're the minimum."],
    [3, { total: 2, done: 2 }, "Minimum done. The rest can wait."],
    [12, { total: 0, done: 0 }, "12 to do."],
  ])("with %i left and %o", (left, min, line) => {
    expect(statusLine(left, min)).toBe(line);
  });
});

describe("a chore as a sentence", () => {
  const facts = { today: TODAY, now: NOW, handoff: null, others: [] };

  it("says where and how often", () => {
    expect(rowWords(chore(), { ...facts, areaName: "Kitchen" })).toEqual({
      lead: null,
      rest: "Kitchen, daily",
    });
    expect(rowWords(chore({ cadence: "every", everyDays: 3, flexible: true }), facts).rest).toBe(
      "Every 3 days or so",
    );
  });

  it("leads with the minimum, a handoff and whoever is on it", () => {
    const words = rowWords(chore({ tags: [minimum] }), {
      ...facts,
      who: "Alex",
      handoff: "Sam asks for a hand",
      others: ["Sam", "Priya"],
    });
    expect(words.lead).toBe("Sam and Priya are on it now. Sam asks for a hand. Minimum.");
    expect(words.rest).toBe("Alex, daily");
  });

  it("keeps what the app's row says in tags", () => {
    const outside = { ...minimum, id: 2, name: "Outside", goesFirst: false, builtin: false };
    const words = rowWords(
      chore({
        cadence: "once",
        dueOn: "2026-12-24",
        energy: "low",
        estimateMinutes: 10,
        estimateSource: "typed",
        steps: [
          { id: 1, text: "a", done: true },
          { id: 2, text: "b", done: false },
        ],
        tags: [outside],
      }),
      { ...facts, areaName: "Yard", best: "4 min" },
    );
    expect(words.rest).toBe(
      "Yard, due Thursday, about 10 min, 1 of 2 steps, low energy, Outside, your best is 4 min",
    );
  });

  it("says who did it, once it is done", () => {
    const done = chore({ due: false, lastDoneAt: at(22), lastDoneBy: 2 });
    expect(rowWords(done, { ...facts, doneBy: "Sam" }).rest).toBe("Done by Sam, 7:10 AM");
    expect(whenDone(at(21), NOW)).toBe("yesterday");
    expect(whenDone(at(14), NOW)).toBe("Dec 14");
  });
});

describe("the Chores list", () => {
  it("goes down the building, with chores that have no area last", () => {
    const home = areas("Bedrooms", "Kitchen", "Yard");
    const list = [
      chore({ id: 1, areaId: null }),
      chore({ id: 2, areaId: 1 }),
      chore({ id: 3, areaId: 2 }),
      chore({ id: 4, areaId: 3 }),
      chore({ id: 5, areaId: 2 }),
    ];
    const runs = sections(list, home);
    expect(runs.map((r) => r.area?.name ?? null)).toEqual(["Yard", "Kitchen", "Bedrooms", null]);
    // Nothing is lost, and each area keeps the order it was given.
    expect(runs.flatMap((r) => r.chores.map((c) => c.id))).toEqual([4, 3, 5, 2, 1]);
  });
});
