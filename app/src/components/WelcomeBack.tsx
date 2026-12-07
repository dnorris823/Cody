import { useEffect, useState } from "react";
import type { ChoreDone } from "../../shared/types.ts";
import { send } from "../lib/api.ts";
import { SURPRISE_EVENT, surpriseOnDone } from "../lib/surprises.ts";

// The server decides when a chore is a welcome back. This only shows it, and
// says what the person did. It never mentions the gap (see DECISIONS.md).

const WELCOME = "cody:welcome-back";
const SHOW_MS = 8000;

/**
 * Mark a chore done. A welcome back, or now and then a surprise, shows on
 * whatever page the person is on. Never both.
 */
export async function markDone(choreId: number): Promise<ChoreDone> {
  const done = await send<ChoreDone>("POST", `/chores/${choreId}/done`);
  if (done.welcomeBack) {
    window.dispatchEvent(new CustomEvent<string>(WELCOME, { detail: done.title }));
  }
  surpriseOnDone(done.welcomeBack);
  return done;
}

export function WelcomeBack() {
  const [title, setTitle] = useState<string | null>(null);

  useEffect(() => {
    const show = (e: Event) => setTitle((e as CustomEvent<string>).detail);
    // A surprise on a later chore replaces this message, so the two never stack.
    const hide = (e: Event) => (e as CustomEvent<unknown>).detail && setTitle(null);
    window.addEventListener(WELCOME, show);
    window.addEventListener(SURPRISE_EVENT, hide);
    return () => {
      window.removeEventListener(WELCOME, show);
      window.removeEventListener(SURPRISE_EVENT, hide);
    };
  }, []);

  useEffect(() => {
    if (title === null) return;
    const timer = setTimeout(() => setTitle(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [title]);

  // The live region stays mounted so screen readers announce what appears in it.
  return (
    <div className="welcome-back-region" role="status">
      {title !== null && (
        <div className="welcome-back">
          <span>Welcome back! You did "{title}".</span>
          <button type="button" className="ghost small" onClick={() => setTitle(null)}>
            OK
          </button>
        </div>
      )}
    </div>
  );
}
