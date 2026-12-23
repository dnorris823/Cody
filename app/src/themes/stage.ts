import { useEffect, useSyncExternalStore } from "react";

// Which area the page on screen is about, for a theme that shows it. The address
// says so on most pages. "Just one" picks its chore itself, so it says so here.

let staged: number | null = null;
const listeners = new Set<() => void>();

function set(areaId: number | null) {
  if (areaId === staged) return;
  staged = areaId;
  for (const fn of listeners) fn();
}

/** Say which area this page is about. It clears itself when the page goes. */
export function useStage(areaId: number | null): void {
  useEffect(() => {
    set(areaId);
    return () => set(null);
  }, [areaId]);
}

export function useStagedArea(): number | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => staged,
    () => null,
  );
}
