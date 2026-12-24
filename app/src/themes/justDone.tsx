import { useEffect, useState } from "react";
import { useLook } from "./LookProvider.tsx";
import { useReducedMotion } from "./look.ts";

// The moment after a chore is marked done, for a theme's done animation.
// markDone announces it. A chore row asks for it with useJustDone, adds the
// class `just-done`, and mounts the theme's DoneMark.

const CHORE_DONE_EVENT = "cody:chore-done";

/** How long a chore counts as just done. A theme's done animation fits inside it. */
export const JUST_DONE_MS = 1600;

export function announceChoreDone(choreId: number): void {
  window.dispatchEvent(new CustomEvent<number>(CHORE_DONE_EVENT, { detail: choreId }));
}

/** Hear about every chore marked done on this device. Returns the way to stop. */
export function onChoreDone(fn: (choreId: number) => void): () => void {
  const listen = (e: Event) => fn((e as CustomEvent<number>).detail);
  window.addEventListener(CHORE_DONE_EVENT, listen);
  return () => window.removeEventListener(CHORE_DONE_EVENT, listen);
}

/** True for JUST_DONE_MS after this chore is marked done on this device. */
export function useJustDone(choreId: number): boolean {
  const [doneAt, setDoneAt] = useState<number | null>(null);

  useEffect(() => onChoreDone((id) => id === choreId && setDoneAt(Date.now())), [choreId]);

  useEffect(() => {
    if (doneAt === null) return;
    const timer = setTimeout(() => setDoneAt(null), JUST_DONE_MS);
    return () => clearTimeout(timer);
  }, [doneAt]);

  return doneAt !== null;
}

/** The active theme's done mark, or nothing when the theme has none. */
export function DoneMark({ show }: { show: boolean }) {
  const { touches, mode, theme } = useLook();
  const reducedMotion = useReducedMotion();
  const Mark = touches.DoneMark;
  if (!show || !Mark) return null;
  return <Mark theme={theme} mode={mode} reducedMotion={reducedMotion} durationMs={JUST_DONE_MS} />;
}
