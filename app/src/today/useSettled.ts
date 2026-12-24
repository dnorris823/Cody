import { useEffect, useRef, useState } from "react";

/** Saves once nobody has tapped for this long. */
const SETTLE_MS = 700;

/**
 * A number someone is still tapping. It shows at once and saves when they stop, or when
 * the sheet closes.
 */
export function useSettled<T>(
  saved: T,
  save: (value: T) => Promise<unknown>,
): [T, (value: T) => void] {
  const [typed, setTyped] = useState<{ value: T } | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;
  const waiting = useRef<{ value: T; timer: ReturnType<typeof setTimeout> } | null>(null);
  const flush = useRef(() => {
    if (!waiting.current) return;
    clearTimeout(waiting.current.timer);
    const { value } = waiting.current;
    waiting.current = null;
    // A tap during the save starts a new wait, and that one keeps its number on screen.
    void saveRef.current(value).then(() => waiting.current === null && setTyped(null));
  });
  useEffect(() => {
    const { current: go } = flush;
    return () => go();
  }, []);
  return [
    typed ? typed.value : saved,
    (value) => {
      if (waiting.current) clearTimeout(waiting.current.timer);
      waiting.current = { value, timer: setTimeout(flush.current, SETTLE_MS) };
      setTyped({ value });
    },
  ];
}
