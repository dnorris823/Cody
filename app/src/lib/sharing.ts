import { changeCount } from "./api.ts";

/**
 * Lets parts of a page that ask within `ms` of each other share one request, so a long list
 * makes one call, not fifty. A change ends the sharing. Otherwise somebody who taps quickly
 * would get the answer from before the tap.
 */
export function sharing<T>(load: () => Promise<T>, ms = 1000): () => Promise<T> {
  let last: { at: number; change: number; request: Promise<T> } | null = null;
  return () => {
    const at = Date.now();
    const change = changeCount();
    if (last && last.change === change && at - last.at < ms) return last.request;
    last = { at, change, request: load() };
    return last.request;
  };
}
