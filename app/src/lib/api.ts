import { UNDO_HEADER } from "../../shared/types.ts";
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

/** One request, with the history line that undoes what it changed. */
async function request<T>(
  path: string,
  init: RequestInit,
): Promise<{ body: T; undoId: number | null }> {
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

  const undoId = Number(res.headers.get(UNDO_HEADER)) || null;
  if (res.status === 204) return { body: undefined as T, undoId };
  const body = (await res.json()) as { error?: string };
  if (!res.ok) throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status);
  return { body: body as T, undoId };
}

export const api = async <T>(path: string, init: RequestInit = {}): Promise<T> =>
  (await request<T>(path, init)).body;

const writing = (method: string, body: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export const send = <T>(method: string, path: string, body?: unknown) =>
  api<T>(path, writing(method, body));

/** Like `send`, for a change the page offers to undo. `undoId` is null when it can't be. */
export const sendUndoable = <T>(method: string, path: string, body?: unknown) =>
  request<T>(path, writing(method, body));

// Mutations announce themselves so every loaded view refreshes, not only the
// one that made the change.
const CHANGED = "cody:changed";
let changes = 0;
/** How often something has changed since the page opened. An answer from before is old. */
export const changeCount = (): number => changes;
export const notifyChanged = () => {
  changes++;
  window.dispatchEvent(new Event(CHANGED));
};
export const onChanged = (fn: () => void) => {
  window.addEventListener(CHANGED, fn);
  return () => window.removeEventListener(CHANGED, fn);
};
