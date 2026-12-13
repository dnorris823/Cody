// The sheet behind "Close the plan" (issue 204), from the Summary card and the plan's
// page. What to do with each task is kept here until the plan closes, so a template
// saved from the sheet still has every task. Closing saves it all as one change.

import { useState } from "react";
import { byPlanOrder, leftoversLabel } from "../../shared/plans.ts";
import { isFinished } from "../../shared/tasks.ts";
import type { Chore, Plan, TemplateChange } from "../../shared/types.ts";
import { api, send } from "../lib/api.ts";
import { stateClass } from "../lib/late.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { CheckButton } from "./ChoreRow.tsx";
import { Sheet } from "./Sheet.tsx";
import { SaveTemplate } from "./Templates.tsx";
import { Empty, ErrorNote } from "./ui.tsx";
import { markDone } from "./WelcomeBack.tsx";

type Answer = "keep" | "drop";

export function ClosePlan({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const { data: chores, error: loadError } = useLoad(() => api<Chore[]>("/chores"));
  const [answers, setAnswers] = useState<Readonly<Record<number, Answer>>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const { error, busy, submit } = useSubmit();

  if (saving) {
    return (
      <Sheet title={templateTitle(plan)} onClose={onClose}>
        <SaveTemplate
          plan={plan}
          onSaved={(message) => {
            setSaved(message);
            setSaving(false);
          }}
        />
        <div className="button-row">
          <button type="button" className="ghost" onClick={() => setSaving(false)}>
            Back
          </button>
        </div>
      </Sheet>
    );
  }

  const left = chores?.filter((c) => c.plan?.id === plan.id && !isFinished(c)).sort(byPlanOrder);
  const keep = (left ?? []).filter((c) => answers[c.id] === "keep").map((c) => c.id);
  const did = leftoversLabel((left?.length ?? 0) - keep.length, keep.length);

  async function close() {
    if (await submit(() => send("POST", `/plans/${plan.id}/close`, { keep }))) onClose();
  }

  return (
    <Sheet title={`Close ${plan.title}`} onClose={onClose}>
      <ErrorNote error={loadError} />
      {left && (
        <div className="form">
          {left.length === 0 ? (
            <Empty>Nothing is left to do.</Empty>
          ) : (
            <>
              <p className="muted small">
                Tap the box if it got done. A task you keep goes on your lists, with no due day.
              </p>
              <ul className="rows">
                {left.map((task) => (
                  <LeftoverRow
                    key={task.id}
                    task={task}
                    answer={answers[task.id] ?? null}
                    onAnswer={(answer) => setAnswers((all) => ({ ...all, [task.id]: answer }))}
                  />
                ))}
              </ul>
            </>
          )}
          {saved !== null ? (
            <p className="muted small" role="status">
              {saved}
            </p>
          ) : plan.template === null ? (
            plan.tasks > 0 && (
              <TemplateOffer
                says="Doing this again some day? Save the list first."
                action="Save as a template"
                onOpen={() => setSaving(true)}
              />
            )
          ) : (
            <TemplateUpdateOffer plan={plan} onOpen={() => setSaving(true)} />
          )}
          <ErrorNote error={error} />
          <div className="button-row">
            <button type="button" className="primary" disabled={busy} onClick={close}>
              Close the plan
            </button>
          </div>
          {did && (
            <p className="muted small" role="status">
              This {did.replace("dropped", "drops").replace("kept", "keeps")}.
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}

const templateTitle = (plan: Plan) =>
  plan.template === null ? "Save as a template" : `Update ${plan.template.title}`;

function LeftoverRow({
  task,
  answer,
  onAnswer,
}: {
  task: Chore;
  answer: Answer | null;
  onAnswer: (answer: Answer) => void;
}) {
  const { userById } = useSession();
  const { error, busy, submit } = useSubmit();
  const who = userById(task.effectiveAssigneeId);
  const choice = (value: Answer, label: string) => (
    <button
      type="button"
      aria-pressed={answer === value}
      aria-label={`${label}: ${task.title}`}
      onClick={() => onAnswer(value)}
    >
      {label}
    </button>
  );
  return (
    <li className={`chore ${stateClass(task, todayHere())}`}>
      <CheckButton chore={task} busy={busy} onDone={() => submit(() => markDone(task.id))} />
      <div className="chore-main">
        <span className="chore-title">{task.title}</span>
        {who && (
          <span className="chore-meta">
            <span className="tag">{who.name}</span>
          </span>
        )}
        {error && <span className="error small">{error}</span>}
      </div>
      <div className="chore-side">
        <div className="segmented">
          {choice("drop", "Drop it")}
          {choice("keep", "Keep it")}
        </div>
      </div>
    </li>
  );
}

function TemplateOffer({
  says,
  action,
  onOpen,
}: {
  says: string;
  action: string;
  onOpen: () => void;
}) {
  return (
    <div className="close-template">
      <p className="small">{says}</p>
      <button type="button" className="secondary" onClick={onOpen}>
        {action}
      </button>
    </div>
  );
}

/** What this plan would change in the template it came from. Nothing while they match. */
function TemplateUpdateOffer({ plan, onOpen }: { plan: Plan; onOpen: () => void }) {
  const { data } = useLoad(() =>
    api<{ changes: TemplateChange[] }>(`/plans/${plan.id}/template-changes`),
  );
  const n = data?.changes.length ?? 0;
  if (n === 0 || plan.template === null) return null;
  return (
    <TemplateOffer
      says={`This went differently from the ${plan.template.title} template in ${n === 1 ? "1 place" : `${n} places`}.`}
      action="Update the template"
      onOpen={onOpen}
    />
  );
}
