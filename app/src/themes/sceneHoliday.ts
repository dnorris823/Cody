import { useSyncExternalStore } from "react";
import {
  BY_CALENDAR,
  dayIn,
  type HolidayId,
  holidayOn,
  isHoliday,
  NO_HOLIDAY,
} from "../../shared/holidays.ts";
import { familyZone } from "../lib/connection.ts";
import { picked } from "./picked.ts";

// The holiday the pictures dress up for. It follows the calendar, unless the person picks
// one, or none, on the Themes page.

export const pickedHoliday = picked(
  "cody.holiday",
  (value) => value === NO_HOLIDAY || isHoliday(value),
  BY_CALENDAR,
);

const LOOK_MS = 60_000;
const today = () => dayIn(familyZone());
function subscribe(tell: () => void) {
  const timer = setInterval(tell, LOOK_MS);
  document.addEventListener("visibilitychange", tell);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", tell);
  };
}
/** The family's date, YYYY-MM-DD. It changes at their midnight, wherever the phone is. */
export const useFamilyDay = (): string => useSyncExternalStore(subscribe, today, today);

export function useSceneHoliday(): HolidayId | null {
  const day = useFamilyDay();
  const own = pickedHoliday.use();
  if (own === NO_HOLIDAY) return null;
  return isHoliday(own) ? own : holidayOn(day);
}
