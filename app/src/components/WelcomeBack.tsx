import { useEffect, useState } from "react";
import { formatDuration } from "../../shared/bestTime.ts";
import type { ChoreDone } from "../../shared/types.ts";
import { send } from "../lib/api.ts";
import { SURPRISE_EVENT, surpriseOnDone } from "../lib/surprises.ts";

// The server decides when a chore is a welcome back. This only shows it, and
// says what the person did. It never mentions the gap (see DECISIONS.md).
// The same notice announces a new best time on a chore (issue 100).

const WELCOME = "cody:welcome-back";
const SHOW_MS = 8000;

/**
 * Mark a chore done. A welcome back or a new best shows on whatever page the
 * person is on. Otherwise, now and then, a surprise does. Never both.
 */
export async function markDone(choreId: number): Promise<ChoreDone> {
  const done = await send<ChoreDone>("POST", `/chores/${choreId}/done`);
  if (done.welcomeBack || done.newBestMs !== null) {
    window.dispatchEvent(new CustomEvent<ChoreDone>(WELCOME, { detail: done }));
  }
  surpriseOnDone(done.welcomeBack || done.newBestMs !== null);
  return done;
}

function message({ title, welcomeBack, newBestMs }: ChoreDone): string {
  const best = newBestMs === null ? null : `New best: ${formatDuration(newBestMs)}`;
  if (!welcomeBack) return `${best} on "${title}"!`;
  return best ? `Welcome back! You did "${title}". ${best}!` : `Welcome back! You did "${title}".`;
}

export function WelcomeBack() {
  const [done, setDone] = useState<ChoreDone | null>(null);

  useEffect(() => {
    const show = (e: Event) => setDone((e as CustomEvent<ChoreDone>).detail);
    // A surprise on a later chore replaces this message, so the two never stack.
    const hide = (e: Event) => (e as CustomEvent<unknown>).detail && setDone(null);
    window.addEventListener(WELCOME, show);
    window.addEventListener(SURPRISE_EVENT, hide);
    return () => {
      window.removeEventListener(WELCOME, show);
      window.removeEventListener(SURPRISE_EVENT, hide);
    };
  }, []);

  useEffect(() => {
    if (done === null) return;
    const timer = setTimeout(() => setDone(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [done]);

  // The live region stays mounted so screen readers announce what appears in it.
  return (
    <div className="welcome-back-region" role="status">
      {done !== null && (
        <div className="welcome-back">
          <span>{message(done)}</span>
          <button type="button" className="ghost small" onClick={() => setDone(null)}>
            OK
          </button>
        </div>
      )}
    </div>
  );
}
