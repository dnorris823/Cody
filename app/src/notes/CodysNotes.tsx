import { type FormEvent, useState } from "react";
import { useSearchParams } from "react-router";
import type { Note } from "../../shared/types.ts";
import { EditableTitle } from "../components/EditableTitle.tsx";
import { MadeNote, MadeTag } from "../components/Made.tsx";
import { Questionnaire } from "../components/Questionnaire.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Card, Empty, ErrorNote, timeAgo } from "../components/ui.tsx";
import { api, notifyChanged, send } from "../lib/api.ts";
import { nameSaved } from "../lib/naming.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { SmallPrint } from "../themes/SmallPrint.tsx";

interface Draft {
  title: string;
  body: string;
  aboutUserId: number | null;
  sensitive: boolean;
}

const BLANK: Draft = { title: "", body: "", aboutUserId: null, sensitive: false };

/**
 * What Cody knows, in plain markdown, editable by anyone. If Cody learns
 * something wrong about someone, the fix is to open the note and delete it.
 */
export function CodysNotes({ notes, error }: { notes: Note[] | undefined; error: string | null }) {
  const { users, userById } = useSession();
  // A link can open one note: /notes?note=5.
  const [params] = useSearchParams();
  const [selected, setSelected] = useState<number | "new" | null>(
    () => Number(params.get("note")) || null,
  );

  const current = typeof selected === "number" ? notes?.find((n) => n.id === selected) : undefined;
  // A note just saved isn't in the list until it reloads. One deleted
  // elsewhere never will be. Tell the two apart.
  const [justSaved, setJustSaved] = useState<number | null>(null);
  const missing = typeof selected === "number" && !current;
  const [asking, setAsking] = useState(false);

  const groups = [
    { label: "Household", aboutUserId: null as number | null },
    ...users.map((u) => ({ label: u.name, aboutUserId: u.id as number | null })),
  ];

  return (
    <>
      <div className="notes-about">
        <p className="muted">
          Facts about each of you and the house. Cody uses them for everybody, and everybody can
          read and change them.
        </p>
        <button type="button" className="secondary" onClick={() => setSelected("new")}>
          New fact
        </button>
      </div>
      <ErrorNote error={error} />
      <QuestionnaireCard onAnswer={() => setAsking(true)} />
      {asking && (
        <Sheet title="Cody's questions" onClose={() => setAsking(false)}>
          <Questionnaire
            onSaved={(note) => {
              setAsking(false);
              setJustSaved(note.id);
              setSelected(note.id);
            }}
          />
        </Sheet>
      )}
      <div className="notes">
        <Card>
          {notes && notes.length === 0 && <Empty>No notes yet.</Empty>}
          {groups.map((group) => {
            const inGroup = notes?.filter((n) => n.aboutUserId === group.aboutUserId) ?? [];
            if (inGroup.length === 0) return null;
            return (
              <div key={group.label} className="note-group">
                <h2>{group.label}</h2>
                <ul className="menu">
                  {inGroup.map((note) => (
                    <li key={note.id}>
                      <button
                        type="button"
                        className={`note-link${note.id === selected ? " active" : ""}`}
                        onClick={() => setSelected(note.id)}
                      >
                        <span>
                          <strong>{note.title}</strong>
                          <span className="muted small">
                            Edited {timeAgo(note.updatedAt)}
                            {note.updatedBy !== null &&
                              ` by ${userById(note.updatedBy)?.name ?? "someone"}`}
                          </span>
                        </span>
                        <MadeTag item={note} />
                        {note.sensitive && <span className="tag minimum">Sensitive</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </Card>
        {selected === null && (
          <Card>
            <SmallPrint name="notes" />
            <Empty>Pick a note, or start a new one.</Empty>
          </Card>
        )}
        {missing && (
          <Card>
            <Empty>{selected === justSaved ? "Saving…" : "That note isn't here anymore."}</Empty>
          </Card>
        )}
        {selected !== null && !missing && (
          <NoteEditor
            key={selected}
            note={current}
            onSaved={(id) => {
              setJustSaved(id);
              setSelected(id);
            }}
            onDeleted={() => setSelected(null)}
          />
        )}
      </div>
    </>
  );
}

/**
 * Asks a new person a few questions, once. It shows until they answer or
 * skip, on any device, because the server keeps track.
 */
function QuestionnaireCard({ onAnswer }: { onAnswer: () => void }) {
  const { data: status } = useLoad(() => api<{ done: boolean }>("/questionnaire"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!status || status.done) return null;

  async function skip() {
    setBusy(true);
    setError(null);
    try {
      await send("POST", "/questionnaire/skip");
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="questionnaire-card">
      <Card title="Help Cody get to know you">
        <p className="questionnaire-pitch">
          A few quick questions about your days, the chores you like and dread, and how you want
          reminders. Answer as many as you like. It takes about two minutes.
        </p>
        <ErrorNote error={error} />
        <div className="button-row">
          <button type="button" className="primary" onClick={onAnswer} disabled={busy}>
            Answer Cody's questions
          </button>
          <button type="button" className="ghost" onClick={skip} disabled={busy}>
            Don't ask again
          </button>
        </div>
      </Card>
    </div>
  );
}

function NoteEditor({
  note,
  onSaved,
  onDeleted,
}: {
  note: Note | undefined;
  onSaved: (id: number) => void;
  onDeleted: () => void;
}) {
  const { users } = useSession();
  const initial: Draft = note
    ? {
        title: note.title,
        body: note.body,
        aboutUserId: note.aboutUserId,
        sensitive: note.sensitive,
      }
    : BLANK;
  const [draft, setDraft] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // A note that is there gets its title from the top of the card, which saves on its own.
  const { title: _, ...fields } = draft;
  const { title: __, ...before } = initial;
  const dirty = JSON.stringify(fields) !== JSON.stringify(before);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setSaved(false);
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (!(await nameSaved())) return;
      const result = note
        ? await send<Note>("PATCH", `/notes/${note.id}`, fields)
        : await send<Note>("POST", "/notes", draft);
      setSaved(true);
      notifyChanged();
      onSaved(result.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!note || !window.confirm(`Delete "${note.title}"? It stays in the history.`)) return;
    setBusy(true);
    try {
      await send("DELETE", `/notes/${note.id}`);
      notifyChanged();
      onDeleted();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <Card title={note ? undefined : "New note"}>
      {note && (
        <EditableTitle
          as="h2"
          className="note-title"
          title={note.title}
          rename={{ path: `/notes/${note.id}`, field: "title" }}
        />
      )}
      <form className="form" onSubmit={save}>
        {!note && (
          <label>
            Title
            <input
              id="note-title"
              value={draft.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="Morning routine"
              required
              maxLength={200}
            />
          </label>
        )}
        <div className="row">
          <label>
            About
            <select
              id="note-about"
              value={draft.aboutUserId ?? ""}
              onChange={(e) =>
                set("aboutUserId", e.target.value === "" ? null : Number(e.target.value))
              }
            >
              <option value="">The household</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Note <span className="muted small">Markdown works here</span>
          <textarea
            id="note-body"
            value={draft.body}
            onChange={(e) => set("body", e.target.value)}
            rows={14}
            maxLength={20_000}
            placeholder={"- Prefers the brief before 7 a.m.\n- Gym on Tuesdays and Thursdays"}
          />
        </label>
        <label className="inline">
          <input
            id="note-sensitive"
            type="checkbox"
            checked={draft.sensitive}
            onChange={(e) => set("sensitive", e.target.checked)}
          />
          Sensitive: health, money or a child's details
        </label>
        {draft.sensitive && (
          <p className="muted small">
            Cody leaves this note out of what it sends to Claude unless someone asks about it
            directly. Its title stays out of the history page.
          </p>
        )}
        <ErrorNote error={error} />
        <div className="button-row">
          <button type="submit" className="primary" disabled={busy || (!dirty && !!note)}>
            {note ? "Save" : "Add note"}
          </button>
          {note && (
            <button type="button" className="ghost" onClick={remove} disabled={busy}>
              Delete
            </button>
          )}
          {/* A note can be saved by other routes too, such as the questionnaire,
              so an unchanged note always says it is saved. */}
          {note && !dirty && (
            <span className="muted small" role="status">
              {saved ? "Saved" : "Saved. Edit anything to save again."}
            </span>
          )}
          {dirty && note && <span className="muted small">Unsaved changes</span>}
        </div>
      </form>
      {note && <MadeNote kind="note" item={note} />}
    </Card>
  );
}
