import { useCallback, useEffect, useMemo, useState } from "react";
import { clearNotice } from "../components/WelcomeBack.tsx";
import { notifyChanged, send, sendUndoable } from "../lib/api.ts";
import { onChoreDone } from "../themes/justDone.tsx";

/** What the page just did, in a line at the bottom, and the history line that undoes it. */
export interface Said {
  text: string;
  undoId: number | null;
  /** It didn't work, and `text` says why. */
  failed?: true;
}

export interface Change {
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  body?: unknown;
  /** What to say once it is saved. A change that shows for itself says nothing. */
  text?: string;
}

const SHOW_MS = 8000;

/**
 * Runs the page's changes one at a time. Each says what it did and offers to undo it, and
 * says so when it didn't work.
 */
export function useDo() {
  const [said, setSaid] = useState<Said | null>(null);
  const [busy, setBusy] = useState(false);

  // The notice for a finished chore shows in the same place.
  useEffect(() => onChoreDone(() => setSaid(null)), []);
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [said]);

  const say = useCallback((next: Said | null) => {
    if (next) clearNotice();
    setSaid(next);
  }, []);

  /** Runs any save, and says so when it fails. Returns whether it worked. */
  const run = useCallback(
    async (save: () => Promise<Said | null>): Promise<boolean> => {
      setBusy(true);
      try {
        say(await save());
        return true;
      } catch (e) {
        say({ text: e instanceof Error ? e.message : String(e), undoId: null, failed: true });
        return false;
      } finally {
        setBusy(false);
        notifyChanged();
      }
    },
    [say],
  );

  const change = useCallback(
    ({ method, path, body, text }: Change) =>
      run(async () => {
        const { undoId } = await sendUndoable(method, path, body);
        return text === undefined ? null : { text, undoId };
      }),
    [run],
  );

  const undo = useCallback(
    () =>
      run(async () => {
        if (said?.undoId) await send("POST", `/history/${said.undoId}/undo`);
        return null;
      }),
    [run, said],
  );

  /** What a title that somebody changed says, with its undo. */
  const renamed = useCallback(
    (undoId: number | null) => run(async () => ({ text: "Renamed.", undoId })),
    [run],
  );

  return useMemo(
    () => ({ said, busy, run, change, undo, renamed }),
    [said, busy, run, change, undo, renamed],
  );
}
