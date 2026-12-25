// The Sunday reset (issue 110). Two people talk the week through with the phone on
// the table. Cody asks about the gaps, then shows every change it proposes, and
// nothing is saved before they approve it.
//
// The whole session is in `resetSession.ts`, in this browser. Each step sends what
// was said to Cody, and the server keeps none of it.

import { useState } from "react";
import { Link } from "react-router";
import { type ResetSaved, type ResetState, type ResetStep, weekName } from "../../shared/reset.ts";
import { ChatChoiceSheet } from "../components/ChatChoiceSheet.tsx";
import { ResetAgenda } from "../components/ResetAgenda.tsx";
import { ResetChanges } from "../components/ResetChanges.tsx";
import { Doing, TalkSteps } from "../components/TalkFrame.tsx";
import { TalkQuestions } from "../components/TalkQuestions.tsx";
import { TalkStep } from "../components/TalkStep.tsx";
import { Card, ErrorNote, Page, timeAgo } from "../components/ui.tsx";
import { api, send } from "../lib/api.ts";
import { Needs } from "../meals/Needs.tsx";
import "../meals/meals.css";
import { type ResetSession, resetStore, rowsFor } from "../lib/resetSession.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { useTalk } from "../lib/useTalk.ts";

const STEPS = [
  { step: "talk", label: "Talk" },
  { step: "questions", label: "Questions" },
  { step: "changes", label: "Changes" },
] as const;

type Changes = Extract<ResetStep, { kind: "changes" }>;

export function ResetPage() {
  const { userById } = useSession();
  const { data: state, error: loadError } = useLoad(() => api<ResetState>("/reset"));
  const [saved, setSaved] = useState<ResetSaved | null>(null);
  const [picking, setPicking] = useState(false);
  const talk = useTalk<ResetSession, Changes>({
    store: resetStore,
    path: "/reset/step",
    usual: state?.defaults ?? null,
    done: ({ summary, changes }) => ({ step: "changes", summary, rows: rowsFor(changes) }),
  });
  const { session, change, choice, error } = talk;

  function startOver() {
    if (window.confirm("Throw this reset away? What you said is deleted.")) talk.clear();
  }

  if (saved) return <Saved saved={saved} />;

  const off = state?.enabled === false;
  const doneBy = state?.done ? (userById(state.done.userId)?.name ?? "Someone") : null;
  return (
    <Page
      title="Sunday reset"
      intro={state ? `Plan the week of ${weekName(state.weekOf)} together.` : undefined}
      actions={<TalkSteps steps={STEPS} now={session.step} />}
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
      {talk.doing !== null ? (
        <Doing onStop={talk.stop}>{talk.doing}</Doing>
      ) : session.step === "talk" ? (
        <TalkStep
          talk={session.talk}
          setTalk={(said) => change({ talk: said })}
          hint={{
            before: "It hears everyone, and doesn't know who is who.",
            during: "Leave the phone on the table. Tap to pause.",
          }}
          off={off}
          error={error}
          setError={talk.setError}
          choice={choice}
          onPick={() => setPicking(true)}
          onDone={(said) => void talk.ask(said)}
          onStartOver={startOver}
        >
          <ResetAgenda agenda={state?.agenda} />
        </TalkStep>
      ) : session.step === "questions" ? (
        <TalkQuestions
          session={session}
          setQuestions={(questions) => change({ questions })}
          doneLabel="Show the changes"
          error={error}
          onDone={() => void talk.ask()}
          onBack={talk.back}
          onStartOver={startOver}
        />
      ) : (
        <ResetChanges
          session={session}
          change={change}
          onSaved={(result) => {
            talk.clear();
            setSaved(result);
            window.scrollTo({ top: 0 });
          }}
          onBack={talk.back}
          onStartOver={startOver}
        />
      )}
      {picking && state && choice && (
        <ChatChoiceSheet
          steps
          models={state.models}
          value={choice}
          onChange={(picked) => change({ choice: picked })}
          onClose={() => setPicking(false)}
        />
      )}
    </Page>
  );
}

/** What was saved, what the dinners need, and one undo for all of it. */
function Saved({ saved }: { saved: ResetSaved }) {
  const { error, busy, submit } = useSubmit();
  const [undone, setUndone] = useState(false);
  const [bought, setBought] = useState<number | null>(null);
  const cook = saved.dinners.some((m) => m.ingredients.length > 0);
  if (undone) {
    return (
      <Page title="Sunday reset">
        <Card title="Undone">
          <p>Everything this reset saved is taken back, apart from what changed again since.</p>
          <Link to="/" className="primary reset-link">
            Back to Today
          </Link>
        </Card>
      </Page>
    );
  }
  return (
    <Page title="Sunday reset">
      {cook && bought === null && (
        <Card title="What do you have for these dinners?">
          <Needs meals={saved.dinners} onDone={setBought} />
        </Card>
      )}
      {bought !== null && bought > 0 && (
        <p role="status">
          {bought === 1 ? "1 thing is" : `${bought} things are`} on the{" "}
          <Link to="/groceries">grocery list</Link>.
        </p>
      )}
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
        <ErrorNote error={error} />
        <div className="button-row">
          <Link to="/" className="primary reset-link">
            Back to Today
          </Link>
          {saved.undoId !== null && (
            <button
              type="button"
              className="ghost"
              disabled={busy}
              onClick={async () => {
                if (await submit(() => send("POST", `/history/${saved.undoId}/undo`))) {
                  setUndone(true);
                }
              }}
            >
              Undo all of it
            </button>
          )}
        </div>
      </Card>
    </Page>
  );
}

/** "Saved 5 changes and a note." */
function savedText({ changes, noteId }: ResetSaved): string {
  const count = changes === 1 ? "1 change" : `${changes} changes`;
  if (changes === 0) return noteId === null ? "Nothing needed saving." : "Saved the note.";
  return noteId === null ? `Saved ${count}.` : `Saved ${count} and a note.`;
}
