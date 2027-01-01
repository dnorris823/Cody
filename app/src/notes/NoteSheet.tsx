import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { addDays } from "../../shared/calendarDates.ts";
import { NOTE_BODY_LIMIT, NOTE_LABELS, type NoteLabel, nextWeekend } from "../../shared/notes.ts";
import type { Chore, Note } from "../../shared/types.ts";
import { choreLink } from "../components/ChoreRow.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { CodyButton, ErrorNote, timeAgo } from "../components/ui.tsx";
import { api, notifyChanged, send, sendUndoable } from "../lib/api.ts";
import { openChat, useCodyButtons } from "../lib/openChat.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { dayWord } from "../today/words.ts";
import { Finds } from "./Finds.tsx";
import { type Made, MadeLine } from "./MadeLine.tsx";
import { Photos } from "./Photos.tsx";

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
  const talk = useCodyButtons() !== "only";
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
  const mark = (
    change: Partial<
      Pick<Note, "label" | "pinned" | "shared" | "sensitive" | "backOn" | "forReset">
    > & { choreId?: number | null },
  ) => void run(() => send("PATCH", `/notes/${note.id}`, change));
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
          rows={note.photos.length > 0 ? 5 : 12}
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
        <Photos
          note={note}
          mine={mine}
          text={text}
          before={flush}
          onCopy={(words) => type([text.trimEnd(), words].filter(Boolean).join("\n\n"))}
          onChat={onClose}
        />
        {mine && (note.body.trim() !== "" || note.finds.length > 0) && (
          <Sorting
            note={note}
            before={flush}
            onChat={() => {
              onClose();
              openChat({ text: `Sort my note "${note.title}".`, send: true, noteId: note.id });
            }}
          />
        )}
        {talk && (
          <div>
            <button
              type="button"
              className="today-link"
              onClick={() =>
                void flush().then((ok) => {
                  if (!ok) return;
                  onClose();
                  openChat({
                    text: `About my note "${note.title}": `,
                    send: false,
                    noteId: note.id,
                  });
                })
              }
            >
              Talk about it with Cody
            </button>
          </div>
        )}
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
        {mine && <Again note={note} busy={busy} onPick={(backOn) => mark({ backOn })} />}
        {mine && (
          <ForChore chore={note.chore} busy={busy} onPick={(choreId) => mark({ choreId })} />
        )}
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
        {mine && others.length > 0 && !note.sensitive && (
          <label className="inline">
            <input
              type="checkbox"
              checked={note.forReset}
              disabled={busy}
              onChange={(e) => mark({ forReset: e.target.checked })}
            />
            Bring it up in the next Sunday reset. Everybody sees its name there.
          </label>
        )}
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

/** The day the note comes back on Today and in the morning brief. */
function Again({
  note,
  busy,
  onPick,
}: {
  note: Note;
  busy: boolean;
  onPick: (day: string | null) => void;
}) {
  const today = todayHere();
  const tomorrow = addDays(today, 1);
  const pill = (label: string, day: string) => (
    <button type="button" className="pill" disabled={busy} onClick={() => onPick(day)}>
      {label}
    </button>
  );
  return (
    <section>
      <h3 id="note-again">Show me this again</h3>
      <fieldset className="note-again notes-labels" aria-labelledby="note-again">
        {note.backOn ? (
          <p>
            It comes back {dayWord(note.backOn, today)}, on Today and in your morning brief.{" "}
            <button
              type="button"
              className="today-link"
              disabled={busy}
              onClick={() => onPick(null)}
            >
              Don't bring it back
            </button>
          </p>
        ) : (
          <>
            {pill("Tomorrow", tomorrow)}
            {pill("This weekend", nextWeekend(today))}
            {pill("Surprise me", "surprise")}
            <label className="inline">
              Another day
              <input
                type="date"
                min={tomorrow}
                disabled={busy}
                onChange={(e) => e.target.value >= tomorrow && onPick(e.target.value)}
              />
            </label>
          </>
        )}
      </fieldset>
    </section>
  );
}

/** The chore a note is for. The note then shows on the chore's card too. */
function ForChore({
  chore,
  busy,
  onPick,
}: {
  chore: Note["chore"];
  busy: boolean;
  onPick: (id: number | null) => void;
}) {
  const { data } = useLoad(() => api<Chore[]>("/chores"));
  const all = [...(data ?? [])].sort((a, b) => a.title.localeCompare(b.title));
  const known = chore && !all.some((c) => c.id === chore.id) ? [chore, ...all] : all;
  return (
    <section>
      <h3 id="note-chore">For a chore</h3>
      <select
        aria-labelledby="note-chore"
        value={chore?.id ?? ""}
        disabled={busy}
        onChange={(e) => onPick(e.target.value ? Number(e.target.value) : null)}
      >
        <option value="">None</option>
        {known.map((c) => (
          <option key={c.id} value={c.id}>
            {c.title}
          </option>
        ))}
      </select>
      {chore && (
        <Link to={choreLink(chore.id)} className="today-link">
          Open the chore
        </Link>
      )}
    </section>
  );
}

/** Sort, and what Cody found. */
function Sorting({
  note,
  before,
  onChat,
}: {
  note: Note;
  /** Saves what was typed, so Cody reads the newest words. */
  before: () => Promise<boolean>;
  onChat: () => void;
}) {
  const where = useCodyButtons();
  const [state, setState] = useState<"ready" | "busy" | "nothing" | "failed">("ready");
  const [made, setMade] = useState<Made | null>(null);

  async function sort() {
    if (!(await before())) return;
    if (where === "chat") return onChat();
    setState("busy");
    try {
      const { note: now, worked } = await send<{ note: Note; worked: boolean }>(
        "POST",
        `/notes/${note.id}/sort`,
        { asked: true },
      );
      notifyChanged();
      setState(!worked ? "failed" : now.finds.length === 0 ? "nothing" : "ready");
    } catch {
      setState("failed");
    }
  }

  if (note.finds.length > 0) {
    return <Finds key={JSON.stringify(note.finds)} note={note} onMade={setMade} />;
  }
  return (
    <div className="note-sort">
      {made && <MadeLine made={made} onUndone={() => setMade(null)} />}
      <CodyButton
        kind="small"
        label="Sort this note"
        disabled={state === "busy"}
        onClick={() => void sort()}
      >
        {state === "busy" ? "Looking…" : "Sort this note"}
      </CodyButton>
      <small className="muted" role="status">
        {state === "nothing"
          ? "Nothing in it to move. It's fine as a note."
          : state === "failed"
            ? "Cody couldn't do that just now."
            : "Finds the tasks and groceries in it."}
      </small>
    </div>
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
