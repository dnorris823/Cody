import { useEffect, useSyncExternalStore } from "react";
import type { HolidayId } from "../../../../shared/holidays.ts";
import { useSceneHoliday } from "../../sceneHoliday.ts";
import { HOLIDAY_ART, type HolidayArt } from "./holidays.ts";

// The holidays that have loaded. It is one store for the whole page, because the art can
// come between the moment a print is drawn and the moment it starts to listen. React looks
// at the store once more when it starts to listen, so that print changes too.

const here = new Map<HolidayId, HolidayArt>();
const asked = new Set<HolidayId>();
const listeners = new Set<() => void>();

export const holidayStore = {
  get: (id: HolidayId | null): HolidayArt | null => (id && here.get(id)) || null,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  /** Loads a holiday once, however many pictures ask for it. */
  ask: async (id: HolidayId): Promise<void> => {
    if (asked.has(id)) return;
    asked.add(id);
    try {
      const { art } = await HOLIDAY_ART[id]();
      here.set(id, art);
      for (const listener of listeners) listener();
    } catch {
      // Cody can't be reached. The scene is whole without it, and the next picture asks again.
      asked.delete(id);
    }
  },
};

/** What today's holiday adds, or null. It loads when it is first asked for. */
export function useHolidayArt(): HolidayArt | null {
  const id = useSceneHoliday();
  useEffect(() => {
    if (id) void holidayStore.ask(id);
  }, [id]);
  return useSyncExternalStore(
    holidayStore.subscribe,
    () => holidayStore.get(id),
    () => null,
  );
}
