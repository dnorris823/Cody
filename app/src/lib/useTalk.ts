import { useEffect, useRef, useState } from "react";
import type { QuestionsStep, TalkEvent } from "../../shared/talk.ts";
import type { ChatChoice } from "../../shared/types.ts";
import { useWakeLock } from "./listening.ts";
import { useSession } from "./session.tsx";
import { stream } from "./stream.ts";
import { backToTalk, type TalkSession, type TalkStore } from "./talkSession.ts";

/** What Cody is doing, for each tool it uses. */
const DOING: Record<string, string> = {
  list_chores: "Looking at the chores…",
  list_areas: "Looking at the chores…",
  list_plans: "Looking at the plans…",
  list_note_titles: "Looking at the notes…",
  read_calendar: "Checking the calendar…",
  find_events: "Checking the calendar…",
};

/**
 * A long talk with Cody, from the first word to its answer. It keeps the session in
 * this browser, sends it, and moves it on to Cody's questions or to `done`, which
 * says what the answer changes in the session. The Sunday reset and Tell Cody are
 * both this, and their pages only draw it.
 */
export function useTalk<S extends TalkSession, Answer extends { kind: string; heard: string[] }>({
  store,
  path,
  usual,
  done,
}: {
  store: TalkStore<S>;
  /** Where a step goes, such as "/reset/step". */
  path: string;
  /** The model and thinking to use when nobody picked one. */
  usual: ChatChoice | null;
  done: (answer: Answer) => Partial<S>;
}) {
  const { me } = useSession();
  const [session, setSession] = useState<S>(() => store.read(me.id) ?? store.fresh(me.id));
  const [doing, setDoing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useRef<AbortController | null>(null);
  // Cody reads for half a minute or more. A phone that sleeps would drop the answer.
  // People reading a question together need the screen on too.
  useWakeLock(doing !== null || session.step === "questions");

  // Leaving the page stops the run, so it stops costing money.
  useEffect(() => () => run.current?.abort(), []);

  // Keep every change, so a reload comes back to the same place.
  const change = (patch: Partial<S>) =>
    setSession((current) => {
      const next = { ...current, ...patch };
      store.write(next);
      return next;
    });

  /** Forget everything they said and start with nothing. */
  function clear() {
    run.current?.abort();
    store.clear();
    setSession(store.fresh(me.id));
    setError(null);
  }

  const choice = session.choice ?? usual;

  /** Send everything so far to Cody, and move on to its questions or its answer. */
  async function ask(talk = session.talk) {
    const now = { ...session, talk };
    change({ talk } as Partial<S>);
    const abort = new AbortController();
    run.current = abort;
    setError(null);
    setDoing("Cody is reading what you said…");
    const body = {
      talk,
      answers: now.questions.map(({ question, answer }) => ({ question, answer: answer ?? null })),
      round: now.round,
      ...choice,
    };
    let answered = false;
    for await (const event of stream<TalkEvent<QuestionsStep | Answer>>(path, body, abort.signal)) {
      if (event.type === "tool") setDoing(DOING[event.name] ?? "Cody is thinking…");
      if (event.type === "waiting") setDoing("Cody is thinking it through…");
      if (event.type === "error") {
        answered = true;
        setError(event.error);
      }
      if (event.type === "step") {
        answered = true;
        const { step } = event;
        const next: Partial<TalkSession> | Partial<S> =
          step.kind === "questions"
            ? {
                step: "questions",
                from: now.questions.length,
                questions: [...now.questions, ...(step as QuestionsStep).questions],
                round: now.round + 1,
              }
            : done(step as Answer);
        change({ ...next, heard: step.heard } as Partial<S>);
        window.scrollTo({ top: 0 });
      }
    }
    if (run.current !== abort) return;
    run.current = null;
    setDoing(null);
    if (!answered && !abort.signal.aborted) setError("Cody stopped before it finished. Try again.");
  }

  function stop() {
    run.current?.abort();
    run.current = null;
    setDoing(null);
  }

  function back() {
    setError(null);
    change(backToTalk(session) as Partial<S>);
  }

  return { session, change, choice, doing, error, setError, ask, stop, back, clear };
}
