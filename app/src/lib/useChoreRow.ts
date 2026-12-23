import { useState } from "react";
import type { BestTime, Chore, ChoreSession } from "../../shared/types.ts";
import { markDone } from "../components/WelcomeBack.tsx";
import { useJustDone } from "../themes/justDone.tsx";
import { notifyChanged, send } from "./api.ts";
import { useSession } from "./session.tsx";
import { useMyBests, useOpenSessions } from "./sessions.ts";

export interface ChoreRowState {
  busy: boolean;
  error: string | null;
  /** True for a moment after it is marked done on this device. */
  justDone: boolean;
  /** My open session on it, when I am on it now. */
  mine: ChoreSession | undefined;
  /** Everyone else's. */
  others: ChoreSession[];
  best: BestTime | undefined;
  done: () => Promise<void>;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  /** Run a save of your own with the same busy and error handling. */
  run: (action: () => Promise<unknown>) => Promise<void>;
}

/** What a row for one chore knows and does. The app's row and a theme's own row share it. */
export function useChoreRow(chore: Chore): ChoreRowState {
  const { me } = useSession();
  const { data: sessions } = useOpenSessions();
  const { data: bests } = useMyBests();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const justDone = useJustDone(chore.id);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const onChore = (sessions ?? []).filter((s) => s.choreId === chore.id);
  const mine = onChore.find((s) => s.userId === me.id);
  return {
    busy,
    error,
    justDone,
    mine,
    others: onChore.filter((s) => s.userId !== me.id),
    best: bests?.find((b) => b.choreId === chore.id),
    done: () => run(() => markDone(chore.id)),
    start: () => run(() => send("POST", `/chores/${chore.id}/start`)),
    stop: async () => {
      if (mine) await run(() => send("POST", `/sessions/${mine.id}/stop`));
    },
    run,
  };
}
