import type { Chore } from "../../shared/types.ts";
import { isTight, waitingLabel } from "../../shared/waits.ts";

/** "Waiting for Pick the dates", and "Tight" for a plan's task with no days to spare. */
export function WaitTags({ chore }: { chore: Chore }) {
  const waiting = waitingLabel(chore);
  return (
    <>
      {waiting && <span className="tag">{waiting}</span>}
      {isTight(chore) && (
        <span className="tag" title="Something before it ran late, and it can't move any later">
          Tight
        </span>
      )}
    </>
  );
}
