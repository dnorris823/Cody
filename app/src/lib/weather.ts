import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  type DayAhead,
  dayOf,
  FORECAST_GONE_MS,
  FORECAST_OLD_MS,
  HOUR_MS,
  inTime,
  type PlaceFound,
  type PlaceKind,
  type WeatherPage,
} from "../../shared/forecast.ts";
import type { Radar } from "../../shared/radar.ts";
import type { RainSoFar } from "../../shared/rainSoFar.ts";
import { todayWords } from "../../shared/skyWords.ts";
import {
  type DaysAhead,
  DEVICE_OLD_MS,
  isFresh,
  type Town,
  type WeatherAnswer,
  type WeatherNow,
} from "../../shared/weather.ts";
import { api, send } from "./api.ts";
import { familyZone } from "./connection.ts";
import { deviceAt, onMoved, settled, useDevice } from "./devicePlace.ts";
import { useLoad } from "./useLoad.ts";

// The weather for whoever draws or says it. One request for the whole page, again every
// quarter of an hour while somebody looks. Weather that is too old is gone, not shown.

const ASK_MS = 15 * 60_000;
/** The last answer, so the picture opens in the right weather. It holds no place. */
const KEY = "cody.weather";

/** Where the weather would be for now: this device, or the family's town. */
function hereKey(): string {
  const device = deviceAt();
  return device ? `${device.latitude},${device.longitude}` : "town";
}
/** The weather for this device when it has its own place, and for the family's town if not. */
function askHere<T>(path: string): Promise<T> {
  const device = deviceAt();
  return device ? send<T>("POST", path, { device }) : api<T>(path);
}

function kept(): WeatherNow | null {
  try {
    const age = deviceAt()?.age ?? 0;
    if (age >= DEVICE_OLD_MS) return null;
    const now = JSON.parse(localStorage.getItem(KEY) ?? "null") as WeatherNow | null;
    return now && isFresh(now) ? now : null;
  } catch {
    return null;
  }
}

let now: WeatherNow | null = kept();
/** The seven days. They come with the first answer, a moment after the page. */
let ahead: DaysAhead | null = null;
/** The same days in the family's town, for the chores. */
let home: DaysAhead | null = null;
/** What the weather here is for. Null until the first answer. */
let where: WeatherPlace | null = null;
let asked = 0;
/** Where `now` and `ahead` are for, and which question is the latest. */
let shownFor = hereKey();
let question = 0;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
const tell = () => {
  for (const listener of listeners) listener();
};

export type WeatherPlace = Pick<WeatherAnswer, "town" | "device">;
const stillAhead = (it: DaysAhead | null | undefined) =>
  it && Date.now() - Date.parse(it.at) < FORECAST_GONE_MS ? it : null;
function take(answer: WeatherAnswer) {
  now = answer.now && isFresh(answer.now) ? answer.now : null;
  ahead = stillAhead(answer.ahead);
  home = answer.device ? stillAhead(answer.home) : ahead;
  where = { town: answer.town, device: answer.device };
  keep();
}
/** What is here, without what is too old by now. */
function stale() {
  if (now && !isFresh(now)) now = null;
  ahead = stillAhead(ahead);
  home = stillAhead(home);
  keep();
}
function keep() {
  try {
    if (now) localStorage.setItem(KEY, JSON.stringify(now));
    else localStorage.removeItem(KEY);
  } catch {
    // Private browsing. The weather comes a moment after the picture.
  }
  tell();
}

async function ask() {
  asked = Date.now();
  const mine = ++question;
  await settled();
  const here = hereKey();
  const answer = await askHere<WeatherAnswer>("/weather").catch(() => null);
  if (mine !== question) return;
  if (answer) {
    shownFor = here;
    take(answer);
    return;
  }
  // Cody can't be reached. What is here counts until it is too old, but only for its own place.
  if (here !== shownFor) [now, ahead] = [null, null];
  stale();
}
onMoved(() => {
  try {
    localStorage.removeItem(KEY);
  } catch {}
  if (listeners.size) void ask();
  else asked = 0;
});
const look = () => {
  if (document.visibilityState !== "visible") return;
  if (Date.now() - asked >= ASK_MS) void ask();
  else if ((now && !isFresh(now)) || (ahead && !stillAhead(ahead))) stale();
  // An hour may be over, and then the line under the date says something else.
  else if (ahead) tell();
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
 * The weather in the family's town, or where this device is when somebody turned that on. Null
 * when Cody has no place or no answer. It is always the real one. A picture asks useSceneWeather, because a person can pick its weather.
 */
export const useWeather = (): WeatherNow | null =>
  useSyncExternalStore(subscribe, snapshot, snapshot);

/**
 * What the rest of today brings, for the line under the date: "Until 6 PM, 0.4 in more". Null
 * when there is nothing to know. The line has no room to say how old a forecast is, so it says
 * nothing sooner than the page does.
 */
function readToday(): string | null {
  if (!ahead?.hours || Date.now() - Date.parse(ahead.at) >= FORECAST_OLD_MS) return null;
  const left = ahead.hours.filter((h) => Date.parse(h.at) + HOUR_MS > Date.now());
  return todayWords(now, left, where?.device?.zone ?? familyZone());
}
export const useTodayWords = (): string | null =>
  useSyncExternalStore(subscribe, readToday, readToday);

const readWhere = () => where;
/** What the weather here is for: the family's town, and this device's place when it has one. */
export const useWeatherPlace = (): WeatherPlace | null =>
  useSyncExternalStore(subscribe, readWhere, readWhere);

const NO_DAYS: ReadonlyMap<string, DayAhead> = new Map();
const readAhead = () => ahead;
const readHome = () => home;
/** The weather on each of the seven days, by date. Empty when nobody knows it. */
export const useDaysWeather = () => useDays(readAhead);
/** The same in the family's town, wherever this device is. The chores are there. */
export const useHomeWeather = () => useDays(readHome);
function useDays(read: () => DaysAhead | null): ReadonlyMap<string, DayAhead> {
  const it = useSyncExternalStore(subscribe, read, read);
  return useMemo(() => {
    if (!it) return NO_DAYS;
    const today = dayOf(Date.now(), familyZone());
    return new Map(it.days.filter((d) => d.date >= today).map((d) => [d.date, d]));
  }, [it]);
}

export const findTowns = (text: string) => send<Town[]>("POST", "/weather/towns", { text });
/** Sets the family's town, or takes it away with null. */
export async function saveTown(town: Town | null): Promise<string | null> {
  const answer = await send<WeatherAnswer>("PUT", "/weather/town", town);
  if (deviceAt()) void ask();
  else {
    asked = Date.now();
    question++;
    shownFor = "town";
    take(answer);
  }
  return answer.town;
}

// ---------------------------------------------------------------- the weather page

/** A warning can come at any minute. The server asks each service only when it is time. */
const PAGE_MS = 4 * 60_000;
const TICK_MS = 30_000;

/** Everything on the weather page. What gets too old while the page is open goes away. */
export function useWeatherPage() {
  const {
    data: answer,
    error,
    reload,
  } = useLoad(
    async () => {
      await settled();
      const here = hereKey();
      return { here, page: await askHere<WeatherPage>("/weather/page") };
    },
    { refreshMs: PAGE_MS },
  );
  useEffect(() => onMoved(reload), [reload]);
  useDevice();
  // The old place stays up while the new one is on its way, but not when Cody can't get it.
  const data = answer && (answer.here === hereKey() || !error) ? answer.page : undefined;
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
  const zone = data?.device?.zone ?? familyZone();
  // The answer can be newer than the last tick.
  const page = useMemo(
    () => data && inTime(data, Math.max(when, Date.now()), zone),
    [data, when, zone],
  );
  return { page, error, reload, zone };
}

/** How much rain fell. Nothing asks until somebody opens it. */
export const askRain = () => askHere<{ rain: RainSoFar | null }>("/weather/rain");
/** The radar's times and map. The pictures come one by one, from Cody's own address. */
export const askRadar = () => askHere<Radar>("/weather/radar");
export const radarUrl = (id: string) => `/api/weather/radar/${id}`;

export const findPlaces = (kind: PlaceKind, text: string) =>
  send<PlaceFound[]>("POST", "/weather/places/find", { kind, text });
export const addPlace = (place: PlaceFound) => send<WeatherPage>("POST", "/weather/places", place);
export const removePlace = (id: number) => send<WeatherPage>("DELETE", `/weather/places/${id}`);
