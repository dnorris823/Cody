import type { BestTime, ChoreSession } from "../../shared/types.ts";
import { api } from "./api.ts";
import { sharing } from "./sharing.ts";
import { type Loaded, useLoad } from "./useLoad.ts";

// Every chore row asks for the open sessions.
const loadOpenSessions = sharing(() => api<ChoreSession[]>("/sessions"));

/** Everyone's open chore sessions. Refreshes every 30 seconds to catch other people's. */
export function useOpenSessions(): Loaded<ChoreSession[]> {
  return useLoad(loadOpenSessions, { refreshMs: 30_000 });
}

const loadBests = sharing(() => api<BestTime[]>("/sessions/bests"));

/** My best time on each chore I have timed. Nobody else's. */
export function useMyBests(): Loaded<BestTime[]> {
  return useLoad(loadBests);
}
