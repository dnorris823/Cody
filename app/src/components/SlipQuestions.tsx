// The question about each chore that keeps waiting (docs/redesign/PLAN.md). Its owner
// answers with one tap, and each answer is saved at once with its own undo.

import { useState } from "react";
import { addDays, weekday } from "../../shared/calendarDates.ts";
import type { ResetAsk } from "../../shared/reset.ts";
import type { SlipAnswer } from "../../shared/types.ts";
import { notifyChanged, send } from "../lib/api.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { ErrorNote } from "./ui.tsx";

const SATURDAY = 6;

const dayName = (ymd: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });

/** The coming Saturday, or the next one when today is a Saturday. */
const nextSaturday = (today: string) => addDays(today, ((SATURDAY - weekday(today) + 6) % 7) + 1);

interface Answered {
  ask: ResetAsk;
  text: string;
  undoId: number | null;
}

export function SlipQuestions({ asks }: { asks: readonly ResetAsk[] }) {
  // An answered one leaves the list from the server, so this page keeps it in place.
  const [answered, setAnswered] = useState<ReadonlyMap<number, Answered>>(new Map());
  const { me } = useSession();
  // Yours first, because those have something to tap.
  const open = asks
    .filter((a) => !answered.has(a.choreId))
    .sort((a, b) => Number(b.whoId === me.id) - Number(a.whoId === me.id));
  if (open.length + answered.size === 0) return null;

  const settle = (choreId: number, done: Answered | null) => {
    const next = new Map(answered);
    if (done) next.set(choreId, done);
    else next.delete(choreId);
    setAnswered(next);
    notifyChanged();
  };
  return (
    <ul className="slips">
      {[...answered.values()].map((done) => (
        <Settled
          key={done.ask.choreId}
          done={done}
          onUndone={() => settle(done.ask.choreId, null)}
        />
      ))}
      {open.map((ask) => (
        <Question key={ask.choreId} ask={ask} onDone={(done) => settle(ask.choreId, done)} />
      ))}
    </ul>
  );
}

/** Runs one save at a time, and keeps what went wrong. */
function useSave() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (save: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await save();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function Settled({ done, onUndone }: { done: Answered; onUndone: () => void }) {
  const { busy, error, run } = useSave();
  const undo = () =>
    run(async () => {
      await send("POST", `/history/${done.undoId}/undo`);
      onUndone();
    });
  return (
    <li className="slip" role="status">
      <strong>{done.ask.title}</strong>
      <p>
        {done.text}{" "}
        {done.undoId !== null && (
          <button type="button" className="ghost small" disabled={busy} onClick={() => void undo()}>
            Undo
          </button>
        )}
      </p>
      <ErrorNote error={error} />
    </li>
  );
}

function Question({ ask, onDone }: { ask: ResetAsk; onDone: (done: Answered) => void }) {
  const { me, users, userById } = useSession();
  const { busy, error, run } = useSave();
  const [day, setDay] = useState<string | null>(null);
  const owner = userById(ask.whoId);
  const mine = ask.whoId === null || ask.whoId === me.id;

  const answer = (kind: SlipAnswer, text: string, more: { dueOn?: string; toId?: number } = {}) =>
    void run(async () => {
      const path = `/chores/${ask.choreId}/slip`;
      const { undoId } = await send<{ undoId: number | null }>("POST", path, {
        answer: kind,
        ...more,
      });
      onDone({ ask, text, undoId });
    });

  return (
    <li className="slip">
      <strong>{ask.title}</strong>
      <p className="muted small">
        {ask.why === "slipped"
          ? "It waited three evenings, so it left the nightly list."
          : `It's been due since ${dayName(ask.since, { month: "long", day: "numeric" })} and never fit an evening.`}
        {!mine && ` This one is ${owner?.name ?? "someone else"}'s to answer.`}
      </p>
      {mine && (
        <div className="slip-answers">
          <button
            type="button"
            className="secondary small"
            disabled={busy}
            onClick={() => answer("keep", "Back on your evenings.")}
          >
            Keep it
          </button>
          {ask.lessOften !== null && (
            <button
              type="button"
              className="secondary small"
              disabled={busy}
              onClick={() => answer("less", `Every ${ask.lessOften} days from now on.`)}
            >
              Do it less often
            </button>
          )}
          {ask.task && (
            <button
              type="button"
              className="secondary small"
              disabled={busy}
              aria-expanded={day !== null}
              onClick={() => setDay(day === null ? nextSaturday(todayHere()) : null)}
            >
              Give it a day
            </button>
          )}
          {ask.whoId !== null &&
            users
              .filter((u) => u.id !== me.id)
              .map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="secondary small"
                  disabled={busy}
                  onClick={() => answer("ask", `${u.name} gets asked.`, { toId: u.id })}
                >
                  Ask {u.name}
                </button>
              ))}
          <button
            type="button"
            className="secondary small"
            disabled={busy}
            onClick={() => answer("drop", "Dropped. It's in History.")}
          >
            Drop it
          </button>
        </div>
      )}
      {day !== null && (
        <form
          className="slip-day"
          onSubmit={(e) => {
            e.preventDefault();
            const when = dayName(day, { weekday: "long", month: "long", day: "numeric" });
            answer("date", `Due by ${when}.`, { dueOn: day });
          }}
        >
          <label>
            Due by
            <input
              type="date"
              required
              min={todayHere()}
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
          <button type="submit" className="primary" disabled={busy || day === ""}>
            Save
          </button>
        </form>
      )}
      <ErrorNote error={error} />
    </li>
  );
}
