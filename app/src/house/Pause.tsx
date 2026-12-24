import { useState } from "react";
import { addDays } from "../../shared/calendarDates.ts";
import {
  comesRound,
  type HousePause,
  isPauseOn,
  type PauseInput,
  pauseProblem,
  pauseWords,
} from "../../shared/pause.ts";
import type { Chore, Plan } from "../../shared/types.ts";
import { Sheet } from "../components/Sheet.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import "./pause.css";

/** The trip a pause is for. Its days are the first ones the sheet offers. */
type Trip = Pick<Plan, "id" | "title" | "eventOn" | "endsOn">;

export const usePause = () => useLoad(() => api<HousePause | null>("/pause"));

/** What the House and a trip's page say about going away, and the button that opens the sheet. */
export function GoingAway({ today, trip }: { today: string; trip?: Trip }) {
  const { userById } = useSession();
  const { data: pause } = usePause();
  const [open, setOpen] = useState(false);
  if (pause === undefined) return null;
  return (
    <div className="away">
      <p>
        {pause
          ? pauseWords(pause, today, (id) => userById(id)?.name ?? "Someone")
          : trip
            ? "Pause the house while you're gone, so nothing piles up."
            : "Pause the house for a trip. Nothing piles up while you're gone."}
      </p>
      <button type="button" className="secondary" onClick={() => setOpen(true)}>
        {pause ? "Change it" : trip ? "Choose what carries on" : "Pause the house"}
      </button>
      {open && (
        <PauseSheet today={today} pause={pause} trip={trip} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}

/** On Today, only while a pause is on. */
export function PausedLine({ today }: { today: string }) {
  const { userById } = useSession();
  const { data: pause } = usePause();
  const [open, setOpen] = useState(false);
  if (!pause || !isPauseOn(pause, today)) return null;
  return (
    <div className="today-line">
      <span>{pauseWords(pause, today, (id) => userById(id)?.name ?? "Someone")}</span>
      <button type="button" className="today-link" onClick={() => setOpen(true)}>
        Change
      </button>
      {open && <PauseSheet today={today} pause={pause} onClose={() => setOpen(false)} />}
    </div>
  );
}

function PauseSheet({
  today,
  pause,
  trip,
  onClose,
}: {
  today: string;
  pause: HousePause | null;
  trip?: Trip | undefined;
  onClose: () => void;
}) {
  const { data: chores, error } = useLoad(() => api<Chore[]>("/chores"));
  return (
    <Sheet title="Pause the house" onClose={onClose} side>
      <ErrorNote error={error} />
      {chores && (
        <PauseForm today={today} pause={pause} trip={trip} chores={chores} onClose={onClose} />
      )}
    </Sheet>
  );
}

function PauseForm({
  today,
  pause,
  trip,
  chores,
  onClose,
}: {
  today: string;
  pause: HousePause | null;
  trip?: Trip | undefined;
  chores: readonly Chore[];
  onClose: () => void;
}) {
  const { me, users } = useSession();
  const [startsOn, setStartsOn] = useState(pause?.startsOn ?? trip?.eventOn ?? today);
  const [endsOn, setEndsOn] = useState(pause?.endsOn ?? trip?.endsOn ?? addDays(today, 3));
  const [onlyMe, setOnlyMe] = useState(pause?.whoId === me.id);
  const stopped = new Set(pause?.stopped);
  const could = (c: Chore) =>
    // One that stands still already has the day it comes back, within a week of the pause.
    comesRound(c, stopped.has(c.id) && pause ? addDays(pause.endsOn, 7) : endsOn) &&
    (!onlyMe || c.effectiveAssigneeId === me.id);
  const [carry, setCarry] = useState<ReadonlySet<number>>(
    () => new Set(pause ? chores.filter((c) => !stopped.has(c.id)).map((c) => c.id) : []),
  );
  const { error, busy, submit } = useSubmit();
  const problem = pauseProblem(startsOn, endsOn, today);
  const rows = chores.filter(could).sort((a, b) => a.title.localeCompare(b.title));

  const toggle = (id: number) => {
    const next = new Set(carry);
    if (!next.delete(id)) next.add(id);
    setCarry(next);
  };
  const save = async (what: () => Promise<unknown>) => {
    if (!(await submit(what))) return;
    notifyChanged();
    onClose();
  };
  const body: PauseInput = {
    startsOn,
    endsOn,
    onlyMe,
    carryOn: [...carry],
    planId: pause?.planId ?? trip?.id ?? null,
  };

  return (
    <form
      className="pause"
      onSubmit={(e) => {
        e.preventDefault();
        void save(() =>
          pause ? send("PUT", `/pause/${pause.id}`, body) : send("POST", "/pause", body),
        );
      }}
    >
      {trip && !pause && <p className="muted">For {trip.title}</p>}
      <div className="pause-days">
        <label>
          From
          <input
            id="pause-from"
            type="date"
            required
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
          />
        </label>
        <label>
          To
          <input
            id="pause-to"
            type="date"
            required
            min={today}
            value={endsOn}
            onChange={(e) => setEndsOn(e.target.value)}
          />
        </label>
      </div>
      {users.length > 1 && (
        <div className="choices">
          {([false, true] as const).map((mine) => (
            <button
              key={String(mine)}
              type="button"
              aria-pressed={onlyMe === mine}
              onClick={() => setOnlyMe(mine)}
            >
              {mine ? "Only me" : users.length === 2 ? "Both of us" : "All of us"}
            </button>
          ))}
        </div>
      )}
      <fieldset>
        <legend>These carry on</legend>
        {rows.length === 0 && <p className="muted">No chore comes round in those days.</p>}
        {rows.map((c) => (
          <label key={c.id}>
            <input type="checkbox" checked={carry.has(c.id)} onChange={() => toggle(c.id)} />
            {c.title}
          </label>
        ))}
      </fieldset>
      <p className="muted small">
        Tick what somebody still does. Paused days never count as waiting. When you're back, chores
        return over a week and not all on one day. Tasks with a day keep their day.
      </p>
      <ErrorNote error={problem ?? error} />
      <div className="button-row">
        <button type="submit" className="primary" disabled={busy || problem !== null}>
          {pause ? "Save it" : "Pause it"}
        </button>
        {pause && (
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => void save(() => send("DELETE", `/pause/${pause.id}`))}
          >
            {isPauseOn(pause, today) ? "We're back" : "Don't pause"}
          </button>
        )}
      </div>
    </form>
  );
}
