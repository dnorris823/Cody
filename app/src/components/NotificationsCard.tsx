import { useEffect, useState } from "react";
import { type PushState, pushState, sendTest, turnOff, turnOn } from "../lib/push.ts";
import { Card, ErrorNote } from "./ui.tsx";

const EXPLAIN: Record<PushState, string> = {
  unsupported: "This browser can't receive notifications.",
  "needs-home-screen":
    "On iPhone, add Cody to your Home Screen first: tap Share, then Add to Home Screen. Open Cody from there and come back here.",
  blocked:
    "Notifications are blocked for Cody. Allow them in your browser or phone settings, then reload.",
  off: "Notifications are off on this device.",
  on: "Notifications are on for this device.",
};

/** Turn push on or off for the device in hand. Each phone is set separately. */
export function NotificationsCard() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    pushState()
      .then(setState)
      .catch(() => setState("unsupported"));
  }, []);

  async function run(action: () => Promise<PushState | string>) {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const result = await action();
      if (result in EXPLAIN) setState(result as PushState);
      else setNote(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Notifications on this device">
      <p className="muted">{state ? EXPLAIN[state] : "Checking…"}</p>
      <div className="button-row">
        {state === "off" && (
          <button type="button" className="primary" disabled={busy} onClick={() => run(turnOn)}>
            Turn on
          </button>
        )}
        {state === "on" && (
          <>
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const { delivered } = await sendTest();
                  return delivered > 0
                    ? "Sent. It should arrive in a few seconds."
                    : "Nothing was delivered. Try turning notifications off and on.";
                })
              }
            >
              Send a test
            </button>
            <button type="button" className="ghost" disabled={busy} onClick={() => run(turnOff)}>
              Turn off
            </button>
          </>
        )}
      </div>
      {note && <p className="small">{note}</p>}
      <ErrorNote error={error} />
    </Card>
  );
}
