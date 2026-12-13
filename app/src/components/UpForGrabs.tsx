// Tasks nobody owns (issue 198). Summary and the Family page list the ones that
// are ready, and anyone can take one. `TakeButton` works on its own, so another
// card that lists tasks can use it.

import { useState } from "react";
import type { Area, Chore } from "../../shared/types.ts";
import { ApiError, notifyChanged, send } from "../lib/api.ts";
import { ChoreRow } from "./ChoreRow.tsx";
import { Card } from "./ui.tsx";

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

/** The card. Nothing at all when every task has someone. */
export function UpForGrabs({
  tasks,
  areas,
}: {
  tasks: readonly Chore[];
  areas: readonly Pick<Area, "id" | "name">[];
}) {
  if (tasks.length === 0) return null;
  return (
    <Card title="Up for grabs">
      <p className="muted small">Nobody has {tasks.length === 1 ? "this" : "these"} yet.</p>
      <ul className="rows">
        {tasks.map((task) => (
          <ChoreRow
            key={task.id}
            chore={task}
            compact
            areaName={areas.find((a) => a.id === task.areaId)?.name}
            action={<TakeButton task={task} />}
          />
        ))}
      </ul>
    </Card>
  );
}
