import { useState } from "react";
import { CHORE_DESCRIPTION_MAX } from "../../shared/types.ts";

/** The box for a chore's description, in every form that makes one. */
export function DescriptionBox({
  id,
  value,
  onChange,
  rows = 2,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
}) {
  return (
    <textarea
      id={id}
      className="plain-text description-box"
      aria-label="Description"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Description: how, where, links"
      rows={rows}
      maxLength={CHORE_DESCRIPTION_MAX}
    />
  );
}

const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/;

/** The words as they were typed. An address in them is a link, and nothing else is. */
export function DescriptionText({ text }: { text: string }) {
  return (
    <p className="description">
      {text.split(LINK).map((part, i) =>
        i % 2 === 1 ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the parts never move
          <a key={i} href={part} target="_blank" rel="noopener noreferrer">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  );
}

/** A chore's description, and a button to write it or change it. */
export function Description({
  id,
  text,
  busy,
  onSave,
}: {
  id: string;
  text: string | null;
  busy: boolean;
  /** Resolves true once saved. On false what was typed stays. */
  onSave: (text: string | null) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null) {
    return (
      <>
        {text && <DescriptionText text={text} />}
        <button
          type="button"
          className="today-link"
          disabled={busy}
          onClick={() => setDraft(text ?? "")}
        >
          {text ? "Change the description" : "Add a description"}
        </button>
      </>
    );
  }
  return (
    <form
      className="description-edit"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await onSave(draft.trim() || null)) setDraft(null);
      }}
    >
      <DescriptionBox id={id} value={draft} onChange={setDraft} rows={5} />
      <div className="row">
        <button type="submit" className="primary" disabled={busy}>
          Save
        </button>
        <button type="button" className="secondary" onClick={() => setDraft(null)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
