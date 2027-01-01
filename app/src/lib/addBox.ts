import { useSyncExternalStore } from "react";

/** What the Add box starts with. A day's own button sets the day. */
export interface AddPreset {
  dueOn?: string;
  areaId?: number;
  text?: string;
  description?: string;
  /** One of your own notes that this was. It is removed once there is a chore or a task. */
  fromNote?: number;
}

let opened: AddPreset | null = null;
const listeners = new Set<() => void>();
const set = (next: AddPreset | null) => {
  opened = next;
  for (const tell of listeners) tell();
};

/** Opens the one Add box, from any page. */
export const openAdd = (preset: AddPreset = {}): void => set(preset);
export const closeAdd = (): void => set(null);

/** What the Add box was opened with. Null while it is closed. */
export const useAddBox = (): AddPreset | null =>
  useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => opened,
  );
