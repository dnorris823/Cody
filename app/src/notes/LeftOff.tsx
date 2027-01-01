import { type FormEvent, useState } from "react";
import { NOTE_BODY_LIMIT, titleFrom } from "../../shared/notes.ts";
import type { Note } from "../../shared/types.ts";
import { Icon } from "../components/Icon.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { ErrorNote, timeAgo } from "../components/ui.tsx";
import { send } from "../lib/api.ts";
import { useDictation } from "../lib/dictation.ts";
import { useSession } from "../lib/session.tsx";
import { useSubmit } from "../lib/useSubmit.ts";
import type { useDo } from "../today/useDo.ts";
import { keptDraft } from "./draft.ts";
import "./notes.css";

export type Doing = Pick<ReturnType<typeof useDo>, "busy" | "change">;

/** What you were in the middle of, until you are back on it. */
export function LeftOffLines({ notes, doing }: { notes: readonly Note[]; doing: Doing }) {
  return notes.map((n) => {
    const end = (text: string) =>
      void doing.change({ method: "DELETE", path: `/notes/${n.id}`, text });
    return (
      <div key={n.id} className="note-wait left-off">
        <h3>Where you were</h3>
        <p>{n.body}</p>
        <div>
          <button
            type="button"
            className="secondary"
            disabled={doing.busy}
            onClick={() => end("Good. You're back on it.")}
          >
            Back on it
          </button>
          <button
            type="button"
            className="today-link"
            disabled={doing.busy}
            onClick={() => end(`Let go: "${titleFrom(n.body)}".`)}
          >
            Let it go
          </button>
          <small className="muted">{timeAgo(n.updatedAt)}</small>
        </div>
      </div>
    );
  });
}

/** One tap, a few words, and you can go. They wait at the top of Today. */
export function InterruptedButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="today-link interrupted" onClick={() => setOpen(true)}>
        I got interrupted
      </button>
      {open && <InterruptedSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function InterruptedSheet({ onClose }: { onClose: () => void }) {
  const { me } = useSession();
  const [words, setWords] = useState(() => keptDraft.read(me.id, "left"));
  const { error, busy, submit } = useSubmit();
  const change = (text: string) => {
    keptDraft.write(me.id, text, "left");
    setWords(text);
  };
  const dictation = useDictation(change);

  async function save(event?: FormEvent) {
    event?.preventDefault();
    const body = words.trim();
    if (!body || busy) return;
    dictation.stop();
    const ok = await submit(() => send("POST", "/notes", { own: true, body, leftOff: true }));
    if (!ok) return;
    change("");
    onClose();
  }

  return (
    <Sheet title="I got interrupted" onClose={onClose}>
      <form className="left-off-form" onSubmit={save}>
        <label htmlFor="left-off">What were you doing, and what's next?</label>
        <textarea
          id="left-off"
          className="plain-text"
          rows={3}
          maxLength={NOTE_BODY_LIMIT}
          value={words}
          placeholder={
            dictation.listening ? "Listening…" : "Halfway through the tax form. Next: page 3."
          }
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void save();
          }}
          data-first
        />
        <div className="note-capture-foot">
          <span className="muted small">It waits at the top of your Today. Only you see it.</span>
          {dictation.supported && (
            <button
              type="button"
              className={`ghost composer-icon${dictation.listening ? " listening" : ""}`}
              aria-pressed={dictation.listening}
              aria-label={dictation.listening ? "Stop voice typing" : "Voice typing"}
              onClick={() =>
                dictation.listening ? dictation.stop() : dictation.start(words.trim())
              }
            >
              <Icon name={dictation.listening ? "stop" : "mic"} size={20} />
            </button>
          )}
          <button type="submit" className="primary" disabled={busy || !words.trim()}>
            Save my place
          </button>
        </div>
        <ErrorNote error={error ?? dictation.error} />
      </form>
    </Sheet>
  );
}
