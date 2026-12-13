import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import { formatDuration } from "../../shared/bestTime.ts";
import { estimateLabel } from "../../shared/estimate.ts";
import { isTask } from "../../shared/tasks.ts";
import type { Chore, Energy } from "../../shared/types.ts";
import { notifyChanged, send } from "../lib/api.ts";
import { stateClass } from "../lib/late.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { useMyBests, useOpenSessions } from "../lib/sessions.ts";
import { DoneMark, useJustDone } from "../themes/justDone.tsx";
import { handoffTag } from "./Handoffs.tsx";
import { FRESHNESS_LABEL, freshnessTag, howOftenLabel } from "./HowOften.tsx";
import { Icon } from "./Icon.tsx";
import { PointsChip } from "./PointsChip.tsx";
import { Stopwatch } from "./Stopwatch.tsx";
import { TagChip } from "./Tags.tsx";
import { timeAgo } from "./ui.tsx";
import { WaitTags } from "./WaitTags.tsx";
import { markDone } from "./WelcomeBack.tsx";
import { WhenTags } from "./WhenFields.tsx";

export const ENERGY_LABEL: Record<Energy, string> = {
  low: "Low energy",
  medium: "Medium energy",
  high: "High energy",
};

/** The path to a chore's details page. */
export const choreLink = (id: number) => `/chores/${id}`;

/**
 * One chore in a list: done, the title, a few tags, and Start. Everything
 * else lives on the chore's details page, which the title opens. `compact`
 * adds the low-energy tag for short lists like the summary page.
 */
export function ChoreRow({
  chore,
  compact = false,
  areaName,
  action,
}: {
  chore: Chore;
  compact?: boolean;
  /**
   * Shown as a tag when the list mixes areas. A compact row carries it as
   * `.tag.area.quiet`, hidden unless a theme shows it.
   */
  areaName?: string | undefined;
  /**
   * A button that takes the place of Start, such as "I'll take it". It gets a
   * line of its own, because it is too wide to share one on a phone. Stop
   * still shows while you are on the chore.
   */
  action?: ReactNode;
}) {
  const { me, userById } = useSession();
  const { data: sessions } = useOpenSessions();
  const { data: bests } = useMyBests();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const justDone = useJustDone(chore.id);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const onChore = (sessions ?? []).filter((s) => s.choreId === chore.id);
  const mine = onChore.find((s) => s.userId === me.id);
  const others = onChore.filter((s) => s.userId !== me.id);
  const best = bests?.find((b) => b.choreId === chore.id);

  const done = () => run(() => markDone(chore.id));
  const start = () => run(() => send("POST", `/chores/${chore.id}/start`));
  const stop = () => mine && run(() => send("POST", `/sessions/${mine.id}/stop`));

  const fresh = freshnessTag(chore);
  const estimate = estimateLabel(chore);
  const who = userById(chore.effectiveAssigneeId);
  const stepsDone = chore.steps.filter((s) => s.done).length;
  const handoff = handoffTag(chore, me.id, userById);

  return (
    <li
      id={`chore-${chore.id}`}
      className={`chore ${stateClass(chore, todayHere())}${justDone ? " just-done" : ""}`}
    >
      <CheckButton chore={chore} busy={busy} onDone={done} />
      <DoneMark show={justDone} />
      <div className="chore-main">
        <Link to={choreLink(chore.id)} className="chore-title row-link">
          {chore.title}
        </Link>
        {chore.firstStep && <span className="chore-step">Start with: {chore.firstStep}</span>}
        <span className="chore-meta">
          {areaName && <span className={compact ? "tag area quiet" : "tag area"}>{areaName}</span>}
          {chore.plan && <span className="tag">{chore.plan.title}</span>}
          {!compact && who && <span className="tag">{who.name}</span>}
          {handoff && <span className="tag minimum">{handoff}</span>}
          <span className="tag">
            {isTask(chore) ? "Task" : howOftenLabel(chore)}
            {chore.flexible && " or so"}
          </span>
          <WhenTags chore={chore} />
          <WaitTags chore={chore} />
          {fresh && <span className={`tag ${fresh}`}>{FRESHNESS_LABEL[fresh]}</span>}
          {estimate && <span className="tag">{estimate}</span>}
          {chore.steps.length > 0 && (
            <span className="tag">
              {stepsDone}/{chore.steps.length} steps
            </span>
          )}
          {chore.tags.map((tag) => (
            <TagChip key={tag.id} tag={tag} />
          ))}
          <PointsChip chore={chore} />
          {mine && (
            <span className="tag minimum" title={`Started ${timeAgo(mine.startedAt)}`}>
              <Stopwatch since={mine.startedAt} />
            </span>
          )}
          {best && <span className="tag">Best: {formatDuration(best.durationMs)}</span>}
          {others.length > 0 && (
            <span>
              {others.map((s) => userById(s.userId)?.name ?? "Someone").join(" and ")} on it now
            </span>
          )}
          {chore.energy === "low" && compact && <span className="tag">Low energy</span>}
          <LastDone chore={chore} />
        </span>
        {error && <span className="error small">{error}</span>}
      </div>
      {(!action || mine) && (
        <button
          type="button"
          className={`pill${mine ? " on" : ""}`}
          onClick={mine ? stop : start}
          disabled={busy}
          aria-label={mine ? `Stop "${chore.title}"` : `Start "${chore.title}"`}
          title={mine ? "Stop without finishing" : "Start now, and ask the others to join"}
        >
          {mine ? "Stop" : "Start"}
        </button>
      )}
      <Link
        to={choreLink(chore.id)}
        className="ghost icon-button row-more"
        aria-label={`Details for "${chore.title}"`}
        title="Details"
      >
        <Icon name="forward" size={18} />
      </Link>
      {action && <div className="chore-side">{action}</div>}
    </li>
  );
}

export function CheckButton({
  chore,
  busy,
  onDone,
}: {
  chore: Chore;
  busy: boolean;
  onDone: () => void;
}) {
  return (
    <button
      type="button"
      className="check"
      onClick={onDone}
      disabled={busy}
      aria-label={`Mark "${chore.title}" done`}
      title="Mark done"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12.5 9.5 17 19 7.5" />
      </svg>
    </button>
  );
}

export function LastDone({ chore }: { chore: Chore }) {
  const { userById } = useSession();
  return chore.lastDoneAt ? (
    <span>
      Done {timeAgo(chore.lastDoneAt)}
      {chore.lastDoneBy !== null && ` by ${userById(chore.lastDoneBy)?.name ?? "someone"}`}
    </span>
  ) : (
    <span>Not done yet</span>
  );
}
