// Handoffs (issue 177): asking someone to take one chore for one round, and
// answering. The Family page lists every open one. The Summary page shows
// only the asks waiting on you, so nobody misses one without notifications.

import { type FormEvent, type ReactNode, useState } from "react";
import { isFinished, isTask } from "../../shared/tasks.ts";
import type { Chore, Handoff, User } from "../../shared/types.ts";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { Sheet } from "./Sheet.tsx";
import { Card, Empty, ErrorNote, timeAgo } from "./ui.tsx";

/** A chore row's tag for its open handoff, from the viewer's side. Null when it has none. */
export function handoffTag(
  chore: Pick<Chore, "handoff">,
  meId: number,
  userById: (id: number | null) => User | undefined,
): string | null {
  const h = chore.handoff;
  if (!h) return null;
  const to = userById(h.toId)?.name ?? "Someone";
  const from = userById(h.fromId)?.name ?? "someone";
  if (h.state === "asked") return h.toId === meId ? `${from} asks for a hand` : `Asked ${to}`;
  return h.toId === meId ? `Covering for ${from}` : `${to} has it this time`;
}

/**
 * Every open handoff that involves the signed-in person, with its buttons, in
 * a card. Nothing at all when there are none, so the split leads the page.
 */
export function OpenHandoffs() {
  const { data, error } = useLoad(() => api<Handoff[]>("/handoffs"));
  if (error) return <ErrorNote error={error} />;
  if (!data || data.length === 0) return null;
  return (
    <Card title="Handoffs">
      <ul className="rows">
        {data.map((h) => (
          <HandoffRow key={h.id} handoff={h} />
        ))}
      </ul>
    </Card>
  );
}

/** Asks waiting on the signed-in person, in a card. Nothing at all when there are none. */
export function AsksForMe() {
  const { me } = useSession();
  const { data } = useLoad(() => api<Handoff[]>("/handoffs"));
  const mine = data?.filter((h) => h.state === "asked" && h.toId === me.id) ?? [];
  if (mine.length === 0) return null;
  return (
    <Card title="Can you take these?">
      <ul className="rows">
        {mine.map((h) => (
          <HandoffRow key={h.id} handoff={h} />
        ))}
      </ul>
    </Card>
  );
}

function HandoffRow({ handoff: h }: { handoff: Handoff }) {
  const { me, userById } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const from = userById(h.fromId);
  const to = userById(h.toId);
  const toMe = h.toId === me.id;

  async function run(step: string) {
    setBusy(true);
    setError(null);
    try {
      await send("POST", `/handoffs/${h.id}/${step}`);
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const button = (step: string, label: string, primary = false) => (
    <button
      type="button"
      className={primary ? "pill on" : "pill"}
      disabled={busy}
      onClick={() => run(step)}
    >
      {label}
    </button>
  );

  let line: string;
  let buttons: ReactNode = null;
  if (h.state === "asked" && toMe) {
    line = `${from?.name ?? "Someone"} asks if you can take it this time`;
    buttons = (
      <>
        {button("accept", "Take it", true)}
        {button("decline", "Not this time")}
      </>
    );
  } else if (h.state === "asked") {
    line = `Waiting on ${to?.name ?? "them"}`;
    buttons = button("cancel", "Cancel");
  } else if (toMe) {
    line = `You're covering it for ${from?.name ?? "them"} this round`;
    buttons = button("give-back", "Give it back");
  } else {
    line = `${to?.name ?? "They"} took it this round`;
  }

  return (
    <li className="handoff">
      <div className="handoff-main">
        <span className="handoff-title">{h.choreTitle}</span>
        <span>{line}</span>
        <span className="muted small">
          Asked <time dateTime={h.askedAt}>{timeAgo(h.askedAt)}</time>
        </span>
        {error && <span className="error small">{error}</span>}
      </div>
      {buttons && <div className="handoff-actions">{buttons}</div>}
    </li>
  );
}

/** The button that opens the ask sheet. */
export function AskForHand() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="pill on" onClick={() => setOpen(true)}>
        Ask for a hand
      </button>
      {open && <AskSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function AskSheet({ onClose }: { onClose: () => void }) {
  const { me, users } = useSession();
  const { data: chores, error: loadError } = useLoad(() => api<Chore[]>("/chores"));
  const others = users.filter((u) => u.id !== me.id);
  // Yours, with nothing open on it. Due ones first, since those are tonight's.
  const mine = (chores ?? [])
    .filter((c) => c.effectiveAssigneeId === me.id && c.handoff === null && !isFinished(c))
    .sort((a, b) => Number(b.due) - Number(a.due) || a.title.localeCompare(b.title));
  const [choreId, setChoreId] = useState<number | null>(null);
  const [toId, setToId] = useState<number | null>(
    others.length === 1 ? (others[0]?.id ?? null) : null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picked = choreId ?? mine[0]?.id ?? null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (picked === null || toId === null) return;
    setBusy(true);
    setError(null);
    try {
      await send("POST", `/chores/${picked}/handoff`, { toId });
      notifyChanged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Ask for a hand" onClose={onClose}>
      <ErrorNote error={loadError} />
      {chores && mine.length === 0 ? (
        <Empty>Nothing on your list to hand over.</Empty>
      ) : (
        <form className="form" onSubmit={submit}>
          <label>
            Which chore or task
            <select
              value={picked ?? ""}
              onChange={(e) => setChoreId(Number(e.target.value))}
              disabled={busy}
            >
              {mine.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                  {c.due
                    ? ""
                    : c.waiting
                      ? " (waiting)"
                      : isTask(c)
                        ? " (doesn't show yet)"
                        : " (not due yet)"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Who to ask
            <select
              value={toId ?? ""}
              onChange={(e) => setToId(e.target.value === "" ? null : Number(e.target.value))}
              disabled={busy}
              required
            >
              {others.length !== 1 && <option value="">Pick someone</option>}
              {others.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <p className="muted small">
            They can say yes or no. If they say yes, it's theirs until it's done, then it comes back
            to you.
          </p>
          <ErrorNote error={error} />
          <button
            type="submit"
            className="primary"
            disabled={busy || picked === null || toId === null}
          >
            Ask
          </button>
        </form>
      )}
    </Sheet>
  );
}
