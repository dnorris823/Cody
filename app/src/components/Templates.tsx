// Plan templates on screen (issue 203): the sheet behind the Plans tab's Templates
// button, the form for one, and saving a plan back as a template. New plan's own
// buttons for them are in PlanDraft.tsx.

import { type FormEvent, useId, useState } from "react";
import { PLAN_KIND_LABEL, withTasks } from "../../shared/plans.ts";
import { draftFromTemplate } from "../../shared/planTemplates.ts";
import {
  PLAN_KINDS,
  type Plan,
  type PlanKind,
  type PlanTemplate,
  type TemplateChange,
} from "../../shared/types.ts";
import { api, send } from "../lib/api.ts";
import { type PlanReview, startReview, templateBody, templateProblem } from "../lib/planReview.ts";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { DraftTasks, usePlanTemplates } from "./PlanDraft.tsx";
import { Sheet } from "./Sheet.tsx";
import { Empty, ErrorNote } from "./ui.tsx";

/** The Plans tab's Templates sheet: every template, and the form for one at a time. */
export function TemplatesSheet({ onClose }: { onClose: () => void }) {
  const { data: templates, error } = usePlanTemplates();
  const [editing, setEditing] = useState<PlanTemplate | null>(null);

  if (editing !== null) {
    return (
      <Sheet title={`${editing.title} template`} onClose={onClose}>
        <TemplateForm template={editing} onDone={() => setEditing(null)} />
      </Sheet>
    );
  }
  return (
    <Sheet title="Templates" onClose={onClose}>
      <p className="muted small">
        A template is a list of tasks to start a plan from. To make one, open a plan and tap Save as
        a template.
      </p>
      <ErrorNote error={error} />
      {templates?.length === 0 && <Empty>No templates yet.</Empty>}
      <ul className="rows tag-list">
        {templates?.map((template) => (
          <li key={template.id} className="tag-row">
            <div className="tag-row-main">
              <strong>{template.title}</strong>
              <span className="muted small">{aboutTemplate(template)}</span>
            </div>
            <button
              type="button"
              className="ghost small"
              onClick={() => setEditing(template)}
              aria-label={`Edit the ${template.title} template`}
            >
              Edit
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** "12 tasks", with the kind first when the name doesn't say it. */
function aboutTemplate({ title, kind, tasks }: PlanTemplate): string {
  const count = tasks.length === 1 ? "1 task" : `${tasks.length} tasks`;
  const label = PLAN_KIND_LABEL[kind];
  return title.toLowerCase().includes(label.toLowerCase()) ? count : `${label}, ${count}`;
}

/** Change a template's name, kind and tasks, or remove it. */
function TemplateForm({ template, onDone }: { template: PlanTemplate; onDone: () => void }) {
  const [review, setReview] = useState<PlanReview>(() =>
    startReview(draftFromTemplate(template), false),
  );
  const [openKey, setOpenKey] = useState<number | null>(null);
  const [problem, setProblem] = useState<ReturnType<typeof templateProblem>>(null);
  const { error, busy, submit } = useSubmit();
  const change = (next: (review: PlanReview) => PlanReview) => {
    setProblem(null);
    setReview(next);
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    const found = templateProblem(review);
    setProblem(found);
    if (found) {
      if (found.key !== null) setOpenKey(found.key);
      return;
    }
    const body = templateBody(review);
    if (await submit(() => send("PUT", `/plan-templates/${template.id}`, body))) onDone();
  }

  async function remove() {
    if (!window.confirm(`Remove the ${template.title} template? Plans made from it stay.`)) return;
    if (await submit(() => send("DELETE", `/plan-templates/${template.id}`))) onDone();
  }

  return (
    // The form checks its own fields, because a task's are folded away.
    <form className="form" onSubmit={save} noValidate>
      <label>
        Name
        <input
          id="template-title"
          value={review.title}
          onChange={(e) => change((r) => ({ ...r, title: e.target.value }))}
          maxLength={200}
        />
      </label>
      <label>
        What kind
        <select
          id="template-kind"
          value={review.kind}
          onChange={(e) => change((r) => ({ ...r, kind: e.target.value as PlanKind }))}
        >
          {PLAN_KINDS.map((k) => (
            <option key={k} value={k}>
              {PLAN_KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
      <DraftTasks
        review={review}
        setReview={change}
        openKey={openKey}
        setOpenKey={setOpenKey}
        problem={problem}
        template
      />
      <ErrorNote error={problem?.key === null ? problem.message : error} />
      <div className="button-row">
        <button type="submit" className="primary" disabled={busy}>
          Save
        </button>
        <button type="button" className="ghost" onClick={onDone} disabled={busy}>
          Back
        </button>
        <button type="button" className="secondary danger" onClick={remove} disabled={busy}>
          Remove this template
        </button>
      </div>
    </form>
  );
}

/**
 * Keep a plan's tasks for next time: update the template it came from, or save a
 * new one. `onSaved` gets a sentence to show. The plan's page opens this in a sheet.
 */
export function SaveTemplate({
  plan,
  onSaved,
}: {
  plan: Plan;
  onSaved: (message: string) => void;
}) {
  const [asNew, setAsNew] = useState(plan.template === null);
  return asNew ? (
    <NewTemplate plan={plan} onSaved={onSaved} />
  ) : (
    <UpdateTemplate plan={plan} onSaved={onSaved} onNew={() => setAsNew(true)} />
  );
}

function NewTemplate({ plan, onSaved }: { plan: Plan; onSaved: (message: string) => void }) {
  const [title, setTitle] = useState(plan.title);
  const { error, busy, submit } = useSubmit();

  async function save(event: FormEvent) {
    event.preventDefault();
    const name = title.trim();
    if (await submit(() => send("POST", `/plans/${plan.id}/template`, { title: name }))) {
      onSaved(`Saved. New plan now offers ${name}.`);
    }
  }

  return (
    <form className="form" onSubmit={save}>
      <label>
        Name
        <input
          id="new-template-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Beach trip"
          required
          maxLength={200}
        />
      </label>
      <p className="muted small">
        It keeps the tasks, how long before the event each one is, and their steps, tags and waits.
        It doesn't keep dates or people.
      </p>
      <ErrorNote error={error} />
      <button type="submit" className="primary" disabled={busy}>
        Save the template{withTasks(plan.tasks)}
      </button>
    </form>
  );
}

const ACTION: Record<TemplateChange["action"], string> = {
  add: "New",
  change: "Different",
  remove: "Goes away",
};

/** What the plan would change in its template, each with a tick. */
function UpdateTemplate({
  plan,
  onSaved,
  onNew,
}: {
  plan: Plan;
  onSaved: (message: string) => void;
  onNew: () => void;
}) {
  const id = useId();
  const { data, error: loadError } = useLoad(() =>
    api<{ template: PlanTemplate; changes: TemplateChange[] }>(
      `/plans/${plan.id}/template-changes`,
    ),
  );
  const [chosen, setLeaveOut] = useState<readonly string[] | null>(null);
  const { error, busy, submit } = useSubmit();
  if (!data) return <ErrorNote error={loadError} />;
  const { template, changes } = data;
  // Closing a plan took out what was left in it. That says nothing about next time, so
  // a closed plan removes no task from its template unless someone ticks it.
  const removed = plan.closedAt === null ? [] : changes.filter((c) => c.action === "remove");
  const leaveOut = chosen ?? removed.map((c) => c.key);
  const ticked = changes.filter((c) => !leaveOut.includes(c.key)).length;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (await submit(() => send("PUT", `/plans/${plan.id}/template`, { leaveOut }))) {
      onSaved(`Updated the ${template.title} template.`);
    }
  }

  return (
    <form className="form" onSubmit={save}>
      <p>
        {changes.length === 0
          ? `This plan came from ${template.title}, and they still match.`
          : `This plan came from ${template.title}. Tick what should change there.`}
      </p>
      {changes.length > 0 && (
        <ul className="rows">
          {changes.map((change, i) => (
            <li key={change.key} className="draft-row">
              <label className="template-change" htmlFor={`${id}-${i}`}>
                <input
                  id={`${id}-${i}`}
                  type="checkbox"
                  checked={!leaveOut.includes(change.key)}
                  onChange={(e) =>
                    setLeaveOut(
                      e.target.checked
                        ? leaveOut.filter((key) => key !== change.key)
                        : [...leaveOut, change.key],
                    )
                  }
                />
                <span className="chore-main">
                  <span className="chore-title">{change.title}</span>
                  <span className="muted small">
                    {[ACTION[change.action], ...change.details].join(". ")}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <ErrorNote error={error} />
      <div className="button-row">
        {changes.length > 0 && (
          <button type="submit" className="primary" disabled={busy || ticked === 0}>
            Update {template.title}
          </button>
        )}
        <button type="button" className="ghost" onClick={onNew} disabled={busy}>
          Save as a new template
        </button>
      </div>
    </form>
  );
}
