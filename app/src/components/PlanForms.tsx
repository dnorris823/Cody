// The forms for a plan and for the tasks in it (issue 201). The Plans page, a
// plan's page and a task's own page all open them in a sheet.

import { type FormEvent, useState } from "react";
import { addDays, isYmd } from "../../shared/calendarDates.ts";
import { daysFrom, offsetLabel, PLAN_DAYS_MAX, PLAN_KIND_LABEL } from "../../shared/plans.ts";
import {
  type Chore,
  type ChorePlan,
  PLAN_KINDS,
  type Plan,
  type PlanKind,
} from "../../shared/types.ts";
import { send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import {
  NEW_TASK,
  type TaskDays,
  taskDaysInput,
  taskDaysOf,
  UNIT_LABEL,
  type Unit,
} from "../lib/taskDays.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { DescriptionBox } from "./Description.tsx";
import { Sheet } from "./Sheet.tsx";
import { ErrorNote } from "./ui.tsx";
import { WhoPicker, whoInput } from "./WhoPicker.tsx";

const shortDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

/** What a plan is, as a form holds it while someone types. */
export interface PlanFieldValues {
  title: string;
  kind: PlanKind;
  eventOn: string;
  /** Blank for an event of one day. */
  endsOn: string;
}

/** The fields for a plan itself: what it is, what kind, and its days. */
export function PlanFields({
  value,
  named = true,
  onChange: change,
}: {
  /** False for a plan that is there already. Its page has its name. */
  named?: boolean;
  value: PlanFieldValues;
  onChange: (patch: Partial<PlanFieldValues>) => void;
}) {
  /** A new first day takes the last day with it, so the event keeps its length. */
  function moveTo(day: string) {
    const { eventOn, endsOn } = value;
    const moves = endsOn && isYmd(day) && isYmd(eventOn);
    change({
      eventOn: day,
      ...(moves ? { endsOn: addDays(endsOn, daysFrom(eventOn, day)) } : {}),
    });
  }

  return (
    <>
      {named && (
        <label>
          What's coming up
          <input
            id="plan-title"
            value={value.title}
            onChange={(e) => change({ title: e.target.value })}
            placeholder="Beach trip"
            required
            maxLength={200}
          />
        </label>
      )}
      <label>
        What kind
        <select
          id="plan-kind"
          value={value.kind}
          onChange={(e) => change({ kind: e.target.value as PlanKind })}
        >
          {PLAN_KINDS.map((k) => (
            <option key={k} value={k}>
              {PLAN_KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
      <div className="row">
        <label>
          The day, or the first day
          <input
            id="plan-event-on"
            type="date"
            value={value.eventOn}
            onChange={(e) => moveTo(e.target.value)}
            required
          />
        </label>
        <label>
          Last day (optional)
          <input
            id="plan-ends-on"
            type="date"
            value={value.endsOn}
            min={value.eventOn || undefined}
            onChange={(e) => change({ endsOn: e.target.value })}
          />
        </label>
      </div>
    </>
  );
}

/** Make a plan, or change one when `plan` is set. */
export function PlanForm({ plan, onSaved }: { plan?: Plan; onSaved: (plan: Plan) => void }) {
  const [value, setValue] = useState<PlanFieldValues>({
    title: plan?.title ?? "",
    kind: plan?.kind ?? "trip",
    eventOn: plan?.eventOn ?? "",
    endsOn: plan && plan.endsOn !== plan.eventOn ? plan.endsOn : "",
  });
  const { error, busy, submit } = useSubmit();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const { title, ...rest } = value;
    const body = {
      ...rest,
      ...(plan ? {} : { title }),
      endsOn: value.endsOn || value.eventOn,
    };
    let saved: Plan | null = null;
    await submit(async () => {
      saved = plan
        ? await send<Plan>("PATCH", `/plans/${plan.id}`, body)
        : await send<Plan>("POST", "/plans", body);
    });
    if (saved) onSaved(saved);
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <PlanFields
        value={value}
        named={!plan}
        onChange={(patch) => setValue((v) => ({ ...v, ...patch }))}
      />
      {plan && (
        <p className="muted small">
          A new first day moves every unfinished task that counts from it. Tasks with an exact date
          stay.
        </p>
      )}
      <ErrorNote error={error} />
      <button type="submit" className="primary" disabled={busy}>
        {plan ? "Save" : "Make the plan"}
      </button>
    </form>
  );
}

/** "Due May 22, 2027. Shows from May 15, 2027." Null while a field is blank. */
function taskDaysHint(days: TaskDays, eventOn: string): string | null {
  if (days.showDays === "" || (days.unit !== "day" && days.unit !== "date" && days.count === "")) {
    return null;
  }
  // A draft can have no day yet.
  if (days.unit !== "date" && !isYmd(eventOn)) return null;
  const { dueOffset, showDays } = taskDaysInput(days);
  const dueOn = dueOffset === null ? days.date : addDays(eventOn, dueOffset);
  if (!isYmd(dueOn)) return null;
  return `Due ${shortDay(dueOn)}. Shows from ${shortDay(addDays(dueOn, -showDays))}.`;
}

/** The fields for when a plan's task is due and shows. `eventOn` may be blank. */
export function TaskDaysFields({
  id,
  eventOn,
  value,
  onChange,
  template = false,
}: {
  /** Starts the id of every field. */
  id: string;
  eventOn: string;
  value: TaskDays;
  onChange: (value: TaskDays) => void;
  /** For a template's task, which counts from any event and has no exact date. */
  template?: boolean;
}) {
  const change = (patch: Partial<TaskDays>) => onChange({ ...value, ...patch });
  const counted = value.unit !== "day" && value.unit !== "date";
  return (
    <>
      <div className="row">
        <label>
          Due
          <select
            id={`${id}-unit`}
            value={value.unit}
            onChange={(e) => change({ unit: e.target.value as Unit })}
          >
            {(Object.keys(UNIT_LABEL) as Unit[])
              .filter((u) => !(template && u === "date"))
              .map((u) => (
                <option key={u} value={u}>
                  {UNIT_LABEL[u]}
                </option>
              ))}
          </select>
        </label>
        {counted && (
          <label>
            How many
            <input
              id={`${id}-count`}
              type="number"
              inputMode="numeric"
              min={1}
              max={value.unit === "weeks-before" ? Math.floor(PLAN_DAYS_MAX / 7) : PLAN_DAYS_MAX}
              value={value.count}
              onChange={(e) => change({ count: e.target.value })}
              required
            />
          </label>
        )}
        {value.unit === "date" && (
          <label>
            Date
            <input
              id={`${id}-date`}
              type="date"
              value={value.date}
              onChange={(e) => change({ date: e.target.value })}
              required
            />
          </label>
        )}
        <label>
          Days early to show it
          <input
            id={`${id}-show-days`}
            type="number"
            inputMode="numeric"
            min={0}
            max={PLAN_DAYS_MAX}
            value={value.showDays}
            onChange={(e) => change({ showDays: e.target.value })}
            required
          />
        </label>
      </div>
      {!template && (
        <p className="muted small">{taskDaysHint(value, eventOn) ?? "Pick when it's due."}</p>
      )}
    </>
  );
}

/** Add one task to a plan. It stays open, so a list of them goes in quickly. */
export function AddPlanTask({ plan }: { plan: Plan }) {
  const [title, setTitle] = useState("");
  const [days, setDays] = useState<TaskDays>(NEW_TASK);
  const [whoIds, setWhoIds] = useState<number[]>([]);
  const [description, setDescription] = useState("");
  const [added, setAdded] = useState<string | null>(null);
  const { error, busy, submit } = useSubmit();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ok = await submit(() =>
      send("POST", "/chores", {
        title,
        areaId: null,
        ...whoInput(whoIds),
        description: description.trim() || null,
        cadence: "once",
        planId: plan.id,
        ...taskDaysInput(days),
      }),
    );
    if (!ok) return;
    setAdded(title.trim());
    setTitle("");
    setDescription("");
    document.getElementById("plan-task-title")?.focus();
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>
        What
        <input
          id="plan-task-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Book the pet sitter"
          required
          maxLength={200}
        />
      </label>
      <TaskDaysFields id="plan-task" eventOn={plan.eventOn} value={days} onChange={setDays} />
      <label htmlFor="plan-task-description">
        Description (optional)
        <DescriptionBox id="plan-task-description" value={description} onChange={setDescription} />
      </label>
      <div className="field">
        <span>Who</span>
        <WhoPicker label="Who" value={whoIds} onChange={setWhoIds} />
      </div>
      <ErrorNote error={error} />
      <p className="muted small" role="status">
        {added === null
          ? "Steps, tags and the rest are on the task's own page."
          : `Added "${added}". Add another, or close this.`}
      </p>
      <button type="submit" className="primary" disabled={busy}>
        Add task
      </button>
    </form>
  );
}

/** On a task's own page: when its plan needs it, as a button that opens the form. */
export function PlanTaskWhen({
  chore,
  plan,
  disabled,
  onSave,
}: {
  chore: Chore;
  plan: ChorePlan;
  disabled: boolean;
  /** Resolves true once saved. On false the sheet stays open. */
  onSave: (days: ReturnType<typeof taskDaysInput>) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<TaskDays | null>(null);
  const [failed, setFailed] = useState(false);
  const label =
    plan.dueOffset === null
      ? `Due ${shortDay(chore.dueOn ?? plan.eventOn)}`
      : offsetLabel(plan.dueOffset);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (draft === null) return;
    const saved = await onSave(taskDaysInput(draft));
    setFailed(!saved);
    if (saved) setDraft(null);
  }

  return (
    <>
      <button
        type="button"
        className="secondary"
        aria-label={`When to do "${chore.title}": ${label}. Change`}
        onClick={() => {
          setFailed(false);
          setDraft(taskDaysOf(plan, chore.dueOn));
        }}
        disabled={disabled}
      >
        {label}
      </button>
      {draft !== null && (
        <Sheet title="When to do it" onClose={() => setDraft(null)}>
          <form className="form" onSubmit={save}>
            <TaskDaysFields
              id={`when-${chore.id}`}
              eventOn={plan.eventOn}
              value={draft}
              onChange={setDraft}
            />
            <ErrorNote error={failed ? "That didn't save. Check the days and try again." : null} />
            <button type="submit" className="primary" disabled={disabled}>
              Save
            </button>
          </form>
        </Sheet>
      )}
    </>
  );
}
