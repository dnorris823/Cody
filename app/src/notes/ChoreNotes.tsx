import { Link } from "react-router";
import { restOf } from "../../shared/notes.ts";
import type { Note } from "../../shared/types.ts";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import "./notes.css";

/** The notes you can see that are for a chore, on the chore's card and its page. */
export function ChoreNotes({ choreId }: { choreId: number }) {
  const { data } = useLoad(() => api<Note[]>("/notes"));
  const notes = data?.filter((n) => n.chore?.id === choreId) ?? [];
  return (
    <div className="chore-notes">
      {notes.map((n) => (
        <Link key={n.id} to={`/notes?note=${n.id}`} className="note-row">
          <strong>{n.sensitive ? "A sensitive note" : n.title}</strong>
          {!n.sensitive && restOf(n) && <span className="note-rest">{restOf(n)}</span>}
          {n.photos.length > 0 && (
            <small>{n.photos.length === 1 ? "1 photo" : `${n.photos.length} photos`}</small>
          )}
        </Link>
      ))}
      <Link to={`/notes?chore=${choreId}`} className="today-link">
        {notes.length > 0 ? "Write another note" : "Write yourself a note for this"}
      </Link>
    </div>
  );
}
