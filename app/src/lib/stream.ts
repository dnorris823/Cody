// A request whose answer arrives in parts, as server-sent events. The chat and
// the Sunday reset both use it.

import { getDevUser } from "./api.ts";
import { connection } from "./connection.ts";

export interface StreamError {
  type: "error";
  error: string;
}

/**
 * POST to Cody and yield each event as it arrives. A failure comes as an `error`
 * event and never as a throw. Aborting `signal` ends it without one.
 */
export async function* stream<T>(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): AsyncGenerator<T | StreamError> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  const devUser = getDevUser();
  if (devUser) headers["x-cody-dev-user"] = devUser;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
  } catch {
    if (signal?.aborted) return;
    connection.markOffline();
    yield { type: "error", error: "Cody isn't reachable right now." };
    return;
  }
  if (!res.ok || !res.body) {
    const answer = (await res.json().catch(() => ({}))) as { error?: string };
    yield { type: "error", error: answer.error ?? `Request failed (${res.status})` };
    return;
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    let part: ReadableStreamReadResult<string>;
    try {
      part = await reader.read();
    } catch {
      if (!signal?.aborted) {
        yield { type: "error", error: "The connection dropped before Cody finished. Try again." };
      }
      return;
    }
    if (part.done) return;
    buffer += part.value;
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      const data = frame
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (data) yield JSON.parse(data) as T;
    }
  }
}
