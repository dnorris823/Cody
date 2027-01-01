// Steps on a big chore (issue 90).
//
// `StepList` is the saved checklist inside a chore. Ticking every step does
// not complete the chore: the person marks it done. `StepsEditor` is where
// Cody proposes steps and the person edits, reorders and deletes them. Nothing
// saves until the person presses Save.

import { type FormEvent, useState } from "react";
import {
  cleanSteps,
  DETAIL_LABEL,
  DETAIL_STEPS,
  MAX_STEP_LENGTH,
  MAX_STEPS,
  STEP_DETAILS,
  type StepDetail,
} from "../../shared/steps.ts";
import type { Chore } from "../../shared/types.ts";
import { notifyChanged, send } from "../lib/api.ts";
import { openChat, useCodyButtons } from "../lib/openChat.ts";
import { Icon } from "./Icon.tsx";
import { TalkLink } from "./TalkLink.tsx";
import { CodyButton, CodyLegend, ErrorNote } from "./ui.tsx";

export function StepList({ chore, disabled }: { chore: Chore; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (chore.steps.length === 0) return null;

  async function tick(stepId: number, done: boolean) {
    setBusy(true);
    setError(null);
    try {
      await send("PATCH", `/chores/${chore.id}/steps/${stepId}`, { done });
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const done = chore.steps.filter((s) => s.done).length;
  return (
    <div className="steps">
      <ol className="step-list" aria-label={`Steps for "${chore.title}"`}>
        {chore.steps.map((step) => (
          <li key={step.id}>
            <label className="step-label">
              <input
                type="checkbox"
                className="step-check"
                checked={step.done}
                disabled={busy || disabled}
                onChange={(e) => tick(step.id, e.target.checked)}
              />
              <span className={step.done ? "step-done" : undefined}>{step.text}</span>
            </label>
          </li>
        ))}
      </ol>
      {done === chore.steps.length && chore.due && (
        <span className="muted small">Every step is ticked. Mark the chore done when it is.</span>
      )}
      {error && <span className="error small">{error}</span>}
    </div>
  );
}

interface Row {
  key: number;
  text: string;
}

/** The longest steer the server takes for Break it down. */
const HINT_MAX = 500;

let nextKey = 0;
const toRows = (steps: string[]): Row[] => steps.map((text) => ({ key: nextKey++, text }));

/**
 * Propose, edit and save a chore's steps. `initial` is what the editor opens
 * with: the saved steps, or steps Cody proposed in the chat.
 */
export function StepsEditor({
  choreId,
  choreTitle,
  initial,
  proposedByCody = false,
  onClose,
}: {
  choreId: number;
  choreTitle: string;
  initial: string[];
  /** The initial steps came from Cody, so a save is recorded as Cody's. */
  proposedByCody?: boolean;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(() => toRows(initial));
  const [detail, setDetail] = useState<StepDetail>("some");
  // The person's steer for Cody, such as "I only have 10 minutes". Sent with each ask.
  const [hint, setHint] = useState("");
  const [fromCody, setFromCody] = useState(proposedByCody);
  const [busy, setBusy] = useState<"asking" | "saving" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = `steps-${choreId}`;
  // Steps that came up in the chat are in the chat already.
  const answerIn = useCodyButtons();
  const where = proposedByCody ? "only" : answerIn;

  async function ask() {
    if (where === "chat") {
      onClose();
      const more = hint.trim() ? ` ${hint.trim()}` : "";
      openChat({
        text: `Break down "${choreTitle}" into ${DETAIL_LABEL[detail].toLowerCase()}.${more}`,
        send: true,
      });
      return;
    }
    setBusy("asking");
    setError(null);
    try {
      const { steps } = await send<{ steps: string[] }>("POST", `/chores/${choreId}/breakdown`, {
        detail,
        ...(hint.trim() ? { hint: hint.trim() } : {}),
      });
      setRows(toRows(steps));
      setFromCody(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy("saving");
    setError(null);
    try {
      await send("PUT", `/chores/${choreId}/steps`, {
        steps: cleanSteps(rows.map((r) => r.text)),
        fromCody,
      });
      notifyChanged();
      onClose();
    } catch (e) {
      // Keep the editor open, such as on the never-store guard, so nothing is lost.
      setError(e instanceof Error ? e.message : String(e));
      setBusy(null);
    }
  }

  const change = (key: number, text: string) =>
    setRows((current) => current.map((r) => (r.key === key ? { ...r, text } : r)));
  const remove = (key: number) => setRows((current) => current.filter((r) => r.key !== key));
  const move = (index: number, by: -1 | 1) =>
    setRows((current) => {
      const next = [...current];
      const [row] = next.splice(index, 1);
      if (row) next.splice(index + by, 0, row);
      return next;
    });
  const add = () => setRows((current) => [...current, ...toRows([""])]);
  const askLabel =
    busy === "asking" ? "Cody is thinking…" : rows.length > 0 ? "Ask again" : "Ask Cody";

  return (
    <form className="steps-editor" onSubmit={save} aria-label={`Steps for "${choreTitle}"`}>
      <div className="steps-ask">
        <fieldset className="segmented" aria-label="How much detail">
          {STEP_DETAILS.map((level) => (
            <button
              key={level}
              type="button"
              aria-pressed={detail === level}
              onClick={() => setDetail(level)}
              title={`${DETAIL_STEPS[level]} steps`}
            >
              {DETAIL_LABEL[level]}
            </button>
          ))}
        </fieldset>
        <CodyButton kind="small" label={askLabel} onClick={ask} disabled={busy !== null}>
          {askLabel}
        </CodyButton>
      </div>
      <label className="steps-hint" htmlFor={`${id}-hint`}>
        Anything Cody should know? (optional)
        <textarea
          id={`${id}-hint`}
          className="plain-text"
          value={hint}
          onChange={(e) => setHint(e.target.value)}
          placeholder="I only have 10 minutes. The vacuum is already out."
          rows={2}
          maxLength={HINT_MAX}
        />
      </label>
      {!proposedByCody && <CodyLegend />}
      {rows.length > 0 && (
        <ol className="step-rows">
          {rows.map((row, i) => (
            <li key={row.key} className="step-row">
              <input
                id={`${id}-${row.key}`}
                className="step-row-input"
                aria-label={`Step ${i + 1}`}
                value={row.text}
                onChange={(e) => change(row.key, e.target.value)}
                maxLength={MAX_STEP_LENGTH}
              />
              <button
                type="button"
                className="ghost small"
                onClick={() => move(i, -1)}
                disabled={i === 0}
                aria-label={`Move step ${i + 1} up`}
              >
                ↑
              </button>
              <button
                type="button"
                className="ghost small"
                onClick={() => move(i, 1)}
                disabled={i === rows.length - 1}
                aria-label={`Move step ${i + 1} down`}
              >
                ↓
              </button>
              <button
                type="button"
                className="ghost icon-button"
                onClick={() => remove(row.key)}
                aria-label={`Delete step ${i + 1}`}
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ol>
      )}
      <ErrorNote error={error} />
      {fromCody && !proposedByCody && (
        <TalkLink text={`About the steps for "${choreTitle}": `} onOpen={onClose} />
      )}
      <div className="button-row">
        <button type="submit" className="primary" disabled={busy !== null}>
          {rows.length === 0 ? "Save with no steps" : "Save steps"}
        </button>
        <button
          type="button"
          className="ghost small"
          onClick={add}
          disabled={rows.length >= MAX_STEPS}
        >
          Add a step
        </button>
        <button type="button" className="ghost small" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
