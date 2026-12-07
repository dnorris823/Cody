import { useEffect, useState } from "react";
import type { ChoreDone } from "../../shared/types.ts";
import { send } from "../lib/api.ts";

// The server decides when a chore is a welcome back. This only shows it, and
// says what the person did. It never mentions the gap (see DECISIONS.md).

const WELCOME = "cody:welcome-back";
const SHOW_MS = 8000;

/** Mark a chore done. A welcome back shows on whatever page the person is on. */
export async function markDone(choreId: number): Promise<ChoreDone> {
  const done = await send<ChoreDone>("POST", `/chores/${choreId}/done`);
  if (done.welcomeBack) {
    window.dispatchEvent(new CustomEvent<string>(WELCOME, { detail: done.title }));
  }
  return done;
}

export function WelcomeBack() {
  const [title, setTitle] = useState<string | null>(null);

  useEffect(() => {
    const show = (e: Event) => setTitle((e as CustomEvent<string>).detail);
    window.addEventListener(WELCOME, show);
    return () => window.removeEventListener(WELCOME, show);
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
