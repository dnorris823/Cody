import { type FormEvent, useState } from "react";

/** A box to look a place up by name, and what it found. The town and the mountains use it. */
export function PlaceSearch<T>({
  label,
  nothing,
  find,
  nameOf,
  onPick,
  onCancel,
  busy: saving = false,
  start = null,
  least = 2,
}: {
  label: string;
  /** What to say when nothing has that name. */
  nothing: string;
  find: (text: string) => Promise<T[]>;
  nameOf: (one: T) => string;
  onPick: (one: T) => void;
  onCancel?: () => void;
  busy?: boolean;
  /** What to show before anybody has typed. */
  start?: T[] | null;
  /** The fewest letters worth looking for. */
  least?: number;
}) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<T[] | null>(null);
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = saving || looking;
  const search = async (event: FormEvent) => {
    event.preventDefault();
    setLooking(true);
    setProblem(null);
    try {
      setFound(await find(text));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    }
    setLooking(false);
  };
  const shown = found ?? (text ? null : start);
  return (
    <>
      <form className="look-town-find" onSubmit={search}>
        <input
          // biome-ignore lint/a11y/noAutofocus: the person just asked for this box
          autoFocus
          type="text"
          aria-label={label}
          placeholder={label}
          autoComplete="off"
          maxLength={80}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setFound(null);
          }}
        />
        <button type="submit" className="primary" disabled={busy || text.trim().length < least}>
          Find
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </form>
      {shown && (
        <ul className="look-town-list">
          {shown.map((one, n) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: two places can have the same name
            <li key={`${n} ${nameOf(one)}`}>
              <button type="button" disabled={busy} onClick={() => onPick(one)}>
                {nameOf(one)}
              </button>
            </li>
          ))}
          {shown.length === 0 && <li className="muted small">{nothing}</li>}
        </ul>
      )}
      {problem && (
        <p className="error small" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
