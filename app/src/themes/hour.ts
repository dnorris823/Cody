import { useSyncExternalStore } from "react";

// The time of day the pictures show. It is the real time, unless the person holds it at an
// hour on the Themes page. Only the light asks this file. A clock face or a greeting asks the clock.

/** The setting's value when the light follows the clock. Anything else is an hour, "15:40". */
export const CLOCK = "clock";

export interface SceneTime {
  /** The moment, for a picture that works out where the sun is. */
  at: Date;
  /** Minutes since midnight on the clock, for a picture that only needs the hour. */
  minutes: number;
}

/**
 * A held hour is on the first day of spring, when day and night are as long as each other.
 * Somebody who picks a sunset in December then still has that sunset in June. It is Seattle's
 * midnight, so a phone on a trip keeps the same sunset too.
 */
const HELD_DAY = Date.parse("2027-03-21T00:00:00-07:00");
export const heldAt = (minutes: number): SceneTime => ({
  at: new Date(HELD_DAY + minutes * 60_000),
  minutes,
});
function clock(): SceneTime {
  const at = new Date();
  return { at, minutes: at.getHours() * 60 + at.getMinutes() };
}

/** The light changes slowly. At dusk the sun moves about one degree in this time. */
const TICK_MS = 5 * 60_000;
/** The last visit's choice, so the first picture has the right light before the settings load. */
const KEY = "cody.hour";

/** "15:40" as minutes since midnight. Null for the clock, or for anything else. */
export function minutesOf(value: unknown): number | null {
  const at = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value));
  return at ? Number(at[1]) * 60 + Number(at[2]) : null;
}
export const hourValue = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

function cached(): number | null {
  try {
    return minutesOf(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

/** What the person saved, and where their thumb is on the slider now. */
let held = cached();
let trying: number | null = null;
/** The moment the weather page shows. It counts for more than what anybody picked. */
let moment: SceneTime | null = null;
let now: SceneTime | null = null;

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

/** The time the picture shows: the held hour, or the real time. */
export function sceneTime(): SceneTime {
  if (moment) return moment;
  const minutes = trying ?? held;
  return minutes === null ? clock() : heldAt(minutes);
}

function update() {
  const next = sceneTime();
  if (next.at.getTime() === now?.at.getTime()) return;
  now = next;
  for (const tell of listeners) tell();
}
const onVisible = () => document.visibilityState === "visible" && update();

function subscribe(tell: () => void) {
  if (listeners.size === 0) {
    timer = setInterval(update, TICK_MS);
    document.addEventListener("visibilitychange", onVisible);
  }
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
    if (listeners.size) return;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
function snapshot(): SceneTime {
  // Nobody listened for a while, so what is here may be old. It stays the same for a minute,
  // because React asks twice and wants one answer.
  if (!now || (listeners.size === 0 && isOld(now))) now = sceneTime();
  return now;
}
function isOld(time: SceneTime): boolean {
  const next = sceneTime();
  return next.minutes !== time.minutes || next.at.getTime() - time.at.getTime() > 60_000;
}

/** The time the picture shows. New every five minutes, and after a nap. */
export const useSceneTime = (): SceneTime => useSyncExternalStore(subscribe, snapshot, snapshot);

/** Takes the setting: an hour like "15:40", or the clock. */
export function holdHour(value: unknown): void {
  const next = minutesOf(value);
  try {
    if (next === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, hourValue(next));
  } catch {
    // Private browsing. The light may jump once when the page opens.
  }
  held = next;
  // A thumb that has moved on since the save keeps its place.
  if (trying === held) trying = null;
  update();
}

/** Shows an hour before it is saved, while somebody moves the slider. Null to stop. */
export function tryHour(minutes: number | null): void {
  trying = minutes;
  update();
}

/** Shows a real moment, such as Saturday at three, while the weather page is open. Null to stop. */
export function showMoment(at: Date | null, minutes = 0): void {
  moment = at && { at, minutes };
  update();
}
