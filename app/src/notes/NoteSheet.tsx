import { useCallback, useEffect, useRef, useState } from "react";
import { NOTE_BODY_LIMIT, NOTE_LABELS, type NoteLabel } from "../../shared/notes.ts";
import type { Note } from "../../shared/types.ts";
import { Sheet } from "../components/Sheet.tsx";
import { ErrorNote, timeAgo } from "../components/ui.tsx";
import { notifyChanged, send, sendUndoable } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";

/** How long after the last letter a note saves itself. */
const SAVE_AFTER_MS = 1200;

/** One of your own notes, or one somebody shared. It saves itself. */
export function NoteSheet({
  note,
  onClose,
  onRemoved,
}: {
  note: Note;
  onClose: () => void;
  onRemoved: (undoId: number | null) => void;
}) {
  const { me, users, userById } = useSession();
  const { text, type, state, error, flush } = useAutosave(note);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = note.ownerId === me.id;
  const others = users.filter((u) => u.id !== me.id).map((u) => u.name);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setProblem(null);
    try {
      await action();
      notifyChanged();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  const mark = (change: Partial<Pick<Note, "label" | "pinned" | "shared" | "sensitive">>) =>
    void run(() => send("PATCH", `/notes/${note.id}`, change));
  const pick = (label: NoteLabel) => mark({ label: note.label === label ? null : label });

  return (
    <Sheet
      title={note.title}
      rename={{ path: `/notes/${note.id}`, field: "title" }}
      // What couldn't be saved stays on the screen.
      onClose={() => void flush().then((ok) => ok && onClose())}
      side
    >
      <div className="note-sheet">
        <textarea
          className="plain-text"
          aria-label="Note"
          value={text}
          rows={12}
          maxLength={NOTE_BODY_LIMIT}
          onChange={(e) => type(e.target.value)}
        />
        <p className="muted small" role="status">
          {state === "saving"
            ? "Saving…"
            : state === "typing"
              ? "Saves by itself."
              : `Saved. Changed ${timeAgo(note.updatedAt)}.`}
        </p>
        <ErrorNote error={error ?? problem} />
        <section>
          <h3 id="note-label">Label</h3>
          <fieldset className="notes-labels" aria-labelledby="note-label">
            {NOTE_LABELS.map((l) => (
              <button
                key={l.value}
                type="button"
                className={note.label === l.value ? "pill on" : "pill"}
                aria-pressed={note.label === l.value}
                disabled={busy}
                onClick={() => pick(l.value)}
              >
                {l.label}
              </button>
            ))}
          </fieldset>
        </section>
        <section>
          <h3 id="note-who">Who can read it</h3>
          {mine ? (
            <fieldset className="segmented" aria-labelledby="note-who">
              <button
                type="button"
                aria-pressed={!note.shared}
                disabled={busy}
                onClick={() => note.shared && mark({ shared: false })}
              >
                Only me
              </button>
              <button
                type="button"
                aria-pressed={note.shared}
                disabled={busy}
                onClick={() => !note.shared && mark({ shared: true })}
              >
                {others.length === 1 ? `${others[0]} too` : "Everybody here"}
              </button>
            </fieldset>
          ) : (
            <p className="muted">
              {userById(note.ownerId)?.name ?? "Someone"} shared this with you. You can change it
              too.
            </p>
          )}
        </section>
        <label className="inline">
          <input
            type="checkbox"
            checked={note.pinned}
            disabled={busy}
            onChange={(e) => mark({ pinned: e.target.checked })}
          />
          Keep it at the top
        </label>
        <label className="inline">
          <input
            type="checkbox"
            checked={note.sensitive}
            disabled={busy}
            onChange={(e) => mark({ sensitive: e.target.checked })}
          />
          Sensitive: Cody's AI reads it only when you ask about it
        </label>
        {mine && (
          <div>
            <button
              type="button"
              className="secondary danger"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const { undoId } = await sendUndoable("DELETE", `/notes/${note.id}`);
                  onRemoved(undoId);
                })
              }
            >
              Remove
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** Saves the words a moment after the last letter, and at once when the note or the app closes. */
function useAutosave(note: Note) {
  const [text, setText] = useState(note.body);
  const [state, setState] = useState<"saved" | "typing" | "saving">("saved");
  const [error, setError] = useState<string | null>(null);
  const latest = useRef({ text: note.body, saved: note.body });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const running = useRef<Promise<boolean>>(Promise.resolve(true));

  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    // One save at a time, so an older one can't land last.
    running.current = running.current.then(async () => {
      const body = latest.current.text;
      if (body === latest.current.saved) return true;
      setState("saving");
      try {
        await send("PATCH", `/notes/${note.id}`, { body });
        latest.current.saved = body;
        setError(null);
        setState(latest.current.text === body ? "saved" : "typing");
        notifyChanged();
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setState("typing");
        return false;
      }
    });
    return running.current;
  }, [note.id]);

  const type = (next: string) => {
    latest.current.text = next;
    setText(next);
    setState("typing");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
  };

  // Somebody else or the chat changed it, and nothing typed here is waiting.
  useEffect(() => {
    if (latest.current.text !== latest.current.saved) return;
    latest.current = { text: note.body, saved: note.body };
    setText(note.body);
  }, [note.body]);

  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && void flush();
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      void flush();
    };
  }, [flush]);

  return { text, type, state, error, flush };
}
