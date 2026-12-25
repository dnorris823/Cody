import { type FormEvent, useState } from "react";
import { type GroceryStore, STORE_MAX } from "../../shared/groceries.ts";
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
  const [name, setName] = useState(store.name);
  const { error, busy, submit } = useSubmit();
  const changed = name.trim() !== "" && name.trim() !== store.name;
  const path = `/groceries/stores/${store.id}`;
  return (
    <li>
      <form
        className="gro-store"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) void submit(() => send("PATCH", path, { name: name.trim() }));
        }}
      >
        <input
          value={name}
          maxLength={STORE_MAX}
          aria-label={`Name of ${store.name}`}
          onChange={(e) => setName(e.target.value)}
        />
        {changed ? (
          <button type="submit" className="primary" disabled={busy}>
            Save
          </button>
        ) : (
          <button
            type="button"
            className="secondary"
            disabled={busy}
            aria-label={`Remove ${store.name}`}
            onClick={() => void submit(() => send("DELETE", path))}
          >
            Remove
          </button>
        )}
      </form>
      <ErrorNote error={error} />
    </li>
  );
}
