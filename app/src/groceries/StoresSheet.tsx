import { type FormEvent, useState } from "react";
import { type GroceryStore, STORE_MAX } from "../../shared/groceries.ts";
import { EditableTitle } from "../components/EditableTitle.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { send } from "../lib/api.ts";
import { useSubmit } from "../lib/useSubmit.ts";

/** The family's own stores. Each one gets a list of its own above the groceries. */
export function StoresSheet({ stores, onClose }: { stores: GroceryStore[]; onClose: () => void }) {
  const [name, setName] = useState("");
  const { error, busy, submit } = useSubmit();
  async function add(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    if (await submit(() => send("POST", "/groceries/stores", { name: name.trim() }))) setName("");
  }
  return (
    <Sheet title="Stores" onClose={onClose} side>
      <p className="muted">
        Give each store you go to a name. Then a big stock-up trip has a short list of its own.
        Everything else is for any store.
      </p>
      {stores.length > 0 && (
        <ul className="gro-stores">
          {stores.map((store) => (
            <StoreRow key={store.id} store={store} />
          ))}
        </ul>
      )}
      <form className="gro-store" onSubmit={add}>
        <input
          value={name}
          maxLength={STORE_MAX}
          placeholder="The big one by the highway"
          aria-label="Name of a new store"
          onChange={(e) => setName(e.target.value)}
          data-first
        />
        <button type="submit" className="primary" disabled={busy || !name.trim()}>
          Add
        </button>
      </form>
      <ErrorNote error={error} />
    </Sheet>
  );
}

function StoreRow({ store }: { store: GroceryStore }) {
  const { error, busy, submit } = useSubmit();
  const path = `/groceries/stores/${store.id}`;
  return (
    <li>
      <div className="gro-store">
        <EditableTitle
          as="span"
          title={store.name}
          rename={{ path, field: "name", max: STORE_MAX }}
        />
        <button
          type="button"
          className="secondary"
          disabled={busy}
          aria-label={`Remove ${store.name}`}
          onClick={() => void submit(() => send("DELETE", path))}
        >
          Remove
        </button>
      </div>
      <ErrorNote error={error} />
    </li>
  );
}
