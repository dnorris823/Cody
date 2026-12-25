import { useSyncExternalStore } from "react";
import { isPictureWeather, OUTSIDE, PICTURE_WEATHER, type SkyNow } from "../../shared/weather.ts";
import { useWeather } from "../lib/weather.ts";

// The weather the pictures show. It is the weather outside, unless the person picks another
// on the Themes page. Only a picture asks this file. Words about the weather ask
// lib/weather.ts, so they are true whatever the picture shows.

/** The last visit's choice, so the first picture is right before the settings load. */
const KEY = "cody.sky";
const known = (value: unknown): string => (isPictureWeather(value) ? value : OUTSIDE);

function cached(): string {
  try {
    return known(localStorage.getItem(KEY));
  } catch {
    return OUTSIDE;
  }
}

/** What the person saved, and what they tapped a moment ago. */
let held = cached();
let trying: string | null = null;

const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const pickedWeather = (): string => trying ?? held;

/** What the person picked: a kind of weather, or "outside". */
export const usePickedWeather = (): string =>
  useSyncExternalStore(subscribe, pickedWeather, pickedWeather);

/** What the picture shows, or null for the picture without weather. */
export const picturedSky = (picked: string, outside: SkyNow | null): SkyNow | null =>
  isPictureWeather(picked) ? PICTURE_WEATHER[picked].sky : outside;

export function useSceneWeather(): SkyNow | null {
  const outside = useWeather();
  return picturedSky(usePickedWeather(), outside);
}

/** Takes the setting. */
export function holdWeather(value: unknown): void {
  held = known(value);
  try {
    if (held === OUTSIDE) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, held);
  } catch {
    // Private browsing. The weather may change once when the page opens.
  }
  // A second tap since the save counts for more.
  if (trying === held) trying = null;
  tell();
}

/** Shows a choice before it is saved. Null to go back to the saved one. */
export function tryWeather(value: string | null): void {
  trying = value;
  tell();
}
