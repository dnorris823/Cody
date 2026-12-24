// What says that Cody made something. In a list it is one quiet tag, and only until a
// person has checked it. On the thing's own page it is a line with the day and where,
// and it stays there for good.

import { guessLine, type Made, type MadeKind, madeWhere, needsCheck } from "../../shared/made.ts";
import { send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useSubmit } from "../lib/useSubmit.ts";
import { ErrorNote } from "./ui.tsx";

/** What the tag says, for a theme that writes a row its own way. */
export const MADE_TAG = "New from Cody";

export function MadeTag({ item }: { item: { made: Made | null } }) {
  return needsCheck(item) ? <span className="tag">{MADE_TAG}</span> : null;
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

/** "Made with Cody on December 23, 2026, when Alex told Cody about the house." */
export function MadeNote({
  kind,
  item,
}: {
  kind: MadeKind;
  item: { id: number; made: Made | null };
}) {
  const { userById } = useSession();
  const { error, busy, submit } = useSubmit();
  const { made } = item;
  if (!made) return null;
  const name = (id: number | null) => userById(id)?.name ?? "someone";
  const guess = guessLine(made.guessed);
  return (
    <div className="made-note">
      <p className="muted small">
        Made with Cody on {day(made.at)}, {madeWhere(made.from, name(made.byId))}.{" "}
        {made.checkedAt !== null
          ? `${name(made.checkedById)} checked it.`
          : `Nobody has checked it yet.${guess ? ` ${guess}` : ""}`}
      </p>
      {made.checkedAt === null && (
        <button
          type="button"
          className="secondary small"
          disabled={busy}
          onClick={() =>
            submit(() => send("POST", "/check/keep", { items: [{ kind, id: item.id }] }))
          }
        >
          Keep it as it is
        </button>
      )}
      <ErrorNote error={error} />
    </div>
  );
}
