import { useState } from "react";
import type { Chore } from "../../shared/types.ts";
import { notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useOpenSessions } from "../lib/sessions.ts";
import { PersonPicker } from "./PersonPicker.tsx";
import { timeAgo } from "./ui.tsx";

const CADENCE_LABEL = { daily: "Daily", weekly: "Weekly", once: "Once" } as const;

/**
 * One chore. `compact` drops the controls for lists like the summary page,
 * where the only action that matters is "done".
 */
export function ChoreRow({ chore, compact = false }: { chore: Chore; compact?: boolean }) {
  const { me, users, userById } = useSession();
  const { data: sessions } = useOpenSessions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const onChore = (sessions ?? []).filter((s) => s.choreId === chore.id);
  const mine = onChore.find((s) => s.userId === me.id);
  const others = onChore.filter((s) => s.userId !== me.id);

  const done = () => run(() => send("POST", `/chores/${chore.id}/done`));
  const start = () => run(() => send("POST", `/chores/${chore.id}/start`));
  const stop = () => mine && run(() => send("POST", `/sessions/${mine.id}/stop`));
  const reassign = (assigneeId: number | null) =>
    run(() => send("PATCH", `/chores/${chore.id}`, { assigneeId }));
  const toggleMinimum = () =>
    run(() => send("PATCH", `/chores/${chore.id}`, { minimum: !chore.minimum }));
  const remove = () => {
    if (window.confirm(`Remove "${chore.title}"?`)) {
      void run(() => send("DELETE", `/chores/${chore.id}`));
    }
  };

  return (
    <li className={`chore ${chore.due ? "due" : "done"}`}>
      <button
        type="button"
        className="check"
        onClick={done}
        disabled={busy}
        aria-label={`Mark "${chore.title}" done`}
        title="Mark done"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12.5 9.5 17 19 7.5" />
        </svg>
      </button>
      <div className="chore-main">
        <span className="chore-title">{chore.title}</span>
        <span className="chore-meta">
          <span className="tag">{CADENCE_LABEL[chore.cadence]}</span>
          {chore.minimum && compact && <span className="tag minimum">Minimum</span>}
          {mine && <span className="tag minimum">Started {timeAgo(mine.startedAt)}</span>}
          {others.length > 0 && (
            <span>
              {others.map((s) => userById(s.userId)?.name ?? "Someone").join(" and ")} on it now
            </span>
          )}
          {chore.lastDoneAt ? (
            <span>
              Done {timeAgo(chore.lastDoneAt)}
              {chore.lastDoneBy !== null && ` by ${userById(chore.lastDoneBy)?.name ?? "someone"}`}
            </span>
          ) : (
            <span>Not done yet</span>
          )}
        </span>
        {error && <span className="error small">{error}</span>}
      </div>
      <button
        type="button"
        className={`pill${mine ? " on" : ""}`}
        onClick={mine ? stop : start}
        disabled={busy}
        aria-label={mine ? `Stop "${chore.title}"` : `Start "${chore.title}"`}
        title={mine ? "Stop without finishing" : "Start now, and ask the others to join"}
      >
        {mine ? "Stop" : "Start"}
      </button>
      {compact ? null : (
        <div className="chore-side">
          <PersonPicker
            id={`assignee-${chore.id}`}
            label={`Who does "${chore.title}"`}
            shown={userById(chore.effectiveAssigneeId)}
            value={chore.assigneeId}
            users={users}
            emptyLabel="The area's owner"
            onChange={reassign}
            disabled={busy}
          />
          <button
            type="button"
            className={`pill${chore.minimum ? " on" : ""}`}
            aria-pressed={chore.minimum}
            onClick={toggleMinimum}
            disabled={busy}
            title="The minimum evening: what counts as done on a hard day"
          >
            Minimum
          </button>
          <button type="button" className="ghost small" onClick={remove} disabled={busy}>
            Remove
          </button>
        </div>
      )}
    </li>
  );
}
