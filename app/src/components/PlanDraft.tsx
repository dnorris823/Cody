// Getting a plan drafted, and looking the draft over (issue 202).
//
// `PlanReviewForm` is the one sheet every draft ends in. It takes a `PlanReview`
// made with `startReview`, so the draft can come from the New plan box, the chat,
// a template or a stored draft. Whoever opens the sheet holds the state, so
// closing it by accident loses nothing. Only its Save button writes.

import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { PLAN_KIND_LABEL, planDates, withTasks } from "../../shared/plans.ts";
import type { Plan, PlanDraft, Tag } from "../../shared/types.ts";
import { api, send } from "../lib/api.ts";
import {
  blankTask,
  daysOf,
  type PlanReview,
  personFor,
  planBody,
  type ReviewTask,
  reviewProblem,
  startReview,
  waitChoices,
  waitsOf,
  whenLabel,
} from "../lib/planReview.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import type { TaskDays } from "../lib/taskDays.ts";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { Icon } from "./Icon.tsx";
import { PlanFields, PlanForm, TaskDaysFields } from "./PlanForms.tsx";
import { TagPicker, useTags } from "./Tags.tsx";
import { CodyButton, CodyLegend, ErrorNote } from "./ui.tsx";

type SetReview = (change: (review: PlanReview) => PlanReview) => void;

/**
 * The New plan box and the draft it led to. The page holds this, so both survive
 * closing the sheet, even while Cody is still writing.
 */
export function usePlanDrafting() {
  const [text, setText] = useState("");
  const [review, setReview] = useState<PlanReview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    setBusy(true);
    setError(null);
    try {
      setReview(startReview(await send<PlanDraft>("POST", "/plans/draft", { text }), true));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  /** Back to an empty box, after a save or a change of mind. */
  function clear() {
    setReview(null);
    setText("");
    setError(null);
  }
  return { text, setText, review, setReview, busy, error, ask, clear };
}

/** What New plan opens: tell Cody what is coming up, or make an empty plan. */
export function NewPlan({
  drafting,
  onSaved,
}: {
  drafting: ReturnType<typeof usePlanDrafting>;
  onSaved: (plan: Plan) => void;
}) {
  const { data: state } = useLoad(() => api<{ enabled: boolean }>("/plans/draft"));
  const [byHand, setByHand] = useState(false);
  const { text, setText, review, setReview, busy, error, ask, clear } = drafting;

  if (review) {
    return (
      <PlanReviewForm
        review={review}
        setReview={(change) => setReview((current) => current && change(current))}
        onSaved={(plan) => {
          clear();
          onSaved(plan);
        }}
        onDiscard={() => setReview(null)}
      />
    );
  }
  if (byHand || state?.enabled === false) return <PlanForm onSaved={onSaved} />;

  const label = busy ? "Cody is writing the list…" : "Write the list";
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        void ask();
      }}
    >
      <label>
        What's coming up?
        <textarea
          id="plan-about"
          className="plain-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={2000}
          required
          disabled={busy}
          placeholder="We're going to the coast from June 12 to 19."
        />
      </label>
      <p className="muted small" role="status">
        {busy
          ? "This takes about 15 seconds."
          : "Cody writes a list of tasks to get ready. You change it before anything is saved."}
      </p>
      <ErrorNote error={error} />
      <div className="button-row">
        <CodyButton type="submit" label={label} disabled={busy}>
          {label}
        </CodyButton>
        <button type="button" className="ghost" onClick={() => setByHand(true)} disabled={busy}>
          Make an empty plan
        </button>
      </div>
      <CodyLegend />
    </form>
  );
}

/** Look a draft over: change it, untick tasks, add some, then save the plan. */
export function PlanReviewForm({
  review,
  setReview,
  offer,
  onSaved,
  onDiscard,
}: {
  review: PlanReview;
  setReview: SetReview;
  /** Cody's offer the plan is for, if any. Saving settles it. */
  offer?: { id: number; eventOn: string };
  onSaved: (plan: Plan) => void;
  onDiscard: () => void;
}) {
  const { data: tags } = useTags();
  const today = todayHere();
  // The plan's own fields stay folded, unless nobody knows the day.
  const [editing, setEditing] = useState(review.eventOn === "");
  const [unknownDay] = useState(review.eventOn === "");
  const [openKey, setOpenKey] = useState<number | null>(null);
  const [problem, setProblem] = useState<ReturnType<typeof reviewProblem>>(null);
  const { error, busy, submit } = useSubmit();

  // What stopped the save can be a long way above the button.
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (problem) form.current?.querySelector(".error")?.scrollIntoView({ block: "center" });
  }, [problem]);

  const kept = review.tasks.filter((t) => t.keep);
  const canSuggest = kept.some((t) => t.suggestedId !== null);
  const change = (patch: Partial<PlanReview>) => {
    setProblem(null);
    setReview((r) => ({ ...r, ...patch }));
  };
  const changeTask = (key: number, patch: Partial<ReviewTask>) => {
    setProblem(null);
    setReview((r) => ({
      ...r,
      tasks: r.tasks.map((t) => (t.key === key ? { ...t, ...patch } : t)),
    }));
  };

  function addTask() {
    const task = blankTask();
    setReview((r) => ({ ...r, tasks: [...r.tasks, task] }));
    setOpenKey(task.key);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const found = reviewProblem(review, today);
    setProblem(found);
    if (found) {
      // Open what needs a change, so the message has something to point at.
      if (found.key === null) setEditing(true);
      else setOpenKey(found.key);
      return;
    }
    let saved: Plan | null = null;
    await submit(async () => {
      saved = await send<Plan>("POST", "/plans", { ...planBody(review, today), offer });
    });
    if (saved) onSaved(saved);
  }

  return (
    // The sheet checks its own fields, because most of them are folded away.
    <form className="form" ref={form} onSubmit={save} noValidate>
      {editing ? (
        <>
          {unknownDay && (
            <p>
              <strong>When is it?</strong> Cody doesn't know the day. The tasks count from it.
            </p>
          )}
          <PlanFields value={review} onChange={change} />
          <ErrorNote error={problem?.key === null ? problem.message : null} />
        </>
      ) : (
        <div className="draft-head">
          <div>
            <strong>{review.title}</strong>
            <span className="muted small">
              {PLAN_KIND_LABEL[review.kind]},{" "}
              {planDates({ eventOn: review.eventOn, endsOn: review.endsOn || review.eventOn })}
            </span>
          </div>
          <button type="button" className="ghost small" onClick={() => setEditing(true)}>
            Change
          </button>
        </div>
      )}
      {review.note && <p className="muted small">{review.note}</p>}
      {canSuggest && (
        <label className="inline">
          <input
            id="plan-suggest"
            type="checkbox"
            checked={review.suggest}
            onChange={(e) => change({ suggest: e.target.checked })}
          />
          Suggest who does each
        </label>
      )}
      <ul className="rows">
        {review.tasks.map((task) => (
          <DraftRow
            key={task.key}
            review={review}
            task={task}
            today={today}
            tags={tags ?? []}
            open={openKey === task.key}
            onToggle={() => setOpenKey(openKey === task.key ? null : task.key)}
            change={(patch) => changeTask(task.key, patch)}
            problem={problem?.key === task.key ? problem.message : null}
          />
        ))}
      </ul>
      <div>
        <button type="button" className="ghost small" onClick={addTask}>
          Add a task
        </button>
      </div>
      <ErrorNote error={error} />
      <div className="button-row">
        <button type="submit" className="primary" disabled={busy}>
          Save the plan{withTasks(kept.length)}
        </button>
        <button
          type="button"
          className="ghost"
          disabled={busy}
          onClick={() => {
            if (window.confirm("Throw this list away?")) onDiscard();
          }}
        >
          Start over
        </button>
      </div>
    </form>
  );
}

/**
 * One task: a tick, its name and its day on two lines. Tapping it opens the
 * fields under it, one task at a time.
 */
function DraftRow({
  review,
  task,
  today,
  tags,
  open,
  onToggle,
  change,
  problem,
}: {
  review: PlanReview;
  task: ReviewTask;
  today: string;
  tags: Tag[];
  open: boolean;
  onToggle: () => void;
  change: (patch: Partial<ReviewTask>) => void;
  problem: string | null;
}) {
  const { users, userById } = useSession();
  const id = useId();
  const name = task.title.trim() || "New task";
  const who = userById(personFor(review, task));
  const waits = waitsOf(review, task);
  const steps = task.steps.split("\n").filter((s) => s.trim() !== "").length;
  // Most changes are to the name, the day or the person. The rest stays folded.
  const [more, setMore] = useState(false);
  // A problem can be in the folded part. Typing clears it, and the part stays open.
  if (problem !== null && !more) setMore(true);

  /** Picking another day stops the task from following the event's last day. */
  function setDays(days: TaskDays) {
    const was = daysOf(review, task);
    const sameDay = days.unit === was.unit && days.count === was.count;
    change({ days, ...(sameDay ? {} : { afterEnd: null }) });
  }

  return (
    <li className={`draft-row${task.keep ? "" : " dropped"}`}>
      <input
        id={`${id}-keep`}
        type="checkbox"
        className="proposal-keep"
        checked={task.keep}
        onChange={(e) => change({ keep: e.target.checked })}
        aria-label={`Keep ${name}`}
      />
      <div className="chore-main">
        <button
          type="button"
          className="draft-open"
          aria-expanded={open}
          aria-controls={`${id}-fields`}
          onClick={onToggle}
        >
          <span className="chore-main">
            <span className="chore-title">{name}</span>
            <span className="chore-meta">
              <span>{whenLabel(review, task, today)}</span>
              {who && <span className="tag">{who.name}</span>}
              {steps > 0 && (
                <span className="tag">{steps === 1 ? "1 step" : `${steps} steps`}</span>
              )}
            </span>
            {waits.length > 0 && (
              <span className="muted small">Waits for {waits.map((w) => w.title).join(", ")}</span>
            )}
          </span>
          <Icon name="forward" size={16} />
        </button>
        {open && (
          <div id={`${id}-fields`} className="form draft-fields">
            <label>
              What
              <input
                id={`${id}-title`}
                value={task.title}
                onChange={(e) => change({ title: e.target.value })}
                placeholder="Book the pet sitter"
                maxLength={200}
              />
            </label>
            <TaskDaysFields
              id={id}
              eventOn={review.eventOn}
              value={daysOf(review, task)}
              onChange={setDays}
            />
            <label>
              Who
              <select
                id={`${id}-who`}
                value={personFor(review, task) ?? ""}
                onChange={(e) =>
                  change({ pickedId: e.target.value === "" ? null : Number(e.target.value) })
                }
              >
                <option value="">Nobody yet</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
            {more ? (
              <DraftRowMore
                id={id}
                review={review}
                task={task}
                tags={tags}
                change={change}
                steps={steps}
              />
            ) : (
              <div>
                <button type="button" className="ghost small" onClick={() => setMore(true)}>
                  More: waits, steps, time and tags
                </button>
              </div>
            )}
          </div>
        )}
        <ErrorNote error={problem} />
      </div>
    </li>
  );
}

/** The fields a draft seldom needs changed: what it waits for, steps, time and tags. */
function DraftRowMore({
  id,
  review,
  task,
  tags,
  change,
  steps,
}: {
  id: string;
  review: PlanReview;
  task: ReviewTask;
  tags: Tag[];
  change: (patch: Partial<ReviewTask>) => void;
  /** How many steps it has, for the height of the box. */
  steps: number;
}) {
  const waits = waitsOf(review, task);
  const choices = waitChoices(review, task);
  return (
    <>
      {waits.length + choices.length > 0 && (
        <fieldset className="tag-picker draft-waits">
          <legend>Waits for</legend>
          {waits.map((w) => (
            <button
              key={w.key}
              type="button"
              className="pill on"
              aria-label={`Stop waiting for "${w.title}"`}
              onClick={() => change({ waitsFor: task.waitsFor.filter((key) => key !== w.key) })}
            >
              {w.title}
              <Icon name="close" size={14} />
            </button>
          ))}
          {choices.length > 0 && (
            <select
              id={`${id}-waits`}
              aria-label="Add a task it waits for"
              value=""
              onChange={(e) => change({ waitsFor: [...task.waitsFor, Number(e.target.value)] })}
            >
              <option value="" disabled>
                {waits.length > 0 ? "Add another" : "Nothing"}
              </option>
              {choices.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.title}
                </option>
              ))}
            </select>
          )}
        </fieldset>
      )}
      <label>
        Steps, one on each line
        <textarea
          id={`${id}-steps`}
          className="plain-text"
          value={task.steps}
          onChange={(e) => change({ steps: e.target.value })}
          rows={Math.min(6, Math.max(2, steps + 1))}
        />
      </label>
      <label>
        Minutes it takes (optional)
        <input
          id={`${id}-minutes`}
          type="number"
          inputMode="numeric"
          min={1}
          value={task.minutes}
          onChange={(e) => change({ minutes: e.target.value })}
        />
      </label>
      {tags.length > 0 && (
        <TagPicker tags={tags} value={task.tagIds} onChange={(tagIds) => change({ tagIds })} />
      )}
    </>
  );
}
