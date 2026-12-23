import { useMemo } from "react";
import type { AreaWithHealth, Chore, Plan } from "../../../shared/types.ts";
import { api } from "../../lib/api.ts";
import { todayHere } from "../../lib/points.ts";
import { useLoad } from "../../lib/useLoad.ts";
import { assignRooms, lightLevel, ROOMS, type Room, type Work, workByRoom } from "./rooms.ts";

/** Other people do chores too. Look again this often while the page is visible. */
const REFRESH_MS = 60_000;

export interface Building {
  areas: AreaWithHealth[];
  chores: Chore[];
  rooms: Map<number, Room>;
  work: Map<Room, Work>;
  levels: Map<Room, number>;
  /** The next plan that isn't over, for the rocket in the silo. */
  plan: Plan | null;
}

/** Everything the picture shows: who has which room, and what is left in it. */
export function useBuilding(): Building | null {
  const { data } = useLoad(
    async () => {
      const [areas, chores, plans] = await Promise.all([
        api<AreaWithHealth[]>("/areas"),
        api<Chore[]>("/chores"),
        api<Plan[]>("/plans"),
      ]);
      return { areas, chores, plans };
    },
    { refreshMs: REFRESH_MS },
  );
  return useMemo(() => {
    if (!data) return null;
    const today = todayHere();
    const rooms = assignRooms(data.areas);
    const work = workByRoom(data.chores, rooms, today);
    const open = data.plans
      .filter((p) => p.closedAt === null && p.endsOn >= today)
      .sort((a, b) => a.eventOn.localeCompare(b.eventOn));
    return {
      areas: data.areas,
      chores: data.chores,
      rooms,
      work,
      levels: new Map(ROOMS.map((room) => [room, lightLevel(work.get(room))])),
      plan: open[0] ?? null,
    };
  }, [data]);
}
