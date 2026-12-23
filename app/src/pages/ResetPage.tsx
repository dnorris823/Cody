// The Sunday reset (issue 110). Two people talk the week through with the phone on
// the table. Cody asks about the gaps, then shows every change it proposes, and
// nothing is saved before they approve it.
//
// The whole session is in `resetSession.ts`, in this browser. Each step sends what
// was said to Cody, and the server keeps none of it.

import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { type ResetEvent, type ResetSaved, type ResetState, weekName } from "../../shared/reset.ts";
import { ChatChoiceSheet } from "../components/ChatChoiceSheet.tsx";
import { ResetChanges } from "../components/ResetChanges.tsx";
import { ResetQuestions } from "../components/ResetQuestions.tsx";
import { ResetTalk } from "../components/ResetTalk.tsx";
import { Card, ErrorNote, Page, timeAgo } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { useWakeLock } from "../lib/listening.ts";
import {
  backToTalk,
  clearReset,
  newReset,
  type ResetSession,
  readReset,
  rowsFor,
  writeReset,
} from "../lib/resetSession.ts";
import { useSession } from "../lib/session.tsx";
import { stream } from "../lib/stream.ts";
import { useLoad } from "../lib/useLoad.ts";

const STEPS = [
  { step: "talk", label: "Talk" },
  { step: "questions", label: "Questions" },
  { step: "changes", label: "Changes" },
] as const;

/** What Cody is doing, for each tool it uses. */
const DOING: Record<string, string> = {
  list_chores: "Looking at the chores…",
  list_areas: "Looking at the chores…",
  list_plans: "Looking at the plans…",
  read_calendar: "Checking the calendar…",
  find_events: "Checking the calendar…",
};

export function ResetPage() {
  const { me, userById } = useSession();
  const { data: state, error: loadError } = useLoad(() => api<ResetState>("/reset"));
  const [session, setSession] = useState<ResetSession>(() => readReset(me.id) ?? newReset(me.id));
  const [saved, setSaved] = useState<ResetSaved | null>(null);
  const [picking, setPicking] = useState(false);
  const [doing, setDoing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useRef<AbortController | null>(null);
  // Cody reads for half a minute. A phone that sleeps would drop the answer.
  // Two people reading a question together need the screen on too.
  useWakeLock(doing !== null || session.step === "questions");

  // Leaving the page stops the run, so it stops costing money.
  useEffect(() => () => run.current?.abort(), []);

  // Keep every change, so a reload comes back to the same place.
  const change = (patch: Partial<ResetSession>) =>
    setSession((current) => {
      const next = { ...current, ...patch };
      writeReset(next);
      return next;
    });

  function startOver() {
    if (!window.confirm("Throw this reset away? What you said is deleted.")) return;
    run.current?.abort();
    clearReset();
    setSession(newReset(me.id));
    setError(null);
  }

  const choice = session.choice ?? state?.defaults ?? null;

  /** Send everything so far to Cody, and move on to its questions or its changes. */
  async function ask(now: ResetSession) {
    const abort = new AbortController();
    run.current = abort;
    setError(null);
    setDoing("Cody is reading what you said…");
    const body = {
      talk: now.talk,
      answers: now.questions.map(({ question, answer }) => ({ question, answer: answer ?? null })),
      round: now.round,
      ...choice,
    };
    let answered = false;
    for await (const event of stream<ResetEvent>("/reset/step", body, abort.signal)) {
      if (event.type === "tool") setDoing(DOING[event.name] ?? "Cody is thinking…");
      if (event.type === "waiting") setDoing("Cody is thinking it through…");
      if (event.type === "error") {
        answered = true;
        setError(event.error);
      }
      if (event.type === "step") {
        answered = true;
        const { step } = event;
        if (step.kind === "questions") {
          change({
            step: "questions",
            heard: step.heard,
            from: now.questions.length,
            questions: [...now.questions, ...step.questions],
            round: now.round + 1,
          });
        } else {
          change({
            step: "changes",
            heard: step.heard,
            summary: step.summary,
            rows: rowsFor(step.changes),
          });
        }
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

  if (saved) {
    return (
      <Page title="Sunday reset">
        <Card title={`The week of ${weekName(saved.weekOf)} is planned`}>
          <p>
            {savedText(saved)} What you said is deleted from this device, and it was never saved
            anywhere else.
          </p>
          <p>
            To take one change back, open <Link to="/history">History</Link> and undo it.
            {saved.noteId !== null && (
              <>
                {" "}
                The note is in <Link to="/notes">Notes</Link>.
              </>
            )}
          </p>
          <Link to="/" className="primary reset-link">
            Back to Summary
          </Link>
        </Card>
      </Page>
    );
  }

  const off = state?.enabled === false;
  const doneBy = state?.done ? (userById(state.done.userId)?.name ?? "Someone") : null;
  const steps = (
    <ol className="reset-steps" aria-label="Steps">
      {STEPS.map(({ step, label }) => (
        <li key={step} aria-current={session.step === step ? "step" : undefined}>
          {label}
        </li>
      ))}
    </ol>
  );

  return (
    <Page
      title="Sunday reset"
      intro={state ? `Plan the week of ${weekName(state.weekOf)} together.` : undefined}
      actions={steps}
    >
      <ErrorNote error={loadError && !state ? loadError : null} />
      {off && (
        <Card>
          <p className="muted">
            The reset isn't set up on this server yet. It needs an Anthropic API key in its{" "}
            <code>.env</code>.
          </p>
        </Card>
      )}
      {doneBy && state?.done && session.step === "talk" && session.talk === "" && (
        <p className="muted">
          {doneBy} finished this week's reset {timeAgo(state.done.at)}. You can do another one.
        </p>
      )}
      {doing !== null ? (
        <Card>
          <div className="reset-doing" role="status">
            <span className="reset-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <p>{doing}</p>
          </div>
          <button type="button" className="ghost" onClick={stop}>
            Stop
          </button>
        </Card>
      ) : session.step === "talk" ? (
        <ResetTalk
          session={session}
          change={change}
          agenda={state?.agenda}
          off={off}
          error={error}
          setError={setError}
          choice={choice}
          onPick={() => setPicking(true)}
          onDone={(talk) => {
            const next = { ...session, talk };
            change({ talk });
            void ask(next);
          }}
          onStartOver={startOver}
        />
      ) : session.step === "questions" ? (
        <ResetQuestions
          session={session}
          change={change}
          error={error}
          onDone={() => void ask(session)}
          onBack={() => {
            setError(null);
            change(backToTalk(session));
          }}
          onStartOver={startOver}
        />
      ) : (
        <ResetChanges
          session={session}
          change={change}
          onSaved={(result) => {
            clearReset();
            setSaved(result);
            window.scrollTo({ top: 0 });
          }}
          onBack={() => {
            setError(null);
            change(backToTalk(session));
          }}
          onStartOver={startOver}
        />
      )}
      {picking && state && choice && (
        <ChatChoiceSheet
          reset
          models={state.models}
          value={choice}
          onChange={(picked) => change({ choice: picked })}
          onClose={() => setPicking(false)}
        />
      )}
    </Page>
  );
}

/** "Saved 5 changes and a note." */
function savedText({ changes, noteId }: ResetSaved): string {
  const count = changes === 1 ? "1 change" : `${changes} changes`;
  if (changes === 0) return noteId === null ? "Nothing needed saving." : "Saved the note.";
  return noteId === null ? `Saved ${count}.` : `Saved ${count} and a note.`;
}
