import type { Area, Chore } from "../../../shared/types.ts";

// Which room of the facility each area of the home gets, how lit it is, and
// where the camera stands for each page. No drawing happens here, so all of it
// can be tested.

/** From the top of the building down, the way the Chores page walks it. */
export const ROOMS = [
  "topside",
  "control",
  "chamber",
  "biodome",
  "machines",
  "coolant",
  "motorpool",
  "bunks",
  "archive",
] as const;
export type Room = (typeof ROOMS)[number];

/** The room that does the same job, by the words people use for a part of a home. */
const MATCH: readonly [Room, RegExp][] = [
  ["chamber", /kitchen|cook/],
  ["machines", /laundry|utility|washer/],
  ["coolant", /bath|toilet|shower|restroom|washroom|powder|pool/],
  ["biodome", /nursery|kid|child|baby|play ?room|toy|plants/],
  ["motorpool", /garage|car\b|cars\b|shed|workshop|driveway/],
  ["topside", /yard|garden|outdoor|outside|patio|lawn|porch|deck|balcony/],
  ["bunks", /bed ?room|guest|sleep/],
  ["control", /living|lounge|family room|\bden\b|great room|\btv\b|media/],
  ["archive", /office|storage|basement|attic|closet|pantry|study|everything|other|the rest|misc/],
];

/** Where an area with no match goes, the plainest rooms first. */
const SPARE: readonly Room[] = [
  "archive",
  "control",
  "motorpool",
  "machines",
  "biodome",
  "bunks",
  "coolant",
  "chamber",
  "topside",
];

/** The stores hold whatever has no room of its own. */
const SHARED: Room = "archive";

export interface RoomUse {
  room: Room;
  areas: Pick<Area, "id" | "name">[];
}

/**
 * A room for every area. Names are matched first, oldest area first, then the
 * rest take what is free. No two areas share a room until all nine are taken.
 * After that they share the stores. Adding an area never moves an older one that
 * matched by name.
 */
export function assignRooms(areas: readonly Pick<Area, "id" | "name">[]): Map<number, Room> {
  const inOrder = [...areas].sort((a, b) => a.id - b.id);
  const taken = new Set<Room>();
  const rooms = new Map<number, Room>();
  const give = (id: number, room: Room) => {
    taken.add(room);
    rooms.set(id, room);
  };
  for (const area of inOrder) {
    const name = area.name.toLowerCase();
    const match = MATCH.find(([room, words]) => !taken.has(room) && words.test(name));
    if (match) give(area.id, match[0]);
  }
  for (const area of inOrder) {
    if (rooms.has(area.id)) continue;
    give(area.id, SPARE.find((room) => !taken.has(room)) ?? SHARED);
  }
  return rooms;
}

export interface Work {
  /** Due now, for anyone. */
  left: number;
  /** Done today, by anyone. */
  done: number;
}

const NONE: Work = { left: 0, done: 0 };

/** The day an instant falls on, on this device. */
function dayOf(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * The room a chore's light is in. A chore with no area has the stores, unless an
 * area has them, because a room must only ever count its own work. A plan's tasks
 * belong to the plan, and so to the silo.
 */
export function roomOf(
  chore: Pick<Chore, "areaId" | "plan">,
  rooms: ReadonlyMap<number, Room>,
): Room | null {
  if (chore.plan !== null) return null;
  if (chore.areaId !== null) return rooms.get(chore.areaId) ?? null;
  return [...rooms.values()].includes(SHARED) ? null : SHARED;
}

/** What each room has left and has had done today. */
export function workByRoom(
  chores: readonly Pick<Chore, "areaId" | "due" | "lastDoneAt" | "plan">[],
  rooms: ReadonlyMap<number, Room>,
  today: string,
): Map<Room, Work> {
  const work = new Map<Room, Work>();
  for (const chore of chores) {
    const room = roomOf(chore, rooms);
    if (room === null) continue;
    const now = work.get(room) ?? NONE;
    const done = !chore.due && chore.lastDoneAt !== null && dayOf(chore.lastDoneAt) === today;
    work.set(room, { left: now.left + Number(chore.due), done: now.done + Number(done) });
  }
  return work;
}

/**
 * How bright a room is, from 0 to 1. Fully lit with nothing left to do, dark
 * with nothing done, and part way in between.
 */
export function lightLevel({ left, done }: Work = NONE): number {
  if (left === 0) return 1;
  return done === 0 ? 0 : 0.2 + 0.5 * (done / (left + done));
}

// ------------------------------------------------------------------ camera

/** A rectangle of the building, in metres: left, right, bottom, top. */
export type Rect = readonly [number, number, number, number];

export interface View {
  /** The middle of the picture, and how many pixels a metre takes there. */
  x: number;
  z: number;
  ppu: number;
  /** How far back the eye stands, and where. */
  d: number;
  ex: number;
  ez: number;
}
export type Eye = Pick<View, "d" | "ex" | "ez">;

/** The eye for the whole mountain. */
export const FAR: Eye = { d: 62, ex: 1, ez: 2.2 };

export interface Layout {
  rooms: Record<Exclude<Room, "topside">, Rect>;
  silo: Rect;
  shaft: Rect;
  /** How wide one bay of the tram platform is. */
  bay: number;
}

/** How the picture is cropped when a page stands in one room. */
export function roomRect(at: Layout, room: Room, wide: boolean): Rect {
  if (room === "topside") return wide ? [-19, 20, -3.4, 13.5] : [-16.5, 7.5, -2.9, 9.4];
  if (room === "chamber") return wide ? [-9, 9, -17.6, -1.2] : [-6.6, 6.6, -17.1, -6.2];
  const [x0, x1, z0, z1] = at.rooms[room];
  const side = wide ? 2.6 : 0.95;
  return [x0 - side, x1 + side, z0 - (wide ? 1.8 : 1), z1 + (wide ? 2.6 : 1.7)];
}

/** Where the camera stands in a room: close, at a person's height. */
export function roomEye(at: Layout, room: Room, wide: boolean): Eye {
  if (room === "topside") return { d: 30, ex: -3, ez: 3 };
  if (room === "chamber") return { d: wide ? 19 : 15, ex: 0, ez: -11.6 };
  const [x0, x1, z0] = at.rooms[room];
  return { d: wide ? 15 : 12, ex: (x0 + x1) / 2, ez: z0 + 3.5 };
}

/** What a page shows. */
export type Place =
  /** The whole mountain. */
  | { kind: "whole" }
  /** Down the building, room by room, as the list scrolls. */
  | { kind: "walk" }
  /** The tram platform, at one of its seven bays, or the whole line. */
  | { kind: "platform"; bay: number | null }
  /** `on` lights the room whatever is left to do there: the page is a place, not a list. */
  | { kind: "room"; room: Room; on: boolean }
  /** One room lit, and nothing else. */
  | { kind: "alone"; room: Room }
  | { kind: "silo" }
  /** The lift shaft. It goes down as the page scrolls. */
  | { kind: "shaft" };

/**
 * The place each page has. `area` is the room of the area the page is about, or
 * null when there is none. A path nobody planned for gets the lift, which goes
 * everywhere.
 */
export function placeFor(
  path: string,
  { tab, area, bay }: { tab: string | null; area: Room | null; bay: number | null },
): Place {
  if (path === "/") return { kind: "whole" };
  if (path === "/chores") {
    if (tab === "areas") return { kind: "whole" };
    return tab === "plans" ? { kind: "silo" } : { kind: "walk" };
  }
  if (path === "/calendar") return { kind: "platform", bay };
  if (path === "/one") return { kind: "alone", room: area ?? "control" };
  if (path.startsWith("/chores/")) {
    return area ? { kind: "room", room: area, on: false } : { kind: "silo" };
  }
  if (path.startsWith("/plans/")) return { kind: "silo" };
  const room = PLACES[path];
  return room ? { kind: "room", room, on: true } : { kind: "shaft" };
}

const PLACES: Record<string, Room> = {
  "/family": "bunks",
  "/me": "bunks",
  "/perks": "archive",
  "/notes": "control",
  "/settings": "machines",
  "/reset": "topside",
  "/tell": "topside",
  "/check": "control",
};
