import { useSyncExternalStore } from "react";
import { isFresh, type Town, type WeatherAnswer, type WeatherNow } from "../../shared/weather.ts";
import { api, send } from "./api.ts";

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
/** Development only: weather that isn't there, to look at its picture. */
let pretend: WeatherNow | null = null;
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
const snapshot = () => pretend ?? now;

/** The weather in the family's town, or null when Cody has no town or no answer. */
export const useWeather = (): WeatherNow | null =>
  useSyncExternalStore(subscribe, snapshot, snapshot);

export function pretendWeather(weather: WeatherNow | null): void {
  pretend = weather;
  tell();
}

export const findTowns = (text: string) => send<Town[]>("POST", "/weather/towns", { text });
/** Sets the family's town, or takes it away with null. */
export async function saveTown(town: Town | null): Promise<string | null> {
  const answer = await send<WeatherAnswer>("PUT", "/weather/town", town);
  asked = Date.now();
  take(answer.now);
  return answer.town;
}
