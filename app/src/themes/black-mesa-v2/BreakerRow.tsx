import type { MouseEvent } from "react";
import { Link } from "react-router";
import { formatDuration } from "../../../shared/bestTime.ts";
import { isDoneForNow, isFinished } from "../../../shared/tasks.ts";
import type { Chore, HistoryEntry } from "../../../shared/types.ts";
import { choreLink } from "../../components/ChoreRow.tsx";
import { handoffTag } from "../../components/Handoffs.tsx";
import { PointsChip } from "../../components/PointsChip.tsx";
import { Stopwatch } from "../../components/Stopwatch.tsx";
import { timeAgo } from "../../components/ui.tsx";
import { clearNotice } from "../../components/WelcomeBack.tsx";
import { api, send } from "../../lib/api.ts";
import { stateClass } from "../../lib/late.ts";
import { todayHere } from "../../lib/points.ts";
import { useSession, useShowsPoints } from "../../lib/session.tsx";
import { useChoreRow } from "../../lib/useChoreRow.ts";
import type { ChoreRowProps } from "../parts.ts";
import { clunk } from "./sound.ts";
import { rowWords } from "./words.ts";

// One chore as a breaker on a bus bar. The switch goes over when it is done, and
// back again to undo. Everything the app's row says in tags is one sentence here.

/** Take back the last time this was done, the way the History page would. */
async function undoDone(chore: Chore): Promise<void> {
  const entries = await api<HistoryEntry[]>(`/history?entity=chore&entityId=${chore.id}&limit=10`);
  const entry = entries.find((e) => e.action === "complete" && !e.undone);
  if (!entry?.undoable) throw new Error("This one can't be undone from here. Try History.");
  await send("POST", `/history/${entry.id}/undo`);
  clearNotice();
}

/** A light that runs up the bus bar to the room. Skipped with less motion. */
function pulse(row: HTMLElement) {
  const run = row.parentElement;
  if (!run || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const light = document.createElement("li");
  light.className = "bm-pulse";
  light.setAttribute("aria-hidden", "true");
  const y = row.offsetTop + row.offsetHeight / 2 - 40;
  light.style.top = `${y}px`;
  run.append(light);
  light.animate(
    [
      { transform: "none", opacity: 1 },
      { transform: `translateY(${-y - 70}px)`, opacity: 1 },
    ],
    { duration: 120 + y * 0.55, easing: "cubic-bezier(.5,0,.9,.6)" },
  ).onfinish = () => light.remove();
}

export function BreakerRow({ chore, compact = false, areaName, action }: ChoreRowProps) {
  const { me, userById } = useSession();
  const showsPoints = useShowsPoints();
  const row = useChoreRow(chore);
  const { busy, error, justDone, mine, others, best } = row;
  const done = justDone || isDoneForNow(chore) || isFinished(chore);
  const who = userById(chore.effectiveAssigneeId);
  const doer = chore.lastDoneBy === me.id ? "you" : userById(chore.lastDoneBy)?.name;
  const { lead, rest } = rowWords(chore, {
    today: todayHere(),
    now: new Date(),
    areaName,
    who: compact ? undefined : who?.name,
    doneBy: doer,
    handoff: handoffTag(chore, me.id, userById),
    others: others.map((s) => userById(s.userId)?.name ?? "Someone"),
    best: best ? formatDuration(best.durationMs) : undefined,
  });

  // A word beside the switch for something you did today, in case of a slip.
  const undo =
    done &&
    chore.lastDoneBy === me.id &&
    chore.lastDoneAt !== null &&
    todayHere(new Date(chore.lastDoneAt)) === todayHere();
  const takeBack = () => {
    clunk();
    void row.run(() => undoDone(chore));
  };

  function flip(e: MouseEvent<HTMLButtonElement>) {
    navigator.vibrate?.(done ? 8 : 14);
    if (done) {
      takeBack();
      return;
    }
    clunk();
    const li = e.currentTarget.closest<HTMLElement>("li");
    if (li) pulse(li);
    void row.done();
  }

  return (
    <li
      id={`chore-${chore.id}`}
      className={`chore bm-row ${done ? "done" : stateClass(chore, todayHere())}${justDone ? " just-done" : ""}`}
    >
      <div className="chore-main">
        <Link to={choreLink(chore.id)} className="chore-title row-link">
          {chore.title}
        </Link>
        <span className="chore-meta">
          {lead && <b>{lead} </b>}
          {rest}
          {!done && showsPoints && (
            <>
              {rest && ", "}
              <PointsChip chore={chore} />
            </>
          )}
          {chore.firstStep && !done && (
            <span className="chore-step">Start with: {chore.firstStep}</span>
          )}
        </span>
        {error && (
          <span className="error small" role="alert">
            {error}
          </span>
        )}
      </div>
      {mine ? (
        <button
          type="button"
          className="bm-clock on"
          onClick={() => void row.stop()}
          disabled={busy}
          aria-label={`Stop "${chore.title}"`}
          title={`Stop without finishing. Started ${timeAgo(mine.startedAt)}.`}
        >
          <Stopwatch since={mine.startedAt} />
        </button>
      ) : undo ? (
        <button type="button" className="bm-undo" onClick={takeBack} disabled={busy}>
          Undo
        </button>
      ) : chore.due && !action && !done ? (
        <button
          type="button"
          className="bm-clock"
          onClick={() => void row.start()}
          disabled={busy}
          aria-label={`Start "${chore.title}"`}
          title="Start now, and ask the others to join"
        >
          <ClockIcon />
        </button>
      ) : (
        <span />
      )}
      <button
        type="button"
        className={`bm-breaker${chore.tags.some((t) => t.goesFirst) ? " first" : ""}`}
        role="switch"
        aria-checked={done}
        aria-label={`${chore.title}, done`}
        title={done ? "Switch back to undo" : "Mark done"}
        onClick={flip}
        disabled={busy}
      />
      {action && !done && <div className="chore-side">{action}</div>}
    </li>
  );
}

function ClockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={22}
      height={22}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="13.5" r="7.5" />
      <path d="M12 9.5v4M9.5 2.5h5M12 2.5V6" />
    </svg>
  );
}
