// Your own notes that want something today: what you were in the middle of, the ones you asked to
// see again, and on a weekend the ideas you parked. Nothing shows when there is nothing.

import { useState } from "react";
import { Link } from "react-router";
import { addDays } from "../../shared/calendarDates.ts";
import { restOf, type NotesToday as Today } from "../../shared/notes.ts";
import type { Note } from "../../shared/types.ts";
import { openAdd } from "../lib/addBox.ts";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { useToday } from "../today/TodayContext.tsx";
import { dayWord } from "../today/words.ts";
import { type Doing, LeftOffLines } from "./LeftOff.tsx";

const LATER_DAYS = 7;

export const useNotesToday = () => useLoad(() => api<Today>("/notes/today"), { refreshMs: 60_000 });

/** What you were in the middle of. It comes before everything else on Today. */
export function LeftOffToday() {
  const doing = useToday();
  const { data } = useNotesToday();
  if (!data || data.leftOff.length === 0) return null;
  return (
    <section className="notes-today" aria-label="Where you were">
      <LeftOffLines notes={data.leftOff} doing={doing} />
    </section>
  );
}

/** The notes that come back and the parked ideas, under tonight's list. */
export function NotesBack({ today }: { today: string }) {
  const doing = useToday();
  const { data } = useNotesToday();
  if (!data) return null;
  const { back, review } = data;
  if (back.length + review.length === 0) return null;
  return (
    <section className="notes-today" aria-label="Your notes">
      {back.map((n) => (
        <BackCard key={n.id} note={n} today={today} doing={doing} />
      ))}
      <Review notes={review} doing={doing} />
    </section>
  );
}

/** The name opens the note. A sensitive one shows no word of it here. */
function Words({ note }: { note: Note }) {
  const rest = note.sensitive ? "" : restOf(note);
  return (
    <>
      <Link to={`/notes?note=${note.id}`} className="note-wait-name">
        {note.sensitive ? "A sensitive note" : note.title}
      </Link>
      {rest && <p className="note-rest">{rest}</p>}
    </>
  );
}

const letGo = (note: Note, doing: Doing) =>
  doing.change({
    method: "DELETE",
    path: `/notes/${note.id}`,
    text: note.sensitive ? "Removed the note." : `Removed "${note.title}".`,
  });

/** Opens the Add box with the note in it. The note goes once there is a task. */
const toTask = (note: Note) =>
  openAdd({
    // The box reads one line. The rest goes in the description, where the person sees it.
    text: note.title,
    description: restOf(note),
    fromNote: note.id,
  });

function BackCard({ note, today, doing }: { note: Note; today: string; doing: Doing }) {
  const change = (backOn: string | null, text: string) =>
    void doing.change({ method: "PATCH", path: `/notes/${note.id}`, body: { backOn }, text });
  const later = addDays(today, LATER_DAYS);
  return (
    <div className="note-wait">
      <h3>You wanted to see this again</h3>
      <Words note={note} />
      <div>
        <button
          type="button"
          className="secondary"
          disabled={doing.busy}
          onClick={() => change(null, "It stays in your notes.")}
        >
          Keep it
        </button>
        <button
          type="button"
          className="today-link"
          disabled={doing.busy}
          onClick={() => change(later, `It comes back ${dayWord(later, today)}.`)}
        >
          In a week
        </button>
        <button type="button" className="today-link" onClick={() => toTask(note)}>
          Make it a task
        </button>
        <button
          type="button"
          className="today-link"
          disabled={doing.busy}
          onClick={() => void letGo(note, doing)}
        >
          Let it go
        </button>
      </div>
    </div>
  );
}

/** The parked ideas, one at a time. */
function Review({ notes, doing }: { notes: readonly Note[]; doing: Doing }) {
  const { users } = useSession();
  const [busy, setBusy] = useState(false);
  const note = notes[0];
  if (!note) return null;
  async function keep(ids: number[]) {
    setBusy(true);
    try {
      await send("POST", "/notes/keep", { ids });
    } finally {
      setBusy(false);
      notifyChanged();
    }
  }
  const off = busy || doing.busy;
  return (
    <div className="note-wait">
      <h3>
        {note.label === "idea" ? "An idea you parked" : "An old note"}
        {notes.length > 1 && <small className="muted"> 1 of {notes.length}</small>}
      </h3>
      <Words note={note} />
      <div>
        <button
          type="button"
          className="secondary"
          disabled={off}
          onClick={() => void keep([note.id])}
        >
          Keep it
        </button>
        <button type="button" className="today-link" onClick={() => toTask(note)}>
          Start it
        </button>
        <button
          type="button"
          className="today-link"
          disabled={off}
          onClick={() => void letGo(note, doing)}
        >
          Let it go
        </button>
        {users.length > 1 && !note.sensitive && (
          <button
            type="button"
            className="today-link"
            disabled={off}
            onClick={() =>
              void doing.change({
                method: "PATCH",
                path: `/notes/${note.id}`,
                body: { forReset: true },
                text: "It comes up in the Sunday reset. Everybody sees its name there.",
              })
            }
          >
            Talk about it on Sunday
          </button>
        )}
        {notes.length > 1 && (
          <button
            type="button"
            className="today-link"
            disabled={off}
            onClick={() => void keep(notes.map((n) => n.id))}
          >
            Not this week
          </button>
        )}
      </div>
    </div>
  );
}
