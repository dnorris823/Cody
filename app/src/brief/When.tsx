// When a brief comes: on its own, only when asked, or never, and on which days.

import { useId } from "react";
import { type BriefForm, type BriefPage, daysOf, isWeekend } from "../../shared/briefs.ts";
import { type BriefMode, SETTINGS } from "../../shared/settings.ts";
import { type BriefKind, weekdayName } from "../../shared/types.ts";
import { Card } from "../components/ui.tsx";
import { useSession } from "../lib/session.tsx";
import { clock } from "./words.ts";

/** Monday first, so the weekend stays together. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

export function When({
  kind,
  form,
  family,
  change,
}: {
  kind: BriefKind;
  form: BriefForm;
  family: BriefPage["family"][BriefKind];
  change: (patch: Partial<BriefForm>) => void;
}) {
  const alone = useSession().users.length === 1;
  const ids = useId();
  const mode = form.mode ?? family.mode;
  const time = form.time ?? family.time;
  const days = daysOf(kind, form);
  const modes = SETTINGS.morningBrief.choices;
  const label = (value: BriefMode) => modes.find((m) => m.value === value)?.label ?? value;
  const setTime = (value: string) => {
    if (value) change({ time: value === family.time ? null : value });
  };
  const pick = (day: number) => {
    if (kind === "weekly") return change({ days: [day] });
    const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
    // Off is a choice of its own, over the days.
    if (next.length > 0) change({ days: next });
  };
  const own = form.mode !== null || form.time !== null;
  return (
    <Card title="When it comes">
      <div className="brief-when">
        <fieldset className="segmented" aria-label="How it comes">
          {modes.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => change({ mode: value === family.mode ? null : value })}
            >
              {label}
            </button>
          ))}
        </fieldset>
        {mode === "scheduled" && (
          <>
            <fieldset className="brief-days" aria-label={kind === "weekly" ? "The day" : "Days"}>
              {WEEK.map((day) => (
                <button
                  key={day}
                  type="button"
                  aria-pressed={days.includes(day)}
                  aria-label={weekdayName(day)}
                  onClick={() => pick(day)}
                >
                  {weekdayName(day).slice(0, 2)}
                </button>
              ))}
            </fieldset>
            <div className="brief-times">
              <label htmlFor={`${ids}-time`}>Time</label>
              <input
                id={`${ids}-time`}
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
              {kind === "morning" && days.some(isWeekend) && (
                <>
                  <label className="inline">
                    <input
                      type="checkbox"
                      checked={form.weekendTime !== null}
                      onChange={(e) => change({ weekendTime: e.target.checked ? "09:00" : null })}
                    />
                    Another time on Saturday and Sunday
                  </label>
                  {form.weekendTime !== null && (
                    <input
                      type="time"
                      aria-label="Time on Saturday and Sunday"
                      value={form.weekendTime}
                      onChange={(e) => e.target.value && change({ weekendTime: e.target.value })}
                    />
                  )}
                </>
              )}
            </div>
          </>
        )}
        {own && !alone && (
          <p className="setting-differs">
            The family has {label(family.mode)}
            {family.mode === "scheduled" && `, at ${clock(family.time)}`}.
            <button
              type="button"
              className="today-link"
              onClick={() => change({ mode: null, time: null })}
            >
              Use the family's
            </button>
          </p>
        )}
      </div>
    </Card>
  );
}
