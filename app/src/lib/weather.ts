import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  inTime,
  type PlaceFound,
  type PlaceKind,
  type WeatherPage,
} from "../../shared/forecast.ts";
import { isFresh, type Town, type WeatherAnswer, type WeatherNow } from "../../shared/weather.ts";
import { api, send } from "./api.ts";
import { familyZone } from "./connection.ts";
import { useLoad } from "./useLoad.ts";

// The weather for whoever draws or says it. One request for the whole page, again every
// quarter of an hour while somebody looks. Weather that is too old is gone, not shown.

const ASK_MS = 15 * 60_000;
/** The last answer, so the picture opens in the right weather. It holds no place. */
const KEY = "cody.weather";

function kept(): WeatherNow | null {
  try {
    const now = JSON.parse(localStorage.getItem(KEY) ?? "null") as WeatherNow | null;
    return now && isFresh(now) ? now : null;
  } catch {
    return null;
  }
}

let now: WeatherNow | null = kept();
let asked = 0;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
const tell = () => {
  for (const listener of listeners) listener();
};

function take(answer: WeatherNow | null) {
  now = answer && isFresh(answer) ? answer : null;
  try {
    if (now) localStorage.setItem(KEY, JSON.stringify(now));
    else localStorage.removeItem(KEY);
  } catch {
    // Private browsing. The weather comes a moment after the picture.
  }
  tell();
}

function ask() {
  asked = Date.now();
  api<WeatherAnswer>("/weather").then(
    (answer) => take(answer.now),
    // Cody can't be reached. What is here counts until it is too old.
    () => take(now),
  );
}
const look = () => {
  if (document.visibilityState !== "visible") return;
  if (Date.now() - asked >= ASK_MS) ask();
  else if (now && !isFresh(now)) take(null);
};

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    timer = setInterval(look, 60_000);
    document.addEventListener("visibilitychange", look);
    look();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", look);
  };
}
const snapshot = () => now;

/**
 * The weather in the family's town, or null when Cody has no town or no answer. It is always
 * the real one. A picture asks useSceneWeather, because a person can pick its weather.
 */
export const useWeather = (): WeatherNow | null =>
  useSyncExternalStore(subscribe, snapshot, snapshot);

export const findTowns = (text: string) => send<Town[]>("POST", "/weather/towns", { text });
/** Sets the family's town, or takes it away with null. */
export async function saveTown(town: Town | null): Promise<string | null> {
  const answer = await send<WeatherAnswer>("PUT", "/weather/town", town);
  asked = Date.now();
  take(answer.now);
  return answer.town;
}

// ---------------------------------------------------------------- the weather page

/** A warning can come at any minute. The server asks each service only when it is time. */
const PAGE_MS = 4 * 60_000;
const TICK_MS = 30_000;

/** Everything on the weather page. What gets too old while the page is open goes away. */
export function useWeatherPage() {
  const { data, error, reload } = useLoad(() => api<WeatherPage>("/weather/page"), {
    refreshMs: PAGE_MS,
  });
  const [when, setWhen] = useState(Date.now);
  useEffect(() => {
    const tick = () => setWhen(Date.now());
    const timer = setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const zone = familyZone();
  // The answer can be newer than the last tick.
  const page = useMemo(
    () => data && inTime(data, Math.max(when, Date.now()), zone),
    [data, when, zone],
  );
  return { page, error, reload, zone };
}

export const findPlaces = (kind: PlaceKind, text: string) =>
  send<PlaceFound[]>("POST", "/weather/places/find", { kind, text });
export const addPlace = (place: PlaceFound) => send<WeatherPage>("POST", "/weather/places", place);
export const removePlace = (id: number) => send<WeatherPage>("DELETE", `/weather/places/${id}`);
