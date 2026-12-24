// The first things a new person does on their phone: put Cody on the Home
// Screen, turn on notifications, and answer Cody's questions. The card sits
// on Today until every step is done or the person
// hides it. Home Screen and notifications belong to the device, so "hide"
// is kept per device too.

import { useEffect, useState } from "react";
import { Link } from "react-router";
import { openAdd } from "../lib/addBox.ts";
import { api } from "../lib/api.ts";
import { isStandalone, type PushState, pushState, turnOn } from "../lib/push.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { Icon } from "./Icon.tsx";
import { Questionnaire } from "./Questionnaire.tsx";
import { Sheet } from "./Sheet.tsx";
import { Card, ErrorNote } from "./ui.tsx";

type Phone = "iphone" | "android" | null;

function phone(): Phone {
  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) return "iphone";
  if (/Android/.test(navigator.userAgent)) return "android";
  return null;
}

const HOW_TO_INSTALL: Record<Exclude<Phone, null>, string> = {
  iphone: "In Safari, tap Share, then Add to Home Screen. Open Cody from its new icon.",
  android: "In Chrome, tap the menu, then Add to Home screen. Open Cody from its new icon.",
};

const hiddenKey = (userId: number) => `cody.gettingStarted.hidden.${userId}`;

function readHidden(userId: number): boolean {
  try {
    return localStorage.getItem(hiddenKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function GettingStarted() {
  const { me } = useSession();
  const [hidden, setHidden] = useState(() => readHidden(me.id));
  if (hidden) return null;
  function hide() {
    try {
      localStorage.setItem(hiddenKey(me.id), "1");
    } catch {
      // Private browsing. It hides for this visit only.
    }
    setHidden(true);
  }
  return <Steps onHide={hide} />;
}

/** Whether the house has anything in it yet. */
async function hasHouse(): Promise<boolean> {
  if ((await api<unknown[]>("/areas")).length > 0) return true;
  return (await api<unknown[]>("/chores")).length > 0;
}

function Steps({ onHide }: { onHide: () => void }) {
  const [push, setPush] = useState<PushState | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: questions } = useLoad(() => api<{ done: boolean }>("/questionnaire"));
  const { data: house } = useLoad(hasHouse);
  const [shown, setShown] = useState<boolean | null>(null);
  const device = phone();
  const installed = isStandalone();

  useEffect(() => {
    pushState()
      .then(setPush)
      .catch(() => setPush("unsupported"));
  }, []);

  if (push === null || questions === undefined || house === undefined) return null;

  const steps = [
    { key: "house", done: house, title: "Tell Cody about the house" },
    ...(device ? [{ key: "install", done: installed, title: "Add Cody to your Home Screen" }] : []),
    ...(push === "unsupported"
      ? []
      : [{ key: "push", done: push === "on", title: "Turn on notifications" }]),
    { key: "questions", done: questions.done, title: "Answer Cody's questions" },
  ];
  if (steps.every((s) => s.done)) return null;
  // Once there is something in the house, this is one line, so it never pushes the week down.
  if (!(shown ?? !house)) {
    return (
      <Card>
        <div className="getting-started-line">
          <span>
            <strong>Getting started</strong>{" "}
            <span className="muted">
              {steps.filter((s) => s.done).length} of {steps.length} done
            </span>
          </span>
          <button type="button" className="ghost small" onClick={() => setShown(true)}>
            Show
          </button>
          <button type="button" className="ghost small" onClick={onHide}>
            Hide
          </button>
        </div>
      </Card>
    );
  }

  async function enablePush() {
    setBusy(true);
    setError(null);
    try {
      setPush(await turnOn());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function detail(key: string) {
    if (key === "house") {
      if (house) return null;
      return (
        <>
          <p className="muted small">
            Say what needs doing, and Cody makes the areas and the chores. You check them before
            anything is saved.
          </p>
          <div className="getting-started-ways">
            <Link className="primary reset-link" to="/tell">
              Tell Cody
            </Link>
            <button type="button" className="secondary" onClick={() => openAdd()}>
              Add a chore
            </button>
          </div>
        </>
      );
    }
    if (key === "install") {
      if (installed || !device) return null;
      return <p className="muted small">{HOW_TO_INSTALL[device]}</p>;
    }
    if (key === "push") {
      if (push === "on") return null;
      if (push === "needs-home-screen") {
        return (
          <p className="muted small">
            Do the step above first. iPhone only sends notifications to Cody on the Home Screen.
          </p>
        );
      }
      if (push === "blocked") {
        return (
          <p className="muted small">
            Notifications are blocked. Allow them for Cody in your phone's settings, then reopen
            Cody.
          </p>
        );
      }
      return (
        <>
          <p className="muted small">
            Cody sends one reminder in the evening, and tells you when someone gives you a chore.
          </p>
          <button type="button" className="secondary" disabled={busy} onClick={enablePush}>
            Turn on
          </button>
        </>
      );
    }
    if (questions?.done) return null;
    return (
      <>
        <p className="muted small">
          A few questions about your days and the chores you like. About two minutes.
        </p>
        <button type="button" className="secondary" onClick={() => setAsking(true)}>
          Answer
        </button>
      </>
    );
  }

  return (
    <Card
      title="Getting started"
      aside={
        <button type="button" className="ghost small" onClick={onHide}>
          Hide
        </button>
      }
    >
      <ol className="getting-started">
        {steps.map((step) => (
          <li key={step.key} className={step.done ? "done" : undefined}>
            <span className="getting-started-mark" aria-hidden="true">
              {step.done && <Icon name="chores" size={16} />}
            </span>
            <div>
              <strong>{step.title}</strong>
              {step.done && <span className="sr-only"> (done)</span>}
              {detail(step.key)}
            </div>
          </li>
        ))}
      </ol>
      <ErrorNote error={error} />
      {asking && (
        <Sheet title="Cody's questions" onClose={() => setAsking(false)}>
          <Questionnaire onSaved={() => setAsking(false)} />
        </Sheet>
      )}
    </Card>
  );
}
