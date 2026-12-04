import { connection } from "./connection.ts";

const DEV_USER_KEY = "cody-dev-user";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** In development, the person this browser acts as. The server ignores it otherwise. */
export function getDevUser(): string | null {
  try {
    return localStorage.getItem(DEV_USER_KEY);
  } catch {
    return null;
  }
}

export function setDevUser(id: number): void {
  try {
    localStorage.setItem(DEV_USER_KEY, String(id));
  } catch {
    // Private browsing. The server falls back to the first user.
  }
}

// Gateways answer with these when the Cody server itself is down.
const UNREACHABLE = new Set([502, 503, 504]);

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  const devUser = getDevUser();
  if (devUser) headers["x-cody-dev-user"] = devUser;

  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers });
  } catch {
    connection.markOffline();
    throw new ApiError("Cody isn't reachable right now.", 0);
  }
  // Cody's server always answers in JSON. Anything else came from something in
  // between, such as the dev proxy or a gateway, while Cody itself was down.
  const isJson = res.headers.get("content-type")?.includes("application/json") ?? false;
  if (UNREACHABLE.has(res.status) || (res.status !== 204 && !isJson)) {
    connection.markOffline();
    throw new ApiError("Cody isn't reachable right now.", res.status);
  }
  connection.markOnline();

  if (res.status === 204) return undefined as T;
  const body = (await res.json()) as { error?: string };
  if (!res.ok) throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status);
  return body as T;
}

export const send = <T>(method: string, path: string, body?: unknown) =>
  api<T>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

// Mutations announce themselves so every loaded view refreshes, not only the
// one that made the change.
const CHANGED = "cody:changed";
export const notifyChanged = () => window.dispatchEvent(new Event(CHANGED));
export const onChanged = (fn: () => void) => {
  window.addEventListener(CHANGED, fn);
  return () => window.removeEventListener(CHANGED, fn);
};
