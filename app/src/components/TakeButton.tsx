// Taking a task nobody owns (issue 198).

import { useState } from "react";
import type { Chore } from "../../shared/types.ts";
import { ApiError, notifyChanged, send } from "../lib/api.ts";

/**
 * "I'll take it" for one task. If someone else got there first, the button
 * gives way to who has it. The list stays as it is until the next load, so
 * there is time to read that.
 */
export function TakeButton({ task }: { task: Pick<Chore, "id" | "title"> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; gone: boolean } | null>(null);

  async function take() {
    setBusy(true);
    setError(null);
    try {
      await send("POST", `/chores/${task.id}/take`);
      notifyChanged();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      setError({
        text: status === 404 ? "Someone removed this." : e instanceof Error ? e.message : String(e),
        // 409: someone has it, or did it.
        gone: status === 409 || status === 404,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!error?.gone && (
        <button
          type="button"
          className="pill on"
          onClick={take}
          disabled={busy}
          aria-label={`I'll take it: "${task.title}"`}
        >
          I'll take it
        </button>
      )}
      {error && (
        <span className={error.gone ? "take-note" : "take-note error"} role="alert">
          {error.text}
        </span>
      )}
    </>
  );
}
