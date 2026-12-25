import { isPictureWeather, OUTSIDE, PICTURE_WEATHER, type SkyNow } from "../../shared/weather.ts";
import { useWeather } from "../lib/weather.ts";
import { picked } from "./picked.ts";

// The weather the pictures show. It is the weather outside, unless the person picks another
// on the Themes page. Only a picture asks this file. Words about the weather ask
// lib/weather.ts, so they are true whatever the picture shows.

export const pickedWeather = picked("cody.sky", isPictureWeather, OUTSIDE);

/** What the picture shows, or null for the picture without weather. */
export function useSceneWeather(): SkyNow | null {
  const outside = useWeather();
  const own = pickedWeather.use();
  return isPictureWeather(own) ? PICTURE_WEATHER[own].sky : outside;
}
