// When a repeating chore runs: always, between exact dates, or for part of
// every year (issue 196). When to do a task: the day it shows from and the day
// it is due by (issue 197). The add forms, Tell Cody and the sheet on the
// chore's own page all use these fields.

import { type FormEvent, useId, useState } from "react";
import {
  ALWAYS,
  type ChoreDates,
  closedLabel,
  datesFor,
  seasonMonthDays,
  taskWhenLabel,
  whenLabel,
} from "../../shared/choreDates.ts";
import { dueByLabel, isTask, type TaskDates } from "../../shared/tasks.ts";
import type { Chore } from "../../shared/types.ts";
import { todayHere } from "../lib/points.ts";
import { Sheet } from "./Sheet.tsx";
import { ErrorNote } from "./ui.tsx";

/** Which of the three choices is picked. */
type When = "always" | "dates" | "season";

const WHEN_LABEL: Record<When, string> = {
  always: "Always",
  dates: "Between dates",
  season: "Part of the year",
};

const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Date(Date.UTC(2028, i, 1, 12)).toLocaleDateString("en-US", {
    month: "long",
    timeZone: "UTC",
  }),
);

const two = (n: number) => String(n).padStart(2, "0");

function whenOf(dates: ChoreDates): When {
  if (dates.seasonFrom !== null) return "season";
  return dates.startsOn !== null || dates.endsOn !== null ? "dates" : "always";
}

/**
 * "Starts April 1" or "Ended", for a chore outside its dates or season. "Shows
 * from April 1" and "Due Friday" for a task.
 */
export function WhenTags({ chore }: { chore: Chore }) {
  const closed = closedLabel(chore, todayHere());
  const due = dueByLabel(chore, todayHere());
  return (
    <>
      {closed && <span className="tag">{closed}</span>}
      {due && <span className="tag">{due}</span>}
    </>
  );
}

/** "Show from" and "Due by", for a task. Both are optional. */
export function TaskDateFields({
  id,
  value,
  onChange,
}: {
  /** Starts the id of both fields. */
  id: string;
  value: TaskDates;
  onChange: (value: ChoreDates) => void;
}) {
  const change = (patch: Partial<TaskDates>) =>
    onChange(datesFor("once", { startsOn: value.startsOn, dueOn: value.dueOn, ...patch }));
  return (
    <>
      <div className="row">
        <label>
          Show from (optional)
          <input
            id={`${id}-show-from`}
            type="date"
            value={value.startsOn ?? ""}
            max={value.dueOn ?? undefined}
            onChange={(e) => change({ startsOn: e.target.value || null })}
          />
        </label>
        <label>
          Due by (optional)
          <input
            id={`${id}-due-by`}
            type="date"
            value={value.dueOn ?? ""}
            min={value.startsOn ?? undefined}
            onChange={(e) => change({ dueOn: e.target.value || null })}
          />
        </label>
      </div>
      <p className="muted small">
        It stays off your evening list until the first day. It's late only after the second.
      </p>
    </>
  );
}

export function WhenFields({
  id,
  value,
  onChange,
  required = true,
}: {
  /** Starts the id of every field. */
  id: string;
  value: ChoreDates;
  onChange: (value: ChoreDates) => void;
  /** False while the row won't be saved, so a blank date doesn't block the form. */
  required?: boolean;
}) {
  // Kept apart from the value, so clearing both dates doesn't hide the fields.
  const [when, setWhen] = useState<When>(() => whenOf(value));

  function pick(next: When) {
    setWhen(next);
    if (next === "always") onChange(ALWAYS);
    if (next === "dates") onChange({ ...ALWAYS, startsOn: todayHere() });
    if (next === "season") onChange({ ...ALWAYS, seasonFrom: "04-01", seasonTo: "10-31" });
  }

  // The change fields build on ALWAYS, so a task's due day never gets in here.
  const exact = (change: Partial<ChoreDates>) =>
    onChange({ ...ALWAYS, startsOn: value.startsOn, endsOn: value.endsOn, ...change });
  const season = (change: Partial<ChoreDates>) =>
    onChange({ ...ALWAYS, seasonFrom: value.seasonFrom, seasonTo: value.seasonTo, ...change });

  return (
    <>
      <label>
        When
        <select id={`${id}-when`} value={when} onChange={(e) => pick(e.target.value as When)}>
          {(Object.keys(WHEN_LABEL) as When[]).map((w) => (
            <option key={w} value={w}>
              {WHEN_LABEL[w]}
            </option>
          ))}
        </select>
      </label>
      {when === "dates" && (
        <>
          <div className="row">
            <label>
              First day
              <input
                id={`${id}-starts-on`}
                type="date"
                value={value.startsOn ?? ""}
                onChange={(e) => exact({ startsOn: e.target.value || null })}
                required={required && value.endsOn === null}
              />
            </label>
            <label>
              Last day
              <input
                id={`${id}-ends-on`}
                type="date"
                value={value.endsOn ?? ""}
                min={value.startsOn ?? undefined}
                onChange={(e) => exact({ endsOn: e.target.value || null })}
                required={required && value.startsOn === null}
              />
            </label>
          </div>
          <p className="muted small">Leave one blank for no limit. Both days count.</p>
        </>
      )}
      {when === "season" && value.seasonFrom !== null && value.seasonTo !== null && (
        <>
          <div className="month-days">
            <MonthDayPicker
              id={`${id}-season-from`}
              label="First day"
              value={value.seasonFrom}
              onChange={(seasonFrom) => season({ seasonFrom })}
            />
            <MonthDayPicker
              id={`${id}-season-to`}
              label="Last day"
              value={value.seasonTo}
              onChange={(seasonTo) => season({ seasonTo })}
            />
          </div>
          <p className="muted small">Comes back every year. Both days count.</p>
        </>
      )}
    </>
  );
}

/** A day of the year with no year, as a month and a day. */
function MonthDayPicker({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  /** MM-DD. */
  value: string;
  onChange: (value: string) => void;
}) {
  const labelId = useId();
  const [month, day] = value.split("-").map(Number) as [number, number];
  // A shorter month keeps the day it can, so January 31 becomes February 29.
  const change = (m: number, d: number) =>
    onChange(`${two(m)}-${two(Math.min(d, seasonMonthDays(m)))}`);

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset brings its own border and layout
    <div className="field" role="group" aria-labelledby={labelId}>
      <span id={labelId}>{label}</span>
      <span className="month-day">
        <select
          id={`${id}-month`}
          aria-label="Month"
          value={month}
          onChange={(e) => change(Number(e.target.value), day)}
        >
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </select>
        <select
          id={`${id}-day`}
          aria-label="Day"
          value={day}
          onChange={(e) => change(month, Number(e.target.value))}
        >
          {Array.from({ length: seasonMonthDays(month) }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </span>
    </div>
  );
}

/** The chore page's setting: a button with the current choice, which opens the form. */
export function WhenSetting({
  chore,
  disabled,
  onSave,
}: {
  chore: Chore;
  disabled: boolean;
  /** Resolves true once saved. On false the sheet stays open. */
  onSave: (dates: ChoreDates) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<ChoreDates | null>(null);
  const [failed, setFailed] = useState(false);
  const task = isTask(chore);
  const label = task ? taskWhenLabel(chore) : whenLabel(chore);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (draft === null) return;
    const saved = await onSave(draft);
    setFailed(!saved);
    if (saved) setDraft(null);
  }

  return (
    <>
      <button
        type="button"
        className="secondary"
        aria-label={
          task
            ? `When to do "${chore.title}": ${label}. Change`
            : `When "${chore.title}" runs: ${label}. Change`
        }
        onClick={() => {
          setFailed(false);
          setDraft(datesFor(chore.cadence, chore));
        }}
        disabled={disabled}
      >
        {label}
      </button>
      {draft !== null && (
        <Sheet title={task ? "When to do it" : "When it runs"} onClose={() => setDraft(null)}>
          <form className="form" onSubmit={save}>
            {task ? (
              <TaskDateFields id={`when-${chore.id}`} value={draft} onChange={setDraft} />
            ) : (
              <WhenFields id={`when-${chore.id}`} value={draft} onChange={setDraft} />
            )}
            <ErrorNote error={failed ? "That didn't save. Check the dates and try again." : null} />
            <button type="submit" className="primary" disabled={disabled}>
              Save
            </button>
          </form>
        </Sheet>
      )}
    </>
  );
}
