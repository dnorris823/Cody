// The "Low battery" toggle on the Chores page (issue 94).
//
// The toggle is a convenience for one evening, not family data, so it lives
// in localStorage on this device. The saved value is the day it was turned
// on. On any other day it reads as off, so it resets overnight by itself.

import { useState } from "react";
import type { Chore } from "../../shared/types.ts";
import { localToday } from "../components/calendar/labels.ts";

export const LOW_BATTERY_KEY = "cody-low-battery";

/** True when the toggle was turned on today on this device. False if storage is blocked. */
export function readLowBattery(today: string): boolean {
  try {
    return localStorage.getItem(LOW_BATTERY_KEY) === today;
  } catch {
    return false;
  }
}

export function writeLowBattery(on: boolean, today: string): void {
  try {
    if (on) localStorage.setItem(LOW_BATTERY_KEY, today);
    else localStorage.removeItem(LOW_BATTERY_KEY);
  } catch {
    // Private browsing. The toggle lasts until the page reloads.
  }
}

/** With the toggle on, only low-energy chores show. */
export function lowBatteryChores(chores: Chore[], on: boolean): Chore[] {
  return on ? chores.filter((c) => c.energy === "low") : chores;
}

/**
 * The toggle for this device. It remembers which day it was turned on, so a
 * page left open past midnight shows it off on the next render.
 */
export function useLowBattery(): { on: boolean; toggle: () => void } {
  const [onDate, setOnDate] = useState<string | null>(() => {
    const today = localToday();
    return readLowBattery(today) ? today : null;
  });
  const today = localToday();
  const on = onDate === today;

  function toggle() {
    writeLowBattery(!on, today);
    setOnDate(on ? null : today);
  }

  return { on, toggle };
}
