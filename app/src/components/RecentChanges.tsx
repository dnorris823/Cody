// The last few changes to one chore or one area, for its details page. Undo
// stays on the History page, which this links to.

import { Link } from "react-router";
import type { HistoryEntry } from "../../shared/types.ts";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { Card, ChangedBy, Empty, ErrorNote, timeAgo } from "./ui.tsx";

const SHOWN = 8;

export function RecentChanges({ entity, id }: { entity: "chore" | "area" | "plan"; id: number }) {
  const query = `entity=${entity}&entityId=${id}&limit=${SHOWN}`;
  const { data, error } = useLoad(() => api<HistoryEntry[]>(`/history?${query}`), { key: query });

  return (
    <Card title="Recent changes" aside={<Link to="/history">All history</Link>}>
      <ErrorNote error={error} />
      {data && data.length === 0 && <Empty>No changes yet.</Empty>}
      {data && data.length > 0 && (
        <ul className="feed">
          {data.map((entry) => (
            <li key={entry.id}>
              <ChangedBy entry={entry} />
              <span className={entry.undone ? "undone" : undefined}>
                {entry.summary}
                {entry.via === "cody" && <span className="tag">Cody</span>}
                {entry.undone && <span className="tag">Undone</span>}
              </span>
              <time dateTime={entry.at}>{timeAgo(entry.at)}</time>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
