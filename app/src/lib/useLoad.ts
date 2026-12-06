import { useCallback, useEffect, useRef, useState } from "react";
import { onChanged } from "./api.ts";

export interface Loaded<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

export interface LoadOptions {
  /**
   * For data that changes outside Cody, such as Google Calendar. Load again
   * this often while the page is visible, and as soon as it becomes visible.
   */
  refreshMs?: number;
}

/** Load data for a view, and load it again whenever anything changes. */
export function useLoad<T>(load: () => Promise<T>, options: LoadOptions = {}): Loaded<T> {
  const { refreshMs } = options;
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loadRef = useRef(load);
  loadRef.current = load;

  const reload = useCallback(() => {
    setLoading(true);
    loadRef
      .current()
      .then((value) => {
        setData(value);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
    return onChanged(reload);
  }, [reload]);

  useEffect(() => {
    if (!refreshMs) return;
    // A phone suspends a hidden page, so skip hidden ticks and catch up on return.
    const refresh = () => {
      if (document.visibilityState === "visible") reload();
    };
    const timer = setInterval(refresh, refreshMs);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refreshMs, reload]);

  return { data, error, loading, reload };
}
