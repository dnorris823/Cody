import type { ChoreSession } from "../../shared/types.ts";
import { api } from "./api.ts";
import { type Loaded, useLoad } from "./useLoad.ts";

// Every chore row asks for the open sessions. Rows that ask within a second
// of each other share one request, so a long list makes one call, not fifty.
let shared: { at: number; request: Promise<ChoreSession[]> } | null = null;

function loadOpenSessions(): Promise<ChoreSession[]> {
  const now = Date.now();
  if (shared && now - shared.at < 1000) return shared.request;
  shared = { at: now, request: api<ChoreSession[]>("/sessions") };
  return shared.request;
}

/** Everyone's open chore sessions. Refreshes every 30 seconds to catch other people's. */
export function useOpenSessions(): Loaded<ChoreSession[]> {
  return useLoad(loadOpenSessions, { refreshMs: 30_000 });
}
