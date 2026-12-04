import type { HistoryEntry } from "../../shared/types.ts";
import { Card, Empty, ErrorNote, Page, Person } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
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

  const days = new Map<string, HistoryEntry[]>();
  for (const entry of data ?? []) {
    const key = dayLabel(entry.at);
    days.set(key, [...(days.get(key) ?? []), entry]);
  }

  return (
    <Page
      title="History"
      intro="Every change, by whom and when. This is what undo and the year-end review will read."
    >
      <ErrorNote error={error} />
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
                  <span>
                    {entry.summary}
                    {entry.via === "cody" && <span className="tag">Cody</span>}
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
