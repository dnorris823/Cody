// What the window, the pages and Cody's teleprinter tell each other. The window
// stays up while pages come and go, so what a page points at lives here.

import { useSyncExternalStore } from "react";

export interface Desk {
  /** Where Cody's machine starts, in px from the top. Null while it is put away. */
  sill: number | null;
  /** A row someone opened on the board. The globe turns to it. */
  open: number | null;
  /** One person's routes, on the Family page. */
  who: number | null;
  /** The latest thing Cody said, so the globe can turn to the chore it names. */
  said: string | null;
}

let desk: Desk = { sill: null, open: null, who: null, said: null };
const listeners = new Set<() => void>();

export function setDesk(change: Partial<Desk>): void {
  const next = { ...desk, ...change };
  if ((Object.keys(next) as (keyof Desk)[]).every((k) => next[k] === desk[k])) return;
  desk = next;
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export const useDesk = (): Desk =>
  useSyncExternalStore(
    subscribe,
    () => desk,
    () => desk,
  );
