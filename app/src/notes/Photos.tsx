import { useEffect, useState } from "react";
import { NOTE_PHOTOS_MAX } from "../../shared/notes.ts";
import type { Note, NotePhoto } from "../../shared/types.ts";
import { useUploads } from "../components/ChatFiles.tsx";
import { Icon } from "../components/Icon.tsx";
import { CodyButton, ErrorNote } from "../components/ui.tsx";
import { notifyChanged, send } from "../lib/api.ts";
import { pictureUrl } from "../lib/attachments.ts";
import { openChat, useCodyButtons } from "../lib/openChat.ts";

/** A button that picks photos or takes one. On a phone it offers both. */
export function PhotoButton({
  onPick,
  label,
  disabled,
}: {
  onPick: (files: File[]) => void;
  /** Left out, it is only the icon. */
  label?: string;
  disabled?: boolean;
}) {
  const open = (e: React.MouseEvent<HTMLButtonElement>) =>
    (e.currentTarget.nextElementSibling as HTMLInputElement).click();
  return (
    <>
      <button
        type="button"
        className={label ? "secondary" : "ghost composer-icon"}
        aria-label={label ?? "Add a photo"}
        disabled={disabled}
        onClick={open}
      >
        <Icon name="camera" size={20} />
        {label && ` ${label}`}
      </button>
      <input
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files ?? []);
          e.currentTarget.value = "";
          if (files.length > 0) onPick(files);
        }}
      />
    </>
  );
}

/** A picture that only the people who may read the note can load. */
function Picture({ noteId, photo, large }: { noteId: number; photo: NotePhoto; large: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let made: string | null = null;
    let stale = false;
    pictureUrl(`/notes/${noteId}/photos/${photo.id}`)
      .then((u) => {
        made = u;
        if (stale) URL.revokeObjectURL(u);
        else setUrl(u);
      })
      .catch(() => !stale && setFailed(true));
    return () => {
      stale = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [noteId, photo.id]);
  if (failed) return <span className="muted small">The photo didn't load.</span>;
  if (!url) return <span className="note-photo-wait" />;
  return <img src={url} alt={photo.words?.slice(0, 200) || "In this note"} data-large={large} />;
}

/** The photos of an open note. */
export function Photos({
  note,
  mine,
  text,
  before,
  onCopy,
  onChat,
}: {
  note: Note;
  mine: boolean;
  /** What the note says now. */
  text: string;
  /** Saves what was typed first. */
  before: () => Promise<boolean>;
  /** Puts words at the end of the note. */
  onCopy: (words: string) => void;
  onChat: () => void;
}) {
  const uploads = useUploads();
  const where = useCodyButtons();
  const [large, setLarge] = useState<number | null>(null);
  const [reading, setReading] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const room = NOTE_PHOTOS_MAX - note.photos.length;

  async function run(action: () => Promise<unknown>) {
    setProblem(null);
    try {
      await action();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      notifyChanged();
    }
  }

  // They go into the note as soon as they are all here.
  const { ids, uploading, clear, failed } = uploads;
  const ready = ids.length > 0 && !uploading && !failed && !saving;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the uploads are done
  useEffect(() => {
    if (!ready) return;
    setSaving(true);
    void run(() => send("POST", `/notes/${note.id}/photos`, { pictureIds: ids })).finally(() => {
      clear();
      setSaving(false);
    });
  }, [ready]);

  async function read(photo: NotePhoto) {
    if (!(await before())) return;
    if (where === "chat") {
      onChat();
      openChat({
        text: `What does the photo in my note "${note.title}" say?`,
        send: true,
        noteId: note.id,
      });
      return;
    }
    setReading(photo.id);
    await run(async () => {
      const { problem } = await send<{ problem: string | null }>(
        "POST",
        `/notes/${note.id}/photos/${photo.id}/read`,
      );
      setProblem(problem);
    });
    setReading(null);
  }

  if (note.photos.length === 0 && !mine) return null;
  return (
    <section className="note-photos">
      {note.photos.map((photo) => (
        <figure key={photo.id}>
          <button
            type="button"
            className="note-photo"
            aria-label={large === photo.id ? "Make the photo smaller" : "Make the photo bigger"}
            onClick={() => setLarge(large === photo.id ? null : photo.id)}
          >
            <Picture noteId={note.id} photo={photo} large={large === photo.id} />
          </button>
          <figcaption>
            {photo.words && <p>{photo.words}</p>}
            {mine && (
              <div>
                {photo.words && !text.includes(photo.words) && (
                  <button
                    type="button"
                    className="today-link"
                    onClick={() => onCopy(photo.words ?? "")}
                  >
                    Copy into the note
                  </button>
                )}
                {!photo.words && (
                  <CodyButton
                    kind="small"
                    label="Read it"
                    disabled={reading !== null}
                    onClick={() => void read(photo)}
                  >
                    {reading === photo.id ? "Reading…" : "Read it"}
                  </CodyButton>
                )}
                <button
                  type="button"
                  className="today-link"
                  disabled={reading === photo.id}
                  onClick={() =>
                    void run(() => send("DELETE", `/notes/${note.id}/photos/${photo.id}`))
                  }
                >
                  Remove
                </button>
              </div>
            )}
          </figcaption>
        </figure>
      ))}
      {mine && room > 0 && (
        <div>
          <PhotoButton
            label={uploading || saving ? "Adding…" : "Add a photo"}
            disabled={uploading || saving}
            onPick={(files) => void uploads.add(files.slice(0, room))}
          />
        </div>
      )}
      <ErrorNote
        error={problem ?? uploads.error ?? uploads.items.find((u) => u.error)?.error ?? null}
      />
    </section>
  );
}
