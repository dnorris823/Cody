import { useState } from "react";
import type { HistoryEntry } from "../../shared/types.ts";
import { HighFiveButton } from "../components/HighFive.tsx";
import { Card, Empty, ErrorNote, Page, Person } from "../components/ui.tsx";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";

function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

export function HistoryPage() {
  const { userById } = useSession();
  const { data, error } = useLoad(() => api<HistoryEntry[]>("/history"));
  const [undoError, setUndoError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  async function undo(entry: HistoryEntry) {
    setBusy(entry.id);
    setUndoError(null);
    try {
      await send("POST", `/history/${entry.id}/undo`);
      notifyChanged();
    } catch (e) {
      setUndoError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const days = new Map<string, HistoryEntry[]>();
  for (const entry of data ?? []) {
    const key = dayLabel(entry.at);
    days.set(key, [...(days.get(key) ?? []), entry]);
  }

  return (
    <Page
      title="History"
      intro="Every change, by whom and when. You can undo the latest change to anything."
    >
      <ErrorNote error={error ?? undoError} />
      {data && data.length === 0 && <Empty>Nothing has happened yet.</Empty>}
      <div className="stack">
        {[...days].map(([day, entries]) => (
          <Card key={day} title={day}>
            <ul className="feed">
              {entries.map((entry) => (
                <li key={entry.id}>
                  {entry.via === "system" ? (
                    <span className="person sm muted">Setup</span>
                  ) : (
                    <Person user={userById(entry.actorId)} size="sm" />
                  )}
                  <span className={entry.undone ? "undone" : undefined}>
                    {entry.summary}
                    {entry.via === "cody" && <span className="tag">Cody</span>}
                    {entry.undone && <span className="tag">Undone</span>}
                    <HighFiveButton highFives={entry.highFives} />
                    {entry.undoable && (
                      <button
                        type="button"
                        className="ghost small"
                        disabled={busy !== null}
                        onClick={() => undo(entry)}
                      >
                        Undo
                      </button>
                    )}
                  </span>
                  <time dateTime={entry.at}>
                    {new Date(entry.at).toLocaleTimeString(undefined, {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </time>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </Page>
  );
}
