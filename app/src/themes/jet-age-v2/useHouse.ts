// The family's areas, chores and this week's flights, loaded once for the whole
// desk, and the map made from them.

import { createContext, useContext, useMemo } from "react";
import { isFinished, isTask } from "../../../shared/tasks.ts";
import type {
  AreaWithHealth,
  Chore,
  ChoreSession,
  Summary,
  Tonight,
  WeekDone,
} from "../../../shared/types.ts";
import { api, onChanged } from "../../lib/api.ts";
import { useOpenSessions } from "../../lib/sessions.ts";
import { useLoad } from "../../lib/useLoad.ts";
import { type Airport, buildWorld, landColour, type World } from "./world.ts";

/** Someone else may finish a chore while this is open, and their plane should fly. */
const REFRESH_MS = 60_000;

export interface House {
  summary: Summary;
  areas: AreaWithHealth[];
  chores: Chore[];
  week: WeekDone[];
  evening: Tonight;
}

let shared: { at: number; request: Promise<House> } | null = null;
let listening = false;

/** The desk and the board ask for the same things at once. They share one set of requests. */
function loadHouse(): Promise<House> {
  if (!listening) {
    listening = true;
    // Heard before any view reloads, so nobody gets an answer from before the change.
    onChanged(() => {
      shared = null;
    });
  }
  const now = Date.now();
  if (shared && now - shared.at < 300) return shared.request;
  const request = Promise.all([
    api<Summary>("/summary"),
    api<AreaWithHealth[]>("/areas"),
    api<Chore[]>("/chores"),
    api<WeekDone[]>("/completions/week"),
    api<Tonight>("/tonight"),
  ]).then(([summary, areas, chores, week, evening]) => ({
    summary,
    areas,
    chores,
    week,
    evening,
  }));
  shared = { at: now, request };
  return request;
}

let made: { key: string; world: World } | null = null;

/** The map. It is made again only when an area or a chore is added, removed, moved or renamed. */
export function worldOf(house: Pick<House, "areas" | "chores" | "week">): World {
  // A task finished this week keeps its airport until Monday, so its route has an end.
  const landed = new Set(house.week.map((d) => d.choreId));
  const pins = house.chores
    .filter((c) => !isFinished(c) || landed.has(c.id))
    .map((c) => ({ id: c.id, title: c.title, areaId: c.areaId, once: isTask(c) }));
  const areas = house.areas.map((a) => ({ id: a.id, name: a.name }));
  const key = JSON.stringify([areas, pins]);
  if (made?.key !== key) made = { key, world: buildWorld(areas, pins) };
  return made.world;
}

export interface HouseOnMap {
  house: House | undefined;
  error: string | null;
  world: World | null;
  sessions: ChoreSession[];
  airport: (choreId: number) => Airport | undefined;
  /** The CSS colour of an area's country. */
  colourOf: (areaId: number | null) => string;
}

/** Loads the house for the desk. The desk shares it with every page through `HouseContext`. */
export function useLoadedHouse(): HouseOnMap {
  const { data: house, error } = useLoad(loadHouse, { refreshMs: REFRESH_MS });
  const { data: sessions } = useOpenSessions();
  const world = useMemo(() => (house ? worldOf(house) : null), [house]);
  return {
    house,
    error,
    world,
    sessions: sessions ?? [],
    airport: (id) => world?.airports.get(id),
    colourOf: (areaId) => {
      const country = world?.countries.find((c) => c.id === areaId);
      return landColour(country ?? { islands: true, index: 0 });
    },
  };
}

const NOTHING: HouseOnMap = {
  house: undefined,
  error: null,
  world: null,
  sessions: [],
  airport: () => undefined,
  colourOf: () => "var(--ja2-land-islands)",
};

export const HouseContext = createContext<HouseOnMap>(NOTHING);
export const useHouse = (): HouseOnMap => useContext(HouseContext);
