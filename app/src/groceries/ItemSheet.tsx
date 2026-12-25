import { type FormEvent, useState } from "react";
import {
  AMOUNT_MAX,
  type GroceryItem,
  type GroceryStore,
  ITEM_MAX,
} from "../../shared/groceries.ts";
import { SECTION_NAME, SECTIONS, type Section } from "../../shared/grocerySections.ts";
import { Sheet } from "../components/Sheet.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { changeGroceries } from "../lib/groceries.ts";
import type { Say } from "./say.ts";

/** Changes one thing on the list, or takes it off. */
export function ItemSheet({
  item,
  stores,
  say,
  onClose,
}: {
  item: GroceryItem;
  stores: GroceryStore[];
  say: Say;
  onClose: () => void;
}) {
  const [name, setName] = useState(item.name);
  const [amount, setAmount] = useState(item.amount);
  const [section, setSection] = useState(item.section);
  const [storeId, setStoreId] = useState(item.storeId);
  const [error, setError] = useState<string | null>(null);

  function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    try {
      // Only what somebody changed. The rest may have changed on another phone.
      changeGroceries([
        {
          kind: "edit",
          item: item.key,
          ...(name.trim() === item.name ? {} : { name: name.trim() }),
          ...(amount.trim() === item.amount ? {} : { amount: amount.trim() }),
          ...(section === item.section ? {} : { section }),
          ...(storeId === item.storeId ? {} : { storeId }),
        },
      ]);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  function remove() {
    changeGroceries([{ kind: "remove", item: item.key, rev: item.rev }]);
    say({
      text: `${item.name} is off the list.`,
      undo: [{ kind: "restore", item: item.key, was: item }],
    });
    onClose();
  }

  return (
    <Sheet title={item.name} onClose={onClose} side>
      <form className="form" onSubmit={save}>
        <div className="row">
          <label>
            What
            <input value={name} maxLength={ITEM_MAX} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            How much
            <input
              value={amount}
              maxLength={AMOUNT_MAX}
              placeholder="2 lb"
              onChange={(e) => setAmount(e.target.value)}
              data-first
            />
          </label>
        </div>
        <label>
          Where in the store
          <select value={section} onChange={(e) => setSection(e.target.value as Section)}>
            {SECTIONS.map((s) => (
              <option key={s} value={s}>
                {SECTION_NAME[s]}
              </option>
            ))}
          </select>
        </label>
        {stores.length > 0 && (
          <label>
            Which store
            <select
              value={storeId ?? ""}
              onChange={(e) => setStoreId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">Any store</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className="muted small">
          Cody remembers the section and the store for the next time you add this.
        </p>
        <ErrorNote error={error} />
        <div className="button-row">
          <button type="submit" className="primary" disabled={!name.trim()}>
            Save
          </button>
          <button type="button" className="secondary" onClick={remove}>
            Take it off the list
          </button>
        </div>
      </form>
    </Sheet>
  );
}
