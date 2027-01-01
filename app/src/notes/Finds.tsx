import { useState } from "react";
import { labelName, type NoteFind } from "../../shared/notes.ts";
import type { Note } from "../../shared/types.ts";
import { ErrorNote } from "../components/ui.tsx";
import { notifyChanged, sendUndoable } from "../lib/api.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { dayWord } from "../today/words.ts";
import type { Made } from "./MadeLine.tsx";

const KIND = { task: "Task", grocery: "Grocery", note: "Note" } as const;

/** What Cody found in a note, to take or leave. The words can change first. */
export function Finds({ note, onMade }: { note: Note; onMade: (made: Made) => void }) {
  const { users } = useSession();
  const [rows, setRows] = useState(() =>
    note.finds.map((find, key) => ({ find, key, on: !find.private })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = todayHere();
  const taken = rows.filter((r) => r.on && r.find.text.trim());
  const set = (key: number, change: Partial<(typeof rows)[number]>) =>
    setRows(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));

  async function settle(take: NoteFind[]) {
    setBusy(true);
    setError(null);
    try {
      const { undoId } = await sendUndoable("POST", `/notes/${note.id}/finds`, { take });
      if (take.length > 0) onMade({ count: take.length, undoId });
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  const more = (find: NoteFind) =>
    [
      KIND[find.kind],
      find.kind === "task" && find.dueOn && `by ${dayWord(find.dueOn, today)}`,
      find.kind === "task" && find.minutes && `${find.minutes} min`,
      find.kind === "grocery" && find.amount,
      find.kind === "note" && find.label && labelName(find.label),
    ]
      .filter(Boolean)
      .join(", ");
  const hidden = users.length > 1 && rows.some((r) => r.find.private);

  return (
    <section className="note-finds" aria-label="What Cody found">
      <h3>In this note</h3>
      <ul>
        {rows.map(({ find, key, on }) => (
          <li key={key}>
            <input
              type="checkbox"
              aria-label={`Take ${find.text}`}
              checked={on}
              disabled={busy}
              onChange={(e) => set(key, { on: e.target.checked })}
            />
            <span>
              <input
                type="text"
                aria-label={`What the ${find.kind} says`}
                value={find.text}
                maxLength={find.kind === "note" ? 2000 : 200}
                disabled={busy}
                onChange={(e) => set(key, { find: { ...find, text: e.target.value } })}
              />
              <small className="muted">
                {more(find)}
                {find.private && " · may be private"}
              </small>
            </span>
          </li>
        ))}
      </ul>
      {hidden && (
        <p className="muted small">
          Everybody here can read tasks and groceries. Cody left the ones unticked that may be
          private.
        </p>
      )}
      <ErrorNote error={error} />
      <div className="button-row">
        <button
          type="button"
          className="primary"
          disabled={busy || taken.length === 0}
          onClick={() => void settle(taken.map((r) => r.find))}
        >
          {taken.length > 1 ? `Add these ${taken.length}` : "Add it"}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={() => void settle([])}>
          {rows.length > 1 ? "None of them" : "Leave it"}
        </button>
      </div>
    </section>
  );
}
