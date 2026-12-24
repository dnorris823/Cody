import type { ReactNode } from "react";
import { minutesFor } from "../../shared/load.ts";
import type { TonightWhy } from "../../shared/tonight.ts";
import type { Chore, TonightChore } from "../../shared/types.ts";
import { PointsChip } from "../components/PointsChip.tsx";
import { markDone } from "../components/WelcomeBack.tsx";
import { DoneMark, useJustDone } from "../themes/justDone.tsx";
import { useToday } from "./TodayContext.tsx";
import { dragProps } from "./useDrag.ts";
import { lasts, noteFor } from "./words.ts";

/**
 * One chore on the new first page: its check, its name, one quiet line when there is
 * something to say, and its minutes. The name opens the chore's card. A second tap on the
 * check takes back a tick from today.
 */
export function Row({
  chore,
  why,
  note: says,
  done = false,
  rest = false,
  minutes = true,
  later = false,
  action,
}: {
  chore: Chore;
  /** Why it is on the list. Left out on somebody else's list. */
  why?: TonightWhy;
  /** The quiet line, for a list with its own reasons. */
  note?: string;
  done?: boolean;
  /** It is under "The rest can wait". */
  rest?: boolean;
  minutes?: boolean;
  /** A round after the next one. Nobody can tick it yet. */
  later?: boolean;
  action?: ReactNode;
}) {
  const { evening, open, nameOf, busy, run, change } = useToday();
  const justDone = useJustDone(chore.id);
  const note =
    says ?? (why && !done ? noteFor(chore, why, { today: evening.date, nameOf, rest }) : "");
  const tick = () =>
    done
      ? change({ method: "DELETE", path: `/chores/${chore.id}/done` })
      : run(async () => {
          await markDone(chore.id);
          return null;
        });
  const state = `${done ? " done" : ""}${justDone ? " just-done" : ""}`;
  return (
    <li className={`chore slim${state}`}>
      <button
        type="button"
        className="check"
        onClick={() => void tick()}
        disabled={busy || later}
        aria-pressed={done}
        aria-label={done ? `"${chore.title}" isn't done after all` : `Mark "${chore.title}" done`}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12.5 9.5 17 19 7.5" />
        </svg>
      </button>
      <DoneMark show={justDone} />
      <button
        type="button"
        className="slim-name"
        onClick={() => open({ kind: "chore", id: chore.id })}
        {...(done || later ? {} : { ...dragProps(chore.id), "data-drag-name": chore.title })}
      >
        <span className="chore-title">{chore.title}</span>
        {note && <span className="slim-note">{note}</span>}
      </button>
      <span className="slim-side">
        {minutes && <span>{lasts(minutesFor(chore))}</span>}
        {/* On your own evening only, and only for somebody who has points on. */}
        {why && !done && <PointsChip chore={chore} />}
        {action}
      </span>
    </li>
  );
}

/** The chores a list names, in its order, without one that has gone meanwhile. */
export function rowsOf<T extends Pick<TonightChore, "choreId">>(
  chores: readonly Chore[],
  list: readonly T[],
): Array<{ item: T; chore: Chore }> {
  const byId = new Map(chores.map((c) => [c.id, c]));
  return list.flatMap((item) => {
    const chore = byId.get(item.choreId);
    return chore ? [{ item, chore }] : [];
  });
}
