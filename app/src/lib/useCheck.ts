import { useState } from "react";
import type { CheckItem, ToCheck } from "../../shared/made.ts";
import type { Area } from "../../shared/types.ts";
import { api, notifyChanged, send } from "./api.ts";
import { nameSaved } from "./naming.ts";
import { useLoad } from "./useLoad.ts";

/** What someone just did on the list, and the history line that undoes it. */
export interface CheckDone {
  text: string;
  undoId: number | null;
}

/**
 * Everything Cody made that nobody has checked, and what a person can do with it.
 * Nothing waits for a last button: each tap is saved, so it is easy to stop halfway.
 */
export function useCheck() {
  const { data, error: loadError } = useLoad(async () => {
    const [list, areas] = await Promise.all([api<ToCheck>("/check"), api<Area[]>("/areas")]);
    return { list, areas };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<CheckDone | null>(null);

  async function run(text: string, save: () => Promise<{ undoId: number | null } | null>) {
    setBusy(true);
    setError(null);
    try {
      if (!(await nameSaved())) return false;
      const done = await save();
      setLast({ text, undoId: done?.undoId ?? null });
      notifyChanged();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    list: data?.list,
    areas: data?.areas ?? [],
    error: error ?? loadError,
    busy,
    last,
    keep: (items: CheckItem[], text: string) =>
      run(text, () => send("POST", "/check/keep", { items })),
    remove: ({ kind, id }: CheckItem, text: string) =>
      run(text, () => send("POST", "/check/remove", { kind, id })),
    /** An edit is a check too. The server marks it with the change. */
    edit: (path: string, body: unknown, text: string) =>
      run(text, async () => {
        await send("PATCH", path, body);
        return null;
      }),
    undo: async () => {
      if (last?.undoId == null) return;
      await run("Undone.", async () => {
        await send("POST", `/history/${last.undoId}/undo`);
        return null;
      });
    },
  };
}
