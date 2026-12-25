import { useEffect, useState } from "react";
import type { HolidayId } from "../../../../shared/holidays.ts";
import { useSceneHoliday } from "../../sceneHoliday.ts";
import { HOLIDAY_ART, type HolidayArt } from "./holidays.ts";

/** The ones that have loaded. The next picture on the page has them at once. */
const here = new Map<HolidayId, HolidayArt>();

/** What today's holiday adds, or null. It loads when it is first asked for. */
export function useHolidayArt(): HolidayArt | null {
  const id = useSceneHoliday();
  const [, look] = useState(0);
  useEffect(() => {
    if (!id || here.has(id)) return;
    let gone = false;
    HOLIDAY_ART[id]().then(
      ({ art }) => {
        here.set(id, art);
        if (!gone) look((n) => n + 1);
      },
      // Cody can't be reached. The scene is whole without it, and the next visit asks again.
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [id]);
  return (id && here.get(id)) || null;
}
