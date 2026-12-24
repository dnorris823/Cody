// Tell Cody (issue 109). Someone says everything on their mind about the house, for
// as long as they like. Cody asks a few questions at most, shows what it would save,
// and one button saves it. Checking it all comes later, on /check.
//
// The whole session is in `tellSession.ts`, in this browser. Each step sends what was
// said to Cody, and the server keeps none of it.

import { useState } from "react";
import { Link } from "react-router";
import { type TellSaved, type TellState, type TellStep, tellCount } from "../../shared/tell.ts";
import { ChatChoiceSheet } from "../components/ChatChoiceSheet.tsx";
import { Doing, TalkSteps } from "../components/TalkFrame.tsx";
import { TalkQuestions } from "../components/TalkQuestions.tsx";
import { TalkStep } from "../components/TalkStep.tsx";
import { TellFound } from "../components/TellFound.tsx";
import { Card, ErrorNote, Page, TO_HOUSE } from "../components/ui.tsx";
import { api, notifyChanged, send } from "../lib/api.ts";
import { type TellSession, tellStore } from "../lib/tellSession.ts";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { useTalk } from "../lib/useTalk.ts";

const STEPS = [
  { step: "talk", label: "Talk" },
  { step: "questions", label: "Questions" },
  { step: "found", label: "Save" },
] as const;

type FoundStep = Extract<TellStep, { kind: "found" }>;

export function TellPage() {
  const { data: state, error: loadError } = useLoad(() => api<TellState>("/tell"));
  const [saved, setSaved] = useState<TellSaved | null>(null);
  const [picking, setPicking] = useState(false);
  const talk = useTalk<TellSession, FoundStep>({
    store: tellStore,
    path: "/tell/step",
    usual: state?.defaults ?? null,
    done: ({ found }) => ({ step: "found", found }),
  });
  const { session, change, choice, error } = talk;

  function startOver() {
    if (window.confirm("Throw this away? What you said is deleted.")) talk.clear();
  }

  if (saved) return <Saved saved={saved} onMore={() => setSaved(null)} />;

  const off = state?.enabled === false;
  return (
    <Page
      title="Tell Cody"
      back={TO_HOUSE}
      intro="Say everything on your mind about running the house. Cody turns it into areas, chores, tasks, plans and notes."
      actions={<TalkSteps steps={STEPS} now={session.step} />}
    >
      <ErrorNote error={loadError && !state ? loadError : null} />
      {off && (
        <Card>
          <p className="muted">
            Tell Cody isn't set up on this server yet. It needs an Anthropic API key in its{" "}
            <code>.env</code>.
          </p>
        </Card>
      )}
      {talk.doing !== null ? (
        <Doing onStop={talk.stop}>{talk.doing}</Doing>
      ) : session.step === "talk" ? (
        <TalkStep
          talk={session.talk}
          setTalk={(said) => change({ talk: said })}
          hint={{
            before: "Take as long as you like. Order and half sentences don't matter.",
            during: "Tap to pause, and tap again to go on.",
          }}
          off={off}
          error={error}
          setError={talk.setError}
          choice={choice}
          onPick={() => setPicking(true)}
          onDone={(said) => void talk.ask(said)}
          onStartOver={startOver}
        >
          <Ideas />
        </TalkStep>
      ) : session.step === "found" && session.found ? (
        <TellFound
          session={session}
          found={session.found}
          onSaved={(result) => {
            talk.clear();
            setSaved(result);
            notifyChanged();
            window.scrollTo({ top: 0 });
          }}
          onBack={talk.back}
          onStartOver={startOver}
        />
      ) : (
        <TalkQuestions
          session={session}
          setQuestions={(questions) => change({ questions })}
          doneLabel="Sort it out"
          error={error}
          onDone={() => void talk.ask()}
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

/** Things to walk through, for someone who doesn't know where to start. */
function Ideas() {
  return (
    <Card title="If you're stuck">
      <p className="muted">One line works, and so does half an hour. Walk through the house:</p>
      <ul className="reset-heard">
        <li>Each room, and what has to happen in it</li>
        <li>What you do every day without thinking about it</li>
        <li>Outside, the car and the pets</li>
        <li>What is broken, and what you keep meaning to buy or book</li>
        <li>What is coming up, such as a visit or a birthday</li>
        <li>Who does what, and who should</li>
        <li>Facts worth keeping, such as bin day or a filter size</li>
      </ul>
    </Card>
  );
}

function Saved({ saved, onMore }: { saved: TellSaved; onMore: () => void }) {
  const { error, busy, submit } = useSubmit();
  const [undone, setUndone] = useState(false);
  const { undoId, skipped } = saved;
  return (
    <Page title="Tell Cody" back={TO_HOUSE}>
      <Card title={undone ? "Undone" : `Saved ${tellCount(saved)}`}>
        {undone ? (
          <p>Everything Cody made is gone again.</p>
        ) : (
          <>
            <p>
              Cody guessed some of it. Look it over when you have a minute, a few at a time. Until
              then none of it sends a notification. Chores that repeat start on different days, so
              they don't all land tonight.
            </p>
            {skipped > 0 && (
              <p className="muted">
                {skipped === 1 ? "1 thing was" : `${skipped} things were`} in Cody by then, so Cody
                left {skipped === 1 ? "it" : "them"} out.
              </p>
            )}
          </>
        )}
        <p className="muted small">
          What you said is deleted from this device. Cody never saved it.
        </p>
        <ErrorNote error={error} />
        <div className="button-row">
          {!undone && (
            <Link to="/check" className="primary reset-link">
              Check what Cody made
            </Link>
          )}
          <button type="button" className="secondary" onClick={onMore}>
            Tell Cody more
          </button>
          {!undone && undoId !== null && (
            <button
              type="button"
              className="ghost"
              disabled={busy}
              onClick={async () => {
                if (await submit(() => send("POST", `/history/${undoId}/undo`))) setUndone(true);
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
