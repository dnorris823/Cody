import { useState } from "react";
import { notifyChanged, send } from "../lib/api.ts";

/** What came out of a note, and the history line that takes it back. */
export interface Made {
  count: number;
  undoId: number | null;
}

/** "Added 3 things from your note." with Undo. */
export function MadeLine({ made, onUndone }: { made: Made; onUndone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <p className="notes-gone" role="status">
      {error ?? `Added ${made.count === 1 ? "1 thing" : `${made.count} things`} from your note.`}
      {made.undoId !== null && !error && (
        <button
          type="button"
          className="today-link"
          onClick={async () => {
            try {
              await send("POST", `/history/${made.undoId}/undo`);
              notifyChanged();
              onUndone();
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          Undo
        </button>
      )}
    </p>
  );
}
