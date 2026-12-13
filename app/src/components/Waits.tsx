// What a chore or task waits for, and what it holds up (issue 200). Its details
// page lists both. Adding a wait, and moving the waiting tasks along with a new
// due day, open as sheets.

import { type ReactNode, useRef, useState } from "react";
import { Link } from "react-router";
import { byPlanOrder } from "../../shared/plans.ts";
import { dueLabel, isFinished, kindOf } from "../../shared/tasks.ts";
import type { Chore, WaitEnd } from "../../shared/types.ts";
import { type Move, movedTo, waitEndLabel } from "../../shared/waits.ts";
import { send } from "../lib/api.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { useSubmit } from "../lib/useSubmit.ts";
import { choreLink } from "./ChoreRow.tsx";
import { Icon } from "./Icon.tsx";
import { Sheet } from "./Sheet.tsx";
import { Card, Empty, ErrorNote } from "./ui.tsx";

/** "Sam, due Friday", "Nobody yet, due Friday". "Done" alone once nobody's task is done. */
function useEndDetail(): (end: WaitEnd) => string {
  const { userById } = useSession();
  return (end) => {
    const state = waitEndLabel(end, todayHere());
    const who = userById(end.effectiveAssigneeId)?.name;
    if (!who && end.done) return state;
    return `${who ?? "Nobody yet"}, ${state.charAt(0).toLowerCase()}${state.slice(1)}`;
  };
}

/** Both lists, one card each. They always show, so it is clear where a wait goes. */
export function Waits({ chore, chores }: { chore: Chore; chores: readonly Chore[] }) {
  const { error, busy, submit } = useSubmit();
  const [adding, setAdding] = useState(false);
  const detail = useEndDetail();
  const kind = kindOf(chore);

  return (
    <>
      <Card title="Waits for">
        {chore.waitsFor.length === 0 ? (
          <p className="muted small">
            Nothing. Add what has to be finished before this {kind} can start.
          </p>
        ) : (
          <ul className="detail-list wait-list">
            {chore.waitsFor.map((end) => (
              <WaitLine key={end.id} end={end} detail={detail(end)}>
                <button
                  type="button"
                  className="ghost icon-button"
                  aria-label={`Stop waiting for "${end.title}"`}
                  title="Stop waiting for this"
                  onClick={() =>
                    submit(() => send("DELETE", `/chores/${chore.id}/waits/${end.id}`))
                  }
                  disabled={busy}
                >
                  <Icon name="close" size={18} />
                </button>
              </WaitLine>
            ))}
          </ul>
        )}
        <ErrorNote error={error} />
        <button type="button" className="secondary" onClick={() => setAdding(true)} disabled={busy}>
          Add what it waits for
        </button>
      </Card>

      <Card title="Holds up">
        {chore.holdsUp.length === 0 ? (
          <p className="muted small">Nothing waits for this {kind}.</p>
        ) : (
          <ul className="detail-list wait-list">
            {chore.holdsUp.map((end) => (
              <WaitLine key={end.id} end={end} detail={detail(end)} />
            ))}
          </ul>
        )}
      </Card>

      {adding && <AddWait chore={chore} chores={chores} onClose={() => setAdding(false)} />}
    </>
  );
}

function WaitLine({
  end,
  detail,
  children,
}: {
  end: Pick<WaitEnd, "id" | "title" | "done">;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <li className={`detail-row${end.done ? " wait-done" : ""}`}>
      <div className="detail-label">
        {/* The next page is this same one with another chore, so it would stay scrolled. */}
        <Link
          to={choreLink(end.id)}
          className="detail-name row-link"
          onClick={() => window.scrollTo(0, 0)}
        >
          {end.title}
        </Link>
        <span className="muted small">{detail}</span>
      </div>
      {children}
    </li>
  );
}

/** Pick what has to finish first. It stays open, because there can be several. */
function AddWait({
  chore,
  chores,
  onClose,
}: {
  chore: Chore;
  chores: readonly Chore[];
  onClose: () => void;
}) {
  const { userById } = useSession();
  const { error, busy, submit } = useSubmit();
  const [search, setSearch] = useState("");
  const [added, setAdded] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const today = todayHere();
  const words = search.trim().toLowerCase();
  const inPlan = (c: Chore) => c.plan !== null && c.plan.id === chore.plan?.id;
  const choices = chores
    .filter(
      (c) =>
        c.id !== chore.id &&
        !isFinished(c) &&
        !chore.waitsFor.some((w) => w.id === c.id) &&
        c.title.toLowerCase().includes(words),
    )
    // The rest of its plan first, in date order, then everything else by name.
    .sort(
      (a, b) =>
        Number(inPlan(b)) - Number(inPlan(a)) ||
        (inPlan(a) ? byPlanOrder(a, b) : a.title.localeCompare(b.title)),
    );

  async function add(choice: Chore) {
    const ok = await submit(() =>
      send("POST", `/chores/${chore.id}/waits`, { waitsForId: choice.id }),
    );
    setAdded(ok ? choice.title : null);
    if (ok) setSearch("");
    // The list can be long, and what happened shows above it.
    top.current?.scrollIntoView({ block: "nearest" });
  }

  return (
    <Sheet title="What has to finish first?" onClose={onClose}>
      <div className="form" ref={top}>
        <label>
          Find a chore or task
          <input
            id="wait-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Part of its name"
          />
        </label>
        <ErrorNote error={error} />
        <p className="muted small" role="status">
          {added === null
            ? `"${chore.title}" stays off your lists until these are done.`
            : `Now it waits for "${added}". Add another, or close this.`}
        </p>
      </div>
      {choices.length === 0 ? (
        <Empty>{words ? "Nothing matches." : "There is nothing else to wait for."}</Empty>
      ) : (
        <ul className="detail-list wait-list">
          {choices.map((c) => (
            <li key={c.id} className="detail-row">
              <div className="detail-label">
                <span className="detail-name">{c.title}</span>
                <span className="muted small">
                  {[
                    userById(c.effectiveAssigneeId)?.name ?? "Nobody yet",
                    c.dueOn && dueLabel(c.dueOn, today).replace("Due", "due"),
                    c.plan?.title,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              </div>
              <button
                type="button"
                className="pill"
                aria-label={`Wait for "${c.title}"`}
                onClick={() => add(c)}
                disabled={busy}
              >
                Add
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

/**
 * "Move the 3 tasks waiting for this too?", before a new due day saves. Nothing
 * saves until the person picks, so closing it keeps the old day.
 */
export function MoveWaiting({
  moves,
  onPick,
  onClose,
}: {
  /** The tasks that would move. Never empty. */
  moves: readonly Move[];
  /** Saves the day, alone or with the rest. Resolves true once saved. */
  onPick: (moveWaiting: boolean) => Promise<boolean>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const today = todayHere();
  const one = moves.length === 1;

  async function pick(moveWaiting: boolean) {
    setBusy(true);
    const saved = await onPick(moveWaiting);
    setBusy(false);
    setFailed(!saved);
    if (saved) onClose();
  }

  return (
    <Sheet title="Move what waits for it?" onClose={onClose}>
      <p>Move the {one ? "task" : `${moves.length} tasks`} waiting for this too?</p>
      <ul className="detail-list wait-list">
        {moves.map((move) => (
          <li key={move.chore.id} className="detail-row">
            <div className="detail-label">
              <span className="detail-name">{move.chore.title}</span>
              <span className="muted small">
                {dueLabel(move.chore.dueOn ?? "", today)} now, then{" "}
                {dueLabel(movedTo(move) ?? "", today).replace("Due", "due")}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <ErrorNote error={failed ? "That didn't save. Try again." : null} />
      <div className="button-row">
        <button type="button" className="primary" onClick={() => pick(true)} disabled={busy}>
          {one ? "Move it too" : "Move them too"}
        </button>
        <button type="button" className="secondary" onClick={() => pick(false)} disabled={busy}>
          Only this one
        </button>
      </div>
    </Sheet>
  );
}
