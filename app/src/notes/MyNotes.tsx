import { type FormEvent, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import {
  byStream,
  hasWords,
  isOld,
  labelName,
  NOTE_BODY_LIMIT,
  NOTE_LABELS,
  type NoteLabel,
  restOf,
} from "../../shared/notes.ts";
import type { ResolvedSetting } from "../../shared/settings.ts";
import type { Chore, Note } from "../../shared/types.ts";
import { UploadChips, useUploads } from "../components/ChatFiles.tsx";
import { Icon } from "../components/Icon.tsx";
import { Empty, ErrorNote, timeAgo } from "../components/ui.tsx";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useDictation } from "../lib/dictation.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { useDo } from "../today/useDo.ts";
import { dayWord } from "../today/words.ts";
import { Answer, useAskNotes } from "./AskNotes.tsx";
import { keptDraft } from "./draft.ts";
import { Finds } from "./Finds.tsx";
import { InterruptedButton, LeftOffLines } from "./LeftOff.tsx";
import { type Made, MadeLine } from "./MadeLine.tsx";
import { NoteSheet } from "./NoteSheet.tsx";
import { PhotoButton } from "./Photos.tsx";
import "./notes.css";

/** What `POST /notes/:id/sort` says. */
interface SortResult {
  note: Note;
  worked: boolean;
  made: Made | null;
}

/** How many notes show before "Show more". */
const PAGE = 60;

/** Your own notes in one stream: a box to type in, a search, and the newest first. */
export function MyNotes({ notes, error }: { notes: Note[] | undefined; error: string | null }) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [only, setOnly] = useState<NoteLabel | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [gone, setGone] = useState<{ title: string; undoId: number | null } | null>(null);
  // The note that was just saved. What Cody finds in it shows under the box.
  const [fresh, setFresh] = useState<number | null>(null);
  const [sorting, setSorting] = useState<number | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const justSaved = notes?.find((n) => n.id === fresh);
  const asked = useAskNotes(search.trim());
  const { me } = useSession();
  const openId = Number(params.get("note")) || null;
  const open = notes?.find((n) => n.id === openId);
  const show = (id: number | null) =>
    setParams(id === null ? {} : { note: String(id) }, { replace: true });

  const today = todayHere();
  const doing = useDo();
  const { data: settings } = useLoad(() => api<ResolvedSetting[]>("/settings"));
  const setting = (key: string) => settings?.find((s) => s.key === key)?.effective;
  const [older, setOlder] = useState(false);
  const leftOff = (notes ?? []).filter((n) => n.leftOff && n.ownerId === me.id);
  const stream = (notes ?? []).filter((n) => !n.leftOff);

  const matching = stream
    .filter((n) => (only === null || n.label === only) && hasWords(n, search.trim()))
    .sort(byStream);
  // A search looks in the old ones too.
  const hidesOld = setting("noteFading") === "fade" && !older && !search.trim();
  const found = hidesOld ? matching.filter((n) => !isOld(n, today)) : matching;
  const hidden = matching.length - found.length;
  const used = NOTE_LABELS.filter((l) => stream.some((n) => n.label === l.value));

  return (
    <div className="my-notes">
      <LeftOffLines notes={leftOff} doing={doing} />
      {doing.said && (
        <p className="notes-gone" role="status">
          {doing.said.text}
          {doing.said.undoId !== null && (
            <button type="button" className="today-link" onClick={() => void doing.undo()}>
              Undo
            </button>
          )}
        </p>
      )}
      <Capture
        sorts={setting("noteSorting") !== "tap"}
        choreId={Number(params.get("chore")) || null}
        onNoChore={() => setParams({}, { replace: true })}
        onSaved={(note, sorting) => {
          setFresh(note.id);
          setMade(null);
          setSorting(sorting ? note.id : null);
        }}
        onSorted={(result) => {
          setSorting(null);
          if (result?.made) setMade(result.made);
        }}
      />
      {sorting !== null && (
        <p className="notes-gone muted" role="status">
          Saved. Cody is looking at what's in it…
        </p>
      )}
      {made && <MadeLine made={made} onUndone={() => setMade(null)} />}
      {justSaved && justSaved.finds.length > 0 && !open && (
        <Finds key={justSaved.id} note={justSaved} onMade={setMade} />
      )}
      <ErrorNote error={error} />
      {gone && (
        <p className="notes-gone" role="status">
          Removed "{gone.title}".
          {gone.undoId !== null && (
            <button
              type="button"
              className="today-link"
              onClick={async () => {
                await send("POST", `/history/${gone.undoId}/undo`);
                setGone(null);
                notifyChanged();
              }}
            >
              Undo
            </button>
          )}
        </p>
      )}
      {notes && notes.length > 0 && (
        <div className="notes-find">
          <input
            aria-label="Find a note"
            placeholder="Find a note, or ask a question"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {asked.button}
          {used.length > 0 && (
            <fieldset className="notes-labels">
              <legend className="sr-only">Only one label</legend>
              {used.map((l) => (
                <button
                  key={l.value}
                  type="button"
                  className={only === l.value ? "pill on" : "pill"}
                  aria-pressed={only === l.value}
                  onClick={() => setOnly(only === l.value ? null : l.value)}
                >
                  {l.label}
                </button>
              ))}
            </fieldset>
          )}
        </div>
      )}
      <Answer asked={asked} onOpen={show} />
      {notes?.length === 0 && (
        <Empty>Nothing here yet. Put down whatever is on your mind. Only you can read it.</Empty>
      )}
      {notes && notes.length > 0 && found.length === 0 && hidden === 0 && !asked.answer && (
        <Empty>No note has all of those words. Ask Cody looks for what you mean.</Empty>
      )}
      <ul className="note-stream">
        {found.slice(0, shown).map((note) => (
          <li key={note.id}>
            <Row note={note} onOpen={() => show(note.id)} />
          </li>
        ))}
      </ul>
      {found.length > shown && (
        <button type="button" className="secondary" onClick={() => setShown(shown + PAGE)}>
          Show more
        </button>
      )}
      {hidden > 0 && (
        <button type="button" className="today-link" onClick={() => setOlder(true)}>
          {hidden === 1 ? "Show 1 older note" : `Show ${hidden} older notes`}
        </button>
      )}
      {open && (
        <NoteSheet
          key={open.id}
          note={open}
          onClose={() => show(null)}
          onRemoved={(undoId) => {
            setGone({ title: open.title, undoId });
            show(null);
          }}
        />
      )}
    </div>
  );
}

function Row({ note, onOpen }: { note: Note; onOpen: () => void }) {
  const { me, userById } = useSession();
  const rest = restOf(note);
  const marks = [
    note.label && labelName(note.label),
    note.ownerId !== me.id
      ? `From ${userById(note.ownerId)?.name ?? "someone"}`
      : note.shared && "Shared",
    timeAgo(note.updatedAt),
    note.chore && `For ${note.chore.title}`,
    note.photos.length > 0 &&
      (note.photos.length === 1 ? "1 photo" : `${note.photos.length} photos`),
    note.ownerId === me.id && note.backOn && `Back ${dayWord(note.backOn, todayHere())}`,
    note.finds.length > 0 &&
      (note.finds.length === 1 ? "1 suggestion" : `${note.finds.length} suggestions`),
  ].filter(Boolean);
  return (
    <button type="button" className="note-row" onClick={onOpen}>
      <strong>
        {note.pinned && <Icon name="pin" size={16} />}
        {note.title}
      </strong>
      {rest && <span className="note-rest">{rest}</span>}
      <small>{marks.join(" · ")}</small>
    </button>
  );
}

/** Type or talk, and save. No name and no questions. What is typed stays here until it is saved. */
function Capture({
  sorts,
  choreId,
  onNoChore,
  onSaved,
  onSorted,
}: {
  sorts: boolean;
  /** The chore the next note is for, when its card opened this page. */
  choreId: number | null;
  onNoChore: () => void;
  onSaved: (note: Note, sorting: boolean) => void;
  onSorted: (result: SortResult | null) => void;
}) {
  const { me } = useSession();
  const [words, setWords] = useState(() => keptDraft.read(me.id));
  const box = useRef<HTMLTextAreaElement>(null);
  const { error, busy, submit } = useSubmit();
  const change = (text: string) => {
    keptDraft.write(me.id, text);
    setWords(text);
  };
  const dictation = useDictation(change);
  const uploads = useUploads();
  const { data: chores } = useLoad(() =>
    choreId === null ? Promise.resolve([]) : api<Chore[]>("/chores"),
  );
  const chore = chores?.find((c) => c.id === choreId);
  const empty = !words.trim() && uploads.ids.length === 0;
  const waits = busy || empty || uploads.uploading || uploads.failed;

  async function save(event?: FormEvent) {
    event?.preventDefault();
    const body = words.trim();
    if (waits) return;
    dictation.stop();
    let note: Note | undefined;
    const ok = await submit(async () => {
      note = await send<Note>("POST", "/notes", {
        own: true,
        body,
        pictureIds: uploads.ids,
        ...(choreId === null ? {} : { choreId }),
      });
    });
    if (!ok || !note) return;
    change("");
    uploads.clear();
    if (choreId !== null) onNoChore();
    box.current?.focus();
    // Cody doesn't look at a photo until somebody taps "Read it", so a note that is only one waits.
    const sorting = sorts && body !== "";
    onSaved(note, sorting);
    if (!sorting) return;
    // The words are safe already. This only adds to them, so a failure says nothing.
    const result = await send<SortResult>("POST", `/notes/${note.id}/sort`, { asked: false }).catch(
      () => null,
    );
    notifyChanged();
    onSorted(result);
  }

  return (
    <form className="note-capture" onSubmit={save}>
      <textarea
        ref={box}
        className="plain-text"
        aria-label="New note"
        rows={3}
        maxLength={NOTE_BODY_LIMIT}
        value={words}
        placeholder={
          dictation.listening ? "Listening…" : "What's on your mind? Only you can read it."
        }
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void save();
        }}
      />
      <UploadChips items={uploads.items} onRemove={uploads.remove} />
      {chore && (
        <p className="note-for">
          For "{chore.title}"
          <button type="button" className="today-link" onClick={onNoChore}>
            Not for a chore
          </button>
        </p>
      )}
      <div className="note-capture-foot">
        <span>
          <InterruptedButton />
        </span>
        <PhotoButton onPick={(files) => void uploads.add(files)} />
        {dictation.supported && (
          <button
            type="button"
            className={`ghost composer-icon${dictation.listening ? " listening" : ""}`}
            aria-pressed={dictation.listening}
            aria-label={dictation.listening ? "Stop voice typing" : "Voice typing"}
            onClick={() => (dictation.listening ? dictation.stop() : dictation.start(words.trim()))}
          >
            <Icon name={dictation.listening ? "stop" : "mic"} size={20} />
          </button>
        )}
        <button type="submit" className="primary" disabled={waits}>
          Save
        </button>
      </div>
      <ErrorNote error={error ?? uploads.error ?? dictation.error} />
    </form>
  );
}
