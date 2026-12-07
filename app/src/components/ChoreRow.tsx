import { type FormEvent, useState } from "react";
import { formatDuration } from "../../shared/bestTime.ts";
import { estimateLabel, TYPED_MAX } from "../../shared/estimate.ts";
import { type Chore, ENERGIES, type Energy } from "../../shared/types.ts";
import { notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useMyBests, useOpenSessions } from "../lib/sessions.ts";
import { StepList, StepsEditor } from "./ChoreSteps.tsx";
import {
  FRESHNESS_LABEL,
  freshnessTag,
  HowOftenSelect,
  type HowOftenValue,
  howOftenLabel,
} from "./HowOften.tsx";
import { PersonPicker } from "./PersonPicker.tsx";
import { Stopwatch } from "./Stopwatch.tsx";
import { timeAgo } from "./ui.tsx";
import { markDone } from "./WelcomeBack.tsx";

export const ENERGY_LABEL: Record<Energy, string> = {
  low: "Low energy",
  medium: "Medium energy",
  high: "High energy",
};

/**
 * One chore. `compact` drops the controls for lists like the summary page,
 * where the only action that matters is "done".
 */
export function ChoreRow({
  chore,
  compact = false,
  areaName,
}: {
  chore: Chore;
  compact?: boolean;
  /** Shown as a tag when the list mixes areas. */
  areaName?: string | undefined;
}) {
  const { me, users, userById } = useSession();
  const { data: sessions } = useOpenSessions();
  const { data: bests } = useMyBests();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The first-step editor's draft. Null while the editor is closed.
  const [stepDraft, setStepDraft] = useState<string | null>(null);
  const [breakingDown, setBreakingDown] = useState(false);
  // The typed estimate editor's draft, in minutes. Null while the editor is closed.
  const [estimateDraft, setEstimateDraft] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action();
      notifyChanged();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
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

  const reassign = (assigneeId: number | null) =>
    run(() => send("PATCH", `/chores/${chore.id}`, { assigneeId }));
  const toggleMinimum = () =>
    run(() => send("PATCH", `/chores/${chore.id}`, { minimum: !chore.minimum }));
  const setHowOften = (value: HowOftenValue) =>
    run(() => send("PATCH", `/chores/${chore.id}`, value));
  const toggleFlexible = () =>
    run(() => send("PATCH", `/chores/${chore.id}`, { flexible: !chore.flexible }));
  const fresh = freshnessTag(chore);
  const setEnergy = (energy: Energy) => run(() => send("PATCH", `/chores/${chore.id}`, { energy }));
  const saveStep = async (event: FormEvent) => {
    event.preventDefault();
    const firstStep = stepDraft?.trim() || null;
    // Keep the editor open on an error, such as the never-store guard, so the text isn't lost.
    if (await run(() => send("PATCH", `/chores/${chore.id}`, { firstStep }))) setStepDraft(null);
  };
  const saveEstimate = async (event: FormEvent) => {
    event.preventDefault();
    const typed = Number.parseInt(estimateDraft ?? "", 10);
    const typedEstimateMinutes = Number.isNaN(typed) ? null : typed;
    if (await run(() => send("PATCH", `/chores/${chore.id}`, { typedEstimateMinutes }))) {
      setEstimateDraft(null);
    }
  };
  const estimate = estimateLabel(chore);
  const remove = () => {
    if (window.confirm(`Remove "${chore.title}"?`)) {
      void run(() => send("DELETE", `/chores/${chore.id}`));
    }
  };

  return (
    <li id={`chore-${chore.id}`} className={`chore ${chore.due ? "due" : "done"}`}>
      <button
        type="button"
        className="check"
        onClick={done}
        disabled={busy}
        aria-label={`Mark "${chore.title}" done`}
        title="Mark done"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12.5 9.5 17 19 7.5" />
        </svg>
      </button>
      <div className="chore-main">
        <span className="chore-title">{chore.title}</span>
        {chore.firstStep && stepDraft === null && (
          <span className="chore-step">Start with: {chore.firstStep}</span>
        )}
        {stepDraft !== null && (
          <form className="step-edit" onSubmit={saveStep}>
            <input
              id={`first-step-${chore.id}`}
              className="step-input"
              aria-label={`First step for "${chore.title}"`}
              value={stepDraft}
              onChange={(e) => setStepDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setStepDraft(null)}
              placeholder="Open the dishwasher"
              maxLength={100}
              // biome-ignore lint/a11y/noAutofocus: the person just tapped to edit this field
              autoFocus
            />
            <button type="submit" className="primary" disabled={busy}>
              Save
            </button>
            <button type="button" className="ghost small" onClick={() => setStepDraft(null)}>
              Cancel
            </button>
          </form>
        )}
        {breakingDown ? (
          <StepsEditor
            choreId={chore.id}
            choreTitle={chore.title}
            initial={chore.steps.map((s) => s.text)}
            onClose={() => setBreakingDown(false)}
          />
        ) : (
          <StepList chore={chore} disabled={busy} />
        )}
        {estimateDraft !== null && (
          <form className="step-edit" onSubmit={saveEstimate}>
            <input
              id={`estimate-${chore.id}`}
              className="estimate-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={TYPED_MAX}
              aria-label={`Minutes "${chore.title}" takes`}
              value={estimateDraft}
              onChange={(e) => setEstimateDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setEstimateDraft(null)}
              placeholder="Minutes"
              // biome-ignore lint/a11y/noAutofocus: the person just tapped to edit this field
              autoFocus
            />
            <span className="muted small">min. Leave it empty to clear.</span>
            <button type="submit" className="primary" disabled={busy}>
              Save
            </button>
            <button type="button" className="ghost small" onClick={() => setEstimateDraft(null)}>
              Cancel
            </button>
          </form>
        )}
        <span className="chore-meta">
          {areaName && <span className="tag area">{areaName}</span>}
          <span className="tag">
            {howOftenLabel(chore)}
            {chore.flexible && " or so"}
          </span>
          {fresh && <span className={`tag ${fresh}`}>{FRESHNESS_LABEL[fresh]}</span>}
          {estimate && (
            <span
              className="tag"
              title={
                chore.estimateSource === "learned"
                  ? "The middle of the last 5 times someone started it and finished"
                  : "A guess. Cody learns the real time after 3 finished starts."
              }
            >
              {estimate}
            </span>
          )}
          {chore.minimum && compact && <span className="tag minimum">Minimum</span>}
          {/* The bounty is 0 once the chore paid in this window, so no tag shows. */}
          {chore.bounty > 1 && (
            <span
              className="tag bounty"
              title="Points for doing it now. It grows each day it waits, and pays once each time the chore comes round."
            >
              {chore.bounty} pts
            </span>
          )}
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
          {chore.lastDoneAt ? (
            <span>
              Done {timeAgo(chore.lastDoneAt)}
              {chore.lastDoneBy !== null && ` by ${userById(chore.lastDoneBy)?.name ?? "someone"}`}
            </span>
          ) : (
            <span>Not done yet</span>
          )}
        </span>
        {error && <span className="error small">{error}</span>}
      </div>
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
      {compact ? null : (
        <div className="chore-side">
          <PersonPicker
            id={`assignee-${chore.id}`}
            label={`Who does "${chore.title}"`}
            shown={userById(chore.effectiveAssigneeId)}
            value={chore.assigneeId}
            users={users}
            emptyLabel="The area's owner"
            onChange={reassign}
            disabled={busy}
          />
          <button
            type="button"
            className={`pill${chore.minimum ? " on" : ""}`}
            aria-pressed={chore.minimum}
            onClick={toggleMinimum}
            disabled={busy}
            title="The minimum evening: what counts as done on a hard day"
          >
            Minimum
          </button>
          <HowOftenSelect
            id={`how-often-${chore.id}`}
            className="energy-picker"
            label={`How often "${chore.title}" repeats`}
            value={chore}
            onChange={setHowOften}
            disabled={busy}
          />
          {chore.cadence !== "once" && (
            <button
              type="button"
              className={`pill${chore.flexible ? " on" : ""}`}
              aria-pressed={chore.flexible}
              onClick={toggleFlexible}
              disabled={busy}
              title="Fine a little late. Shows fresh, soon or due, never overdue."
            >
              Flexible
            </button>
          )}
          <select
            className="energy-picker"
            aria-label={`Energy for "${chore.title}"`}
            value={chore.energy}
            onChange={(e) => setEnergy(e.target.value as Energy)}
            disabled={busy}
          >
            {ENERGIES.map((level) => (
              <option key={level} value={level}>
                {ENERGY_LABEL[level]}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="ghost small"
            onClick={() => setStepDraft(chore.firstStep ?? "")}
            disabled={busy || stepDraft !== null}
            title="The first physical move, small enough to start on a hard day"
          >
            {chore.firstStep ? "Edit first step" : "Add first step"}
          </button>
          <button
            type="button"
            className="ghost small"
            onClick={() => setBreakingDown(true)}
            disabled={busy || breakingDown}
            title="A short checklist for a big chore. Cody can propose one."
          >
            {chore.steps.length > 0 ? "Edit steps" : "Break it down"}
          </button>
          {/* Once Cody has learned the time, a guess no longer shows, so there is nothing to edit. */}
          {chore.estimateSource !== "learned" && (
            <button
              type="button"
              className="ghost small"
              onClick={() => setEstimateDraft(String(chore.typedEstimateMinutes ?? ""))}
              disabled={busy || estimateDraft !== null}
              title="Your guess at how long it takes, until Cody learns the real time"
            >
              {chore.typedEstimateMinutes === null ? "Add estimate" : "Edit estimate"}
            </button>
          )}
          <button type="button" className="ghost small" onClick={remove} disabled={busy}>
            Remove
          </button>
        </div>
      )}
    </li>
  );
}
