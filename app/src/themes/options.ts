import { useSyncExternalStore } from "react";
import type { ThemeId } from "../../shared/themes.ts";

// Switches that belong to one theme, such as its sounds. Each is a choice for
// one device, not family data, so it lives in localStorage. The Theme card in
// The Themes page shows the ones the active theme lists in its registry entry.

export interface ThemeOption {
  key: string;
  label: string;
  help: string;
}

const CHANGED = "cody:theme-option";

export const optionKey = (theme: ThemeId, key: string) => `cody.theme.${theme}.${key}`;

/** Off until someone turns it on. Off if storage is blocked. */
export function readThemeOption(theme: ThemeId, key: string): boolean {
  try {
    return localStorage.getItem(optionKey(theme, key)) === "on";
  } catch {
    return false;
  }
}

export function writeThemeOption(theme: ThemeId, key: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(optionKey(theme, key), "on");
    else localStorage.removeItem(optionKey(theme, key));
  } catch {
    // Private browsing. The switch stays off.
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

export function useThemeOption(theme: ThemeId, key: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => readThemeOption(theme, key),
    () => false,
  );
}
