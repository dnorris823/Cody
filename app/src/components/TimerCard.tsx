import { type CSSProperties, useEffect, useState } from "react";
import type { Timer } from "../../shared/types.ts";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { Card, ErrorNote } from "./ui.tsx";

// A finished tidy keeps showing "done" for a while, so it reads as a win.
const SHOW_DONE_MS = 30 * 60_000;

function mmss(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * The shared tidy. One person starts 15 minutes, everyone else gets a
 * notification, and when it ends you're all off duty. A clear end point
 * makes it easier to start. A page places it twice, once at the
 * top and once below, and only one of the two shows.
 */
export function TimerCard({ place }: { place: "top" | "below" }) {
  const { users, userById } = useSession();
  const { data: timer } = useLoad(() => api<Timer | null>("/timer"));
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const endsAt = timer ? Date.parse(timer.endsAt) : 0;
  const running = timer !== null && timer !== undefined && !timer.stoppedAt && endsAt > now;
  const justDone =
    timer !== null &&
    timer !== undefined &&
    !timer.stoppedAt &&
    endsAt <= now &&
    now - endsAt < SHOW_DONE_MS;

  useEffect(() => {
    if (!running) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [running]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setNow(Date.now());
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  // A running or just-finished tidy leads the page. An idle one waits below
  // the person's own list, so it never pushes tonight's chores down.
  const live = running || justDone;
  if (timer === undefined || (place === "top") !== live) return null;

  if (running) {
    const starter = userById(timer.startedBy)?.name ?? "Someone";
    // The share of the tidy still to run, from 1 to 0. A theme can draw it as
    // a bar with var(--timer-left). See "Shared hooks" in app/DESIGN.md.
    const total = endsAt - Date.parse(timer.startedAt);
    const left = total > 0 ? Math.min(1, Math.max(0, (endsAt - now) / total)) : 0;
    return (
      <Card>
        <div className="timer">
          <div>
            <div
              className="timer-clock"
              role="timer"
              aria-live="off"
              style={{ "--timer-left": left.toFixed(3) } as CSSProperties}
            >
              {mmss(endsAt - now)}
            </div>
            <p className="muted small">{starter} started a tidy. Everyone's in until it ends.</p>
          </div>
          <button
            type="button"
            className="ghost"
            disabled={busy}
            onClick={() => run(() => send("POST", "/timer/stop"))}
          >
            Stop early
          </button>
        </div>
        <ErrorNote error={error} />
      </Card>
    );
  }

  return (
    <Card>
      <div className="timer">
        <div>
          <strong>{justDone ? "Tidy done. You're off duty." : "15-minute tidy"}</strong>
          <p className="muted small">
            {justDone
              ? "Start another if you've got it in you. No pressure."
              : users.length > 1
                ? "Start a timer together. When it ends, you're both done for the night."
                : "Start a timer. When it ends, you're done for the night."}
          </p>
        </div>
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={() => run(() => send("POST", "/timer", { minutes: 15 }))}
        >
          Start 15 minutes
        </button>
      </div>
      <ErrorNote error={error} />
    </Card>
  );
}
