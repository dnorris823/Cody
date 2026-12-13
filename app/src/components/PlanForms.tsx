// The forms for a plan and for the tasks in it (issue 201). The Plans tab, a
// plan's page and a task's own page all open them in a sheet.

import { type FormEvent, useState } from "react";
import { addDays, isYmd } from "../../shared/calendarDates.ts";
import {
  daysFrom,
  offsetLabel,
  PLAN_DAYS_MAX,
  PLAN_KIND_LABEL,
  SHOW_DAYS_DEFAULT,
} from "../../shared/plans.ts";
import {
  type Chore,
  type ChorePlan,
  PLAN_KINDS,
  type Plan,
  type PlanKind,
} from "../../shared/types.ts";
import { send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useSubmit } from "../lib/useSubmit.ts";
import { Sheet } from "./Sheet.tsx";
import { ErrorNote } from "./ui.tsx";

const shortDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

/** Make a plan, or change one when `plan` is set. */
export function PlanForm({ plan, onSaved }: { plan?: Plan; onSaved: (plan: Plan) => void }) {
  const [title, setTitle] = useState(plan?.title ?? "");
  const [kind, setKind] = useState<PlanKind>(plan?.kind ?? "trip");
  const [eventOn, setEventOn] = useState(plan?.eventOn ?? "");
  // Blank for an event of one day.
  const [endsOn, setEndsOn] = useState(plan && plan.endsOn !== plan.eventOn ? plan.endsOn : "");
  const { error, busy, submit } = useSubmit();

  /** A new first day takes the last day with it, so the event keeps its length. */
  function moveTo(day: string) {
    if (endsOn && isYmd(day) && isYmd(eventOn)) setEndsOn(addDays(endsOn, daysFrom(eventOn, day)));
    setEventOn(day);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const body = { title, kind, eventOn, endsOn: endsOn || eventOn };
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
      <label>
        What's coming up
        <input
          id="plan-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Beach trip"
          required
          maxLength={200}
        />
      </label>
      <label>
        What kind
        <select id="plan-kind" value={kind} onChange={(e) => setKind(e.target.value as PlanKind)}>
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
            value={eventOn}
            onChange={(e) => moveTo(e.target.value)}
            required
          />
        </label>
        <label>
          Last day (optional)
          <input
            id="plan-ends-on"
            type="date"
            value={endsOn}
            min={eventOn || undefined}
            onChange={(e) => setEndsOn(e.target.value)}
          />
        </label>
      </div>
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

type Unit = "weeks-before" | "days-before" | "day" | "days-after" | "date";

const UNIT_LABEL: Record<Unit, string> = {
  "weeks-before": "Weeks before",
  "days-before": "Days before",
  day: "On the day",
  "days-after": "Days after",
  date: "On a date",
};

/** When a plan's task is due and shows, as the form holds it while someone types. */
interface TaskDays {
  unit: Unit;
  /** How many weeks or days. Ignored for `day` and `date`. */
  count: string;
  /** The exact date, for `date`. */
  date: string;
  showDays: string;
}

const NEW_TASK: TaskDays = {
  unit: "weeks-before",
  count: "1",
  date: "",
  showDays: String(SHOW_DAYS_DEFAULT),
};

function taskDaysOf(plan: ChorePlan, dueOn: string | null): TaskDays {
  const { dueOffset, showDays } = plan;
  const base = { ...NEW_TASK, date: dueOn ?? "", showDays: String(showDays) };
  if (dueOffset === null) return { ...base, unit: "date" };
  if (dueOffset === 0) return { ...base, unit: "day" };
  if (dueOffset > 0) return { ...base, unit: "days-after", count: String(dueOffset) };
  return dueOffset % 7 === 0
    ? { ...base, unit: "weeks-before", count: String(-dueOffset / 7) }
    : { ...base, unit: "days-before", count: String(-dueOffset) };
}

/** What the server takes: days from the event, or an exact date. */
function taskDaysInput(days: TaskDays) {
  const showDays = Number(days.showDays);
  if (days.unit === "date") return { dueOffset: null, dueOn: days.date, showDays };
  const n = Number(days.count);
  const dueOffset = {
    "weeks-before": -7 * n,
    "days-before": -n,
    day: 0,
    "days-after": n,
  }[days.unit];
  // `-7 * 0` is -0, which JSON writes as 0.
  return { dueOffset, showDays };
}

/** "Due May 22, 2027. Shows from May 15, 2027." Null while a field is blank. */
function taskDaysHint(days: TaskDays, eventOn: string): string | null {
  if (days.showDays === "" || (days.unit !== "day" && days.unit !== "date" && days.count === "")) {
    return null;
  }
  const { dueOffset, showDays } = taskDaysInput(days);
  const dueOn = dueOffset === null ? days.date : addDays(eventOn, dueOffset);
  if (!isYmd(dueOn)) return null;
  return `Due ${shortDay(dueOn)}. Shows from ${shortDay(addDays(dueOn, -showDays))}.`;
}

function TaskDaysFields({
  id,
  eventOn,
  value,
  onChange,
}: {
  /** Starts the id of every field. */
  id: string;
  eventOn: string;
  value: TaskDays;
  onChange: (value: TaskDays) => void;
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
            {(Object.keys(UNIT_LABEL) as Unit[]).map((u) => (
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
          Show it this many days early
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
      <p className="muted small">{taskDaysHint(value, eventOn) ?? "Pick when it's due."}</p>
    </>
  );
}

/** Add one task to a plan. It stays open, so a list of them goes in quickly. */
export function AddPlanTask({ plan }: { plan: Plan }) {
  const { users } = useSession();
  const [title, setTitle] = useState("");
  const [days, setDays] = useState<TaskDays>(NEW_TASK);
  const [assigneeId, setAssigneeId] = useState("");
  const [added, setAdded] = useState<string | null>(null);
  const { error, busy, submit } = useSubmit();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ok = await submit(() =>
      send("POST", "/chores", {
        title,
        areaId: null,
        assigneeId: assigneeId === "" ? null : Number(assigneeId),
        cadence: "once",
        planId: plan.id,
        ...taskDaysInput(days),
      }),
    );
    if (!ok) return;
    setAdded(title.trim());
    setTitle("");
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
      <label>
        Who
        <select
          id="plan-task-who"
          value={assigneeId}
          onChange={(e) => setAssigneeId(e.target.value)}
        >
          <option value="">Nobody yet</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </label>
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
