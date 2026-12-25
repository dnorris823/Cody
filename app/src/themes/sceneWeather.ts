import { useSyncExternalStore } from "react";
import { isPictureWeather, OUTSIDE, PICTURE_WEATHER, type SkyNow } from "../../shared/weather.ts";
import { useWeather } from "../lib/weather.ts";
import { picked } from "./picked.ts";

// The weather the pictures show. It is the weather outside, unless the person picks another
// on the Themes page. Only a picture asks this file. Words about the weather ask
// lib/weather.ts, so they are true whatever the picture shows.

export const pickedWeather = picked("cody.sky", isPictureWeather, OUTSIDE);

/** The weather the weather page shows. It counts for more than what anybody picked. */
let forecast: SkyNow | null = null;
const listeners = new Set<() => void>();
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
};
const getForecast = () => forecast;
/** Shows the forecast for a moment, while the weather page is open. Null to stop. */
export function showForecast(sky: SkyNow | null): void {
  if (sky === forecast) return;
  forecast = sky;
  for (const tell of listeners) tell();
}

/** What the picture shows, or null for the picture without weather. */
export function useSceneWeather(): SkyNow | null {
  const outside = useWeather();
  const own = pickedWeather.use();
  const ahead = useSyncExternalStore(subscribe, getForecast, getForecast);
  if (ahead) return ahead;
  return isPictureWeather(own) ? PICTURE_WEATHER[own].sky : outside;
}
