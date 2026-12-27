// What a chore or a task is, in one short form: its name, who, where, how often and
// when. The Sunday reset edits a change with it, and people fix what Cody made with it.

import type { ReactNode } from "react";
import { datesFor } from "../../shared/choreDates.ts";
import type { ResetFields } from "../../shared/reset.ts";
import { isTask } from "../../shared/tasks.ts";
import { HowOftenSelect } from "./HowOften.tsx";
import { TaskDateFields, WhenFields } from "./WhenFields.tsx";

export function ChoreFields({
  id,
  value,
  named = true,
  onChange,
  areas,
  people,
  doneLabel,
  busy = false,
  onDone,
  children,
}: {
  /** Starts the id of every field, so two forms never share one. */
  id: string;
  value: ResetFields;
  /** False for one that is there already. The sheet around it has its name. */
  named?: boolean;
  onChange: (value: ResetFields) => void;
  areas: ReadonlyArray<{ id: number; name: string }>;
  people: ReadonlyArray<{ id: number; name: string }>;
  doneLabel: string;
  busy?: boolean;
  onDone: () => void;
  /** Shown above the button, such as an error. */
  children?: ReactNode;
}) {
  const set = (patch: Partial<ResetFields>) => onChange({ ...value, ...patch });
  const numberOf = (picked: string) => (picked === "" ? null : Number(picked));
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onDone();
      }}
    >
      {named && (
        <label>
          What
          <input
            id={`${id}-title`}
            value={value.title}
            onChange={(e) => set({ title: e.target.value })}
            required
            maxLength={200}
          />
        </label>
      )}
      <div className="row">
        <label>
          Who
          <select
            id={`${id}-who`}
            value={value.assigneeId ?? ""}
            onChange={(e) => set({ assigneeId: numberOf(e.target.value) })}
          >
            <option value="">{value.areaId === null ? "Nobody yet" : "The area's owner"}</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Area
          <select
            id={`${id}-area`}
            value={value.areaId ?? ""}
            onChange={(e) => set({ areaId: numberOf(e.target.value) })}
          >
            <option value="">No area</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={`${id}-often`}>
          How often
          <HowOftenSelect
            id={`${id}-often`}
            value={value}
            onChange={(often) =>
              set({
                ...often,
                // A task is never flexible, and it has dates of its own.
                flexible: often.cadence !== "once" && value.flexible,
                ...datesFor(often.cadence, value),
              })
            }
          />
        </label>
      </div>
      {isTask(value) ? (
        <TaskDateFields id={id} value={value} onChange={set} />
      ) : (
        <WhenFields id={id} value={value} onChange={set} />
      )}
      {children}
      <button type="submit" className="primary" disabled={busy}>
        {doneLabel}
      </button>
    </form>
  );
}
