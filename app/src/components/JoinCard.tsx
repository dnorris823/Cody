import { useState } from "react";
import type { Chore } from "../../shared/types.ts";
import { notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useOpenSessions } from "../lib/sessions.ts";
import { Card, ErrorNote } from "./ui.tsx";

/**
 * Where the "someone started a chore" push lands. Pick a chore and start it
 * alongside them. The new session links to theirs.
 */
export function JoinCard({
  sessionId,
  chores,
  onClose,
}: {
  sessionId: number;
  chores: Chore[];
  onClose: () => void;
}) {
  const { me, userById } = useSession();
  const { data: sessions } = useOpenSessions();
  const target = sessions?.find((s) => s.id === sessionId);
  // My due chores in the same area first: that's where they are.
  const mine = chores
    .filter((c) => c.due && c.effectiveAssigneeId === me.id && c.id !== target?.choreId)
    .sort((a, b) => Number(b.areaId === target?.areaId) - Number(a.areaId === target?.areaId));
  const [picked, setPicked] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!sessions) return null;
  if (!target) {
    return (
      <Card>
        <div className="timer">
          <p className="muted">That chore already finished. Start one of your own below.</p>
          <button type="button" className="ghost" onClick={onClose}>
            OK
          </button>
        </div>
      </Card>
    );
  }
  if (target.userId === me.id) return null;

  const who = userById(target.userId)?.name ?? "Someone";
  const choreId = Number(picked || mine[0]?.id || target.choreId);

  async function join() {
    setBusy(true);
    setError(null);
    try {
      await send("POST", `/chores/${choreId}/start`, { joinSessionId: sessionId });
      notifyChanged();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={`${who} is on "${target.choreTitle}"`}>
      <div className="form">
        <label>
          Join in with
          <select
            id="join-chore"
            value={String(choreId)}
            onChange={(e) => setPicked(e.target.value)}
          >
            {mine.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
            <option value={target.choreId}>
              {target.choreTitle}, with {who}
            </option>
          </select>
        </label>
        <ErrorNote error={error} />
        <div className="row">
          <button type="button" className="primary" disabled={busy} onClick={join}>
            Start
          </button>
          <button type="button" className="ghost" disabled={busy} onClick={onClose}>
            Not now
          </button>
        </div>
      </div>
    </Card>
  );
}
