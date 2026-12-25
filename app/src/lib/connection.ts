// Tracks whether Cody is reachable, so the app can say so instead of failing
// quietly. Any failed request marks it offline. A health poll brings it back.

import { useSyncExternalStore } from "react";

let online = true;
let dev = false;

/** The family's timezone. The last visit's is here until the server says it again. */
const ZONE_KEY = "cody.zone";
let zone: string | undefined;
try {
  zone = localStorage.getItem(ZONE_KEY) ?? undefined;
} catch {
  // Private browsing. The phone's own timezone counts for a moment.
}
/** Undefined until the first health check on a new phone. */
export const familyZone = (): string | undefined => zone;
function keepZone(name: string | undefined) {
  if (!name || name === zone) return;
  zone = name;
  try {
    localStorage.setItem(ZONE_KEY, name);
  } catch {}
}
const listeners = new Set<() => void>();

function set(value: boolean) {
  if (value === online) return;
  online = value;
  for (const listener of listeners) listener();
}

export const connection = {
  markOnline: () => set(true),
  markOffline: () => set(false),
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => online);
}

/** True when the server runs in development mode. Learned from the health check. */
export function useDevMode(): boolean {
  return useSyncExternalStore(subscribe, () => dev);
}

export async function checkHealth(): Promise<void> {
  try {
    const res = await fetch("/api/health", { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const body = (await res.json()) as { ok: boolean; dev?: boolean; timezone?: string };
    keepZone(body.timezone);
    if (body.dev !== undefined && body.dev !== dev) {
      dev = body.dev;
      for (const listener of listeners) listener();
    }
    set(true);
  } catch {
    set(false);
  }
}

export function startHealthPoll(intervalMs = 20_000): () => void {
  void checkHealth();
  const timer = setInterval(checkHealth, intervalMs);
  const onFocus = () => void checkHealth();
  window.addEventListener("focus", onFocus);
  window.addEventListener("online", onFocus);
  return () => {
    clearInterval(timer);
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("online", onFocus);
  };
}
