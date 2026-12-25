import { useSyncExternalStore } from "react";

/**
 * A choice about the picture that a person makes on the Themes page. It is in the settings,
 * and a copy is here, so the first picture is right before the settings load.
 */
export interface Picked {
  /** What counts now: a tap that isn't saved yet, or the saved choice. */
  get: () => string;
  use: () => string;
  /** Takes the setting. */
  hold: (value: unknown) => void;
  /**
   * Shows a choice before it is saved. It counts until the save comes back, also after the
   * person has left the page. Null when it couldn't be saved.
   */
  tryOut: (value: string | null) => void;
}

/** `key` is its place in localStorage. An unknown value counts as `fallback`. */
export function picked(key: string, known: (value: unknown) => boolean, fallback: string): Picked {
  const clean = (value: unknown) => (known(value) ? String(value) : fallback);
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  let held = fallback;
  try {
    held = clean(localStorage.getItem(key));
  } catch {
    // Private browsing. The picture may change once when the page opens.
  }
  let trying: string | null = null;
  const get = () => trying ?? held;
  return {
    get,
    use: () => useSyncExternalStore(subscribe, get, get),
    hold: (value) => {
      held = clean(value);
      try {
        if (held === fallback) localStorage.removeItem(key);
        else localStorage.setItem(key, held);
      } catch {}
      // A second tap since the save counts for more.
      if (trying === held) trying = null;
      tell();
    },
    tryOut: (value) => {
      trying = value;
      tell();
    },
  };
}
