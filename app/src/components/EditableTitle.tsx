// The name of one thing, and the way to change it. A tap on the name or on the pencil turns it
// into a text field in the same place. Every page and sheet about one thing uses this, so
// there is one way to rename anything.

import { type FocusEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { notifyChanged, onChanged, send, sendUndoable } from "../lib/api.ts";
import { nameSaved, newName, trackName } from "../lib/naming.ts";
import { Icon } from "./Icon.tsx";

/** Where a name is saved. Without one there is no pencil. */
export interface Rename {
  /** The thing's own address in the API, such as /chores/12. It gets a PATCH. */
  path: string;
  field: "title" | "name";
  /** The longest name it takes. */
  max?: number;
}

/** Says "Renamed." in the page's own place for that, and lets the rest of Cody know. */
export type OnRenamed = (undoId: number | null) => Promise<unknown>;

export interface EditableTitleProps {
  as?: "h1" | "h2" | "span";
  id?: string;
  className?: string;
  title: string;
  rename: Rename;
  /** Left out, the line with Undo shows under the name. */
  onRenamed?: OnRenamed | undefined;
}

/**
 * Once the mouse or the finger is up. Leaving the field saves, and the page may move when it
 * has. A page that moves between down and up loses the tap.
 */
const released = () =>
  new Promise<void>((done) => {
    if (!document.querySelector(":active")) return done();
    window.addEventListener("mouseup", () => setTimeout(done), { once: true });
    setTimeout(done, 500);
  });

export function EditableTitle({
  as: Tag = "h1",
  id,
  className,
  title,
  rename: { path, field, max = 200 },
  onRenamed,
}: EditableTitleProps) {
  const whyId = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const pencil = useRef<HTMLButtonElement>(null);
  // What is typed. Null while the name is only shown.
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; undoId: number | null } | null>(null);
  // The new name, until the page has loaded it.
  const [renamed, setRenamed] = useState<string | null>(null);
  // Leaving the field doesn't try the same words twice.
  const refused = useRef<string | null>(null);
  const shown = renamed ?? title;

  // biome-ignore lint/correctness/useExhaustiveDependencies: when the page has a newer name
  useEffect(() => setRenamed(null), [title]);
  // Any other change may be newer than this one, and undo takes back only the newest.
  useEffect(
    () =>
      onChanged(() => {
        setRenamed(null);
        setSaid(null);
      }),
    [],
  );

  function open() {
    if (draft !== null) return;
    refused.current = null;
    // An iPhone shows its keyboard only for a focus that is part of the tap.
    flushSync(() => {
      setDraft(shown);
      setError(null);
      setSaid(null);
    });
    box.current?.focus();
    box.current?.select();
  }

  /** Shows the name again. The focus goes to the pencil if it was in here. */
  function close(set?: () => void) {
    const here = box.current?.closest(".title-edit")?.contains(document.activeElement);
    flushSync(() => {
      setDraft(null);
      setError(null);
      set?.();
    });
    if (here) pencil.current?.focus({ preventScroll: true });
  }

  async function save(name: string): Promise<boolean> {
    setBusy(true);
    try {
      await released();
      const { undoId } = await sendUndoable("PATCH", path, { [field]: name });
      if (onRenamed) await onRenamed(undoId);
      else notifyChanged();
      close(() => {
        setRenamed(name);
        if (!onRenamed) setSaid({ text: "Renamed.", undoId });
      });
      return true;
    } catch (e) {
      refused.current = draft;
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function done() {
    if (draft === null || busy) return;
    const name = newName(draft, shown);
    if (name === null) close();
    else trackName(save(name));
  }

  function onBlur(e: FocusEvent<HTMLDivElement>) {
    // Another app or another window has the focus. The field is still the one in use here.
    if (document.activeElement === e.target) return;
    if (e.currentTarget.contains(e.relatedTarget)) return;
    if (refused.current !== draft) done();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      done();
    } else if (e.key === "Escape") {
      // It puts the name back, and leaves the sheet around it open.
      e.preventDefault();
      e.stopPropagation();
      if (!busy) close();
    }
  }

  async function undo() {
    if (!said?.undoId || !(await nameSaved())) return;
    setBusy(true);
    let text = "The old name is back.";
    try {
      await send("POST", `/history/${said.undoId}/undo`);
      notifyChanged();
    } catch (e) {
      text = e instanceof Error ? e.message : String(e);
    }
    setBusy(false);
    setSaid({ text, undoId: null });
    pencil.current?.focus({ preventScroll: true });
  }

  const editing = draft !== null;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears that the focus left
    <div className="title-edit" onBlur={onBlur}>
      <div className={editing ? "title-line open" : "title-line"}>
        {/* The pencil does the same, for a keyboard and a screen reader. */}
        <Tag id={id} className={className} onClick={open}>
          {editing ? (
            <>
              {/* The same words behind the field make it as big as the name. */}
              <span className="title-size" aria-hidden="true">
                {`${draft}\u200b`}
              </span>
              <textarea
                ref={box}
                className="title-box"
                aria-label="Name"
                aria-invalid={error !== null}
                aria-describedby={error === null ? undefined : whyId}
                rows={1}
                enterKeyHint="done"
                maxLength={max}
                value={draft}
                readOnly={busy}
                onChange={(e) => setDraft(e.target.value.replace(/[\r\n]+/g, " "))}
                onKeyDown={onKeyDown}
              />
            </>
          ) : (
            shown
          )}
        </Tag>
        <button
          ref={pencil}
          type="button"
          className="ghost icon-button title-pencil"
          aria-label={`Rename ${shown}`}
          onClick={open}
        >
          <Icon name="pencil" size={18} />
        </button>
      </div>
      {editing && error !== null && (
        <div className="title-said">
          <span id={whyId} className="error" role="alert">
            {error}
          </span>
          <button type="button" className="secondary small" disabled={busy} onClick={done}>
            Try again
          </button>
          <button type="button" className="secondary small" disabled={busy} onClick={() => close()}>
            Put it back
          </button>
        </div>
      )}
      <div role="status">
        {said && (
          <div className="title-said">
            <span>{said.text}</span>
            {said.undoId !== null && (
              <button
                type="button"
                className="secondary small"
                disabled={busy}
                onClick={() => void undo()}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
