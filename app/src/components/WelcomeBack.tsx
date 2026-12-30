import { useEffect, useState } from "react";
import { formatDuration } from "../../shared/bestTime.ts";
import type { ChoreDone } from "../../shared/types.ts";
import { send } from "../lib/api.ts";
import { pointsWord } from "../lib/points.ts";
import { SURPRISE_EVENT, type Surprise, speaks, surpriseOnDone } from "../lib/surprises.ts";
import { announceChoreDone } from "../themes/justDone.tsx";
import { useLook } from "../themes/LookProvider.tsx";

// The server decides when a chore is a welcome back. This only shows it, and
// says what the person did. It never mentions the gap (see DECISIONS.md).
// The same notice announces a new best time on a chore (issue 100), and the
// points a chore paid (issue 135).

const WELCOME = "cody:welcome-back";
const SHOW_MS = 8000;

/**
 * Mark a chore done. A welcome back or a new best shows on whatever page the
 * person is on. Otherwise, now and then, a surprise does. Never both. The
 * points a chore paid ride on whichever message shows, so they never stack
 * either.
 */
export async function markDone(choreId: number): Promise<ChoreDone> {
  const done = await send<ChoreDone>("POST", `/chores/${choreId}/done`);
  announceChoreDone(choreId);
  const big = done.welcomeBack || done.newBestMs !== null;
  // The surprise goes first: a line it shows clears an older notice.
  const surprise = surpriseOnDone(big, done.pointsEarned);
  if (big || (done.pointsEarned > 0 && !speaks(surprise))) {
    window.dispatchEvent(new CustomEvent<ChoreDone>(WELCOME, { detail: done }));
  }
  return done;
}

/** Take the notice down, such as when what it announced is undone. */
export function clearNotice(): void {
  window.dispatchEvent(new CustomEvent<ChoreDone | null>(WELCOME, { detail: null }));
}

/** What the notice says, apart from the points. */
export function doneMessage({ title, welcomeBack, newBestMs }: ChoreDone): string {
  const best = newBestMs === null ? null : `New best: ${formatDuration(newBestMs)}`;
  if (welcomeBack) {
    return best
      ? `Welcome back! You did "${title}". ${best}!`
      : `Welcome back! You did "${title}".`;
  }
  return best ? `${best} on "${title}"!` : `You did "${title}".`;
}

export function WelcomeBack() {
  const [done, setDone] = useState<ChoreDone | null>(null);
  const { bare } = useLook();

  useEffect(() => {
    if (bare) return;
    const show = (e: Event) => setDone((e as CustomEvent<ChoreDone | null>).detail);
    // A surprise line on a later chore replaces this message, so the two never
    // stack. Confetti and a chime show no text, so the notice stays.
    const hide = (e: Event) => speaks((e as CustomEvent<Surprise | null>).detail) && setDone(null);
    window.addEventListener(WELCOME, show);
    window.addEventListener(SURPRISE_EVENT, hide);
    return () => {
      window.removeEventListener(WELCOME, show);
      window.removeEventListener(SURPRISE_EVENT, hide);
    };
  }, [bare]);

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
          <span>
            {done.pointsEarned > 0 && (
              <strong className="points-earned">+{pointsWord(done.pointsEarned)}</strong>
            )}{" "}
            {doneMessage(done)}
          </span>
          <button type="button" className="ghost small" onClick={() => setDone(null)}>
            OK
          </button>
        </div>
      )}
    </div>
  );
}
