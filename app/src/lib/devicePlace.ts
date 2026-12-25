// Where this device is, for its own weather (docs/DECISIONS.md, 2026-12-25). It stays in this
// browser, rounded to about a mile, and each new place replaces the last. A request for the
// weather or an answer in the chat carries it in the body, and the server never writes it down.
//
// The browser asks for permission only after a tap. A web app can't look while it is closed, so
// Cody looks when it opens, when it comes back to the front, and every 15 minutes while it is open.

import { useSyncExternalStore } from "react";
import { DEVICE_GONE_MS, DEVICE_OLD_MS, type DeviceAt, rounded } from "../../shared/weather.ts";
import { send } from "./api.ts";

const KEY = "cody.device-place";
const WAIT_MS = 10_000;
const LOOK_MS = 15 * 60_000;
const BACK_MS = 10 * 60_000;

/** Why the last look found nothing. src/weather/deviceWords.ts says each one. */
export type Trouble = "denied" | "ask" | "slow" | "lost" | "none";
interface Place {
  latitude: number;
  longitude: number;
  /** When the device was there, by its own clock. */
  at: number;
}
export interface Device {
  /** The weather on this device follows it. */
  on: boolean;
  looking: boolean;
  trouble: Trouble | null;
  /** When it was at the place in use. Null without one, and then the family's town counts. */
  at: number | null;
  /** It was there more than an hour ago, so say when. */
  old: boolean;
}

const ageOf = (it: Place) => Math.max(0, Date.now() - it.at);
/** Undefined when this device follows the family's town. Null while it has no place yet. */
let place: Place | null | undefined = read();
let looking: Promise<void> | null = null;
let trouble: Trouble | null = null;
let lookedAt = 0;

function read(): Place | null | undefined {
  try {
    const text = localStorage.getItem(KEY);
    if (text === null) return undefined;
    const { place } = JSON.parse(text) as { place: Place | null };
    return place && Number.isFinite(place.at) && ageOf(place) < DEVICE_GONE_MS ? place : null;
  } catch {
    return undefined;
  }
}

const listeners = new Set<() => void>();
const movers = new Set<() => void>();
function now(): Device {
  return {
    on: place !== undefined,
    looking: looking !== null,
    trouble,
    at: place?.at ?? null,
    old: place ? ageOf(place) >= DEVICE_OLD_MS : false,
  };
}
let shown = now();
function tell() {
  const next = now();
  if (JSON.stringify(next) === JSON.stringify(shown)) return;
  shown = next;
  for (const listener of listeners) listener();
}

function put(next: Place | null | undefined) {
  const before = place;
  place = next;
  try {
    if (next === undefined) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ place: next }));
  } catch {
    // Private browsing. The place counts until this page closes.
  }
  if (before?.latitude !== next?.latitude || before?.longitude !== next?.longitude) {
    if (before) send("POST", "/weather/forget", { device: asked(before) }).catch(() => {});
    for (const mover of movers) mover();
  }
  tell();
}

const asked = ({ latitude, longitude, at }: Place): DeviceAt => ({
  latitude,
  longitude,
  age: Math.max(0, Date.now() - at),
});
/** What a request about the weather carries. Null means the family's town. */
export const deviceAt = (): DeviceAt | null =>
  place && ageOf(place) < DEVICE_GONE_MS ? asked(place) : null;

/** Calls `fn` when the weather here is for another place. */
export function onMoved(fn: () => void): () => void {
  movers.add(fn);
  return () => movers.delete(fn);
}

/** What the browser would do. A browser that won't tell counts as one that asks. */
async function permission(): Promise<PermissionState> {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    return "prompt";
  }
}

function locate(maximumAge: number, patience: number): Promise<Place | Trouble> {
  return new Promise((resolve) => {
    // Some phones never answer at all.
    const timer = setTimeout(() => resolve("slow"), patience);
    const done = (answer: Place | Trouble) => {
      clearTimeout(timer);
      resolve(answer);
    };
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        done({
          latitude: rounded(coords.latitude),
          longitude: rounded(coords.longitude),
          at: Date.now(),
        }),
      ({ code }) => done(code === 1 ? "denied" : code === 3 ? "slow" : "lost"),
      { enableHighAccuracy: false, timeout: WAIT_MS, maximumAge },
    );
  });
}

async function find(tapped: boolean) {
  let answer: Place | Trouble;
  if (!window.isSecureContext || !navigator.geolocation) answer = "none";
  else {
    const state = await permission();
    if (state !== "granted" && !tapped) answer = state === "denied" ? "denied" : "ask";
    // The browser's own clock waits for the answer to its question. Ours is for a silent phone.
    else answer = await locate(tapped ? 0 : 60_000, state === "granted" ? WAIT_MS + 1000 : 60_000);
  }
  // Somebody turned it off meanwhile.
  if (place === undefined) return;
  if (typeof answer !== "string") {
    trouble = null;
    put(answer);
    return;
  }
  trouble = answer;
  // Without permission Cody may not know the last place either.
  if (answer !== "denied" && answer !== "none") return;
  // A first tap that can't work leaves it off. Somebody who had it on keeps it on.
  put(tapped && place === null ? undefined : null);
}

/** Looks where the device is. Only a tap may make the browser ask for permission. */
export function look(tapped = false): Promise<void> {
  if (looking) return looking;
  lookedAt = Date.now();
  looking = find(tapped).finally(() => {
    looking = null;
    tell();
  });
  tell();
  return looking;
}

export function turnOn() {
  if (place === undefined) put(null);
  void look(true);
}
/** Forgets the place, here and on the server. */
export function turnOff() {
  trouble = null;
  put(undefined);
}

/** Before a question about the weather: a place from hours ago waits for the look at a new one. */
export async function settled(): Promise<void> {
  if (!place || ageOf(place) < DEVICE_OLD_MS) return;
  if (lookedAt === 0) void look();
  await looking;
}

/** Keeps the place new while Cody is open. App.tsx starts it. */
export function startDevicePlace(): () => void {
  const lookAfter = (ms: number) => {
    if (document.visibilityState !== "visible" || place === undefined) return;
    if (place && ageOf(place) >= DEVICE_GONE_MS) put(null);
    if (Date.now() - lookedAt >= ms) void look();
    tell();
  };
  const back = () => lookAfter(BACK_MS);
  back();
  const timer = setInterval(() => lookAfter(LOOK_MS), 60_000);
  document.addEventListener("visibilitychange", back);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", back);
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const snapshot = () => shown;
export const useDevice = (): Device => useSyncExternalStore(subscribe, snapshot, snapshot);
