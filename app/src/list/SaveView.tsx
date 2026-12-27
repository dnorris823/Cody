import { type FormEvent, useState } from "react";
import { type ListFilters, type ListView, VIEW_NAME_MAX } from "../../shared/listView.ts";
import { Sheet } from "../components/Sheet.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useSubmit } from "../lib/useSubmit.ts";

/** Names a view and keeps it, for one person or for everyone. */
export function SaveView({
  filters,
  onClose,
  onSaved,
}: {
  filters: Partial<ListFilters>;
  onClose: () => void;
  onSaved: (view: ListView) => void;
}) {
  const { users } = useSession();
  const [name, setName] = useState("");
  const [forAll, setForAll] = useState(false);
  const { error, busy, submit } = useSubmit();

  async function save(event: FormEvent) {
    event.preventDefault();
    await submit(async () => {
      onSaved(await send<ListView>("POST", "/views", { name, filters, forAll }));
    });
  }

  return (
    <Sheet title="Save as a view" onClose={onClose} side>
      <form className="form" onSubmit={save}>
        <label>
          Name
          <input
            id="view-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Quick ones outside"
            required
            maxLength={VIEW_NAME_MAX}
          />
        </label>
        {users.length > 1 && (
          <div className="choices">
            <button
              type="button"
              className="secondary"
              aria-pressed={!forAll}
              onClick={() => setForAll(false)}
            >
              Only for me
            </button>
            <button
              type="button"
              className="secondary"
              aria-pressed={forAll}
              onClick={() => setForAll(true)}
            >
              {users.length === 2 ? "For both of us" : "For everyone"}
            </button>
          </div>
        )}
        <ErrorNote error={error} />
        <button type="submit" className="primary" disabled={busy}>
          Save it
        </button>
      </form>
    </Sheet>
  );
}
