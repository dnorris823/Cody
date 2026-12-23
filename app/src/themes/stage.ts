import { useEffect, useSyncExternalStore } from "react";

// Which area and chore the page on screen is about, for a theme that shows it.
// The address says so on most pages. "Just one" picks its chore itself, so it
// says so here.

let staged: number | null = null;
let stagedChore: number | null = null;
const listeners = new Set<() => void>();

function set(areaId: number | null, choreId: number | null) {
  if (areaId === staged && choreId === stagedChore) return;
  staged = areaId;
  stagedChore = choreId;
  for (const fn of listeners) fn();
}

/** Say which area, and which chore in it, this page is about. It clears itself when the page goes. */
export function useStage(areaId: number | null, choreId: number | null = null): void {
  useEffect(() => {
    set(areaId, choreId);
    return () => set(null, null);
  }, [areaId, choreId]);
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useStagedArea(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => staged,
    () => null,
  );
}

export function useStagedChore(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => stagedChore,
    () => null,
  );
}
