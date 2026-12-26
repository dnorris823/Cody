import { type FormEvent, useRef, useState } from "react";
import {
  type GroceryStore,
  groceryWord,
  isOpen,
  type NewOp,
  named,
  suggestions,
  takeBackAdds,
} from "../../shared/groceries.ts";
import { readGroceries } from "../../shared/readGroceries.ts";
import { Icon } from "../components/Icon.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { changeGroceries, type Groceries } from "../lib/groceries.ts";
import type { Say } from "./say.ts";

/**
 * The box at the top of the list. It takes several things at once and stays ready for the
 * next one. What the family bought before shows while somebody types.
 */
export function AddGroceries({
  groceries: { items, stores, past },
  store,
  say,
  onAdd,
}: {
  groceries: Groceries;
  /** The store that is picked above the list. What somebody adds is for that one. */
  store: GroceryStore | null;
  say: Say;
  /** Hears what went on the list, where the list itself isn't on the page. */
  onAdd?: (names: string[], undo: NewOp[]) => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);

  // Only the last thing in the line is still being typed.
  const at = Math.max(text.lastIndexOf(",") + 1, lastAnd(text));
  const found = suggestions(past, items, text.slice(at));

  function add(line: string) {
    const read = readGroceries(
      line,
      stores,
      past.map((p) => p.name),
    );
    if (read.length === 0) return;
    const there = new Set(items.filter(isOpen).map((i) => groceryWord(i.name)));
    try {
      const adds = changeGroceries(
        read.map((item) => ({
          kind: "add",
          name: item.name,
          amount: item.amount,
          storeId: item.storeId ?? store?.id ?? null,
          section: null,
        })),
      );
      const twice = read.filter((i) => there.has(groceryWord(i.name))).map((i) => i.name);
      say(
        twice.length > 0
          ? {
              text: `On the list already: ${named(twice)}.`,
              undo: takeBackAdds(adds, items),
            }
          : null,
      );
      onAdd?.(
        read.map((i) => i.name),
        takeBackAdds(adds, items),
      );
      setText("");
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    box.current?.focus();
  }

  return (
    <form
      className="gro-add"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        add(text);
      }}
    >
      <div className="gro-box">
        <input
          ref={box}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={store ? `Add for ${store.name}` : "Milk, eggs and 2 lb chicken"}
          aria-label={store ? `Add groceries for ${store.name}` : "Add groceries"}
          enterKeyHint="done"
          autoComplete="off"
          maxLength={1000}
        />
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="Add"
          // The box keeps the focus, so the phone's keyboard stays up.
          onPointerDown={(e) => e.preventDefault()}
        >
          <Icon name="plus" />
        </button>
      </div>
      {found.length > 0 && (
        <div className="gro-chips">
          {found.map((p) => (
            <button
              key={p.word}
              type="button"
              className="gro-chip"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => add(`${text.slice(0, at)} ${p.name}`)}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      <ErrorNote error={error} />
    </form>
  );
}

/** Where the words after the last "and" start. */
function lastAnd(text: string): number {
  const all = [...text.matchAll(/\s(?:and|&)\s+/gi)];
  const last = all.at(-1);
  return last ? last.index + last[0].length : 0;
}
