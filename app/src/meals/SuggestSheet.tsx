import { useState } from "react";
import {
  CHECK_LABELS,
  type DinnerDay,
  type DinnerIdea,
  type DinnerIdeas,
  type DinnersSaved,
  longDay,
  type Meal,
  mealFacts,
} from "../../shared/meals.ts";
import { TalkLink } from "../components/TalkLink.tsx";
import { CodyButton, ErrorNote } from "../components/ui.tsx";
import { send } from "../lib/api.ts";
import { openChat, useCodyButtons } from "../lib/openChat.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { TodaySheet } from "../today/parts.tsx";
import { Needs } from "./Needs.tsx";

interface Row {
  idea: DinnerIdea;
  keep: boolean;
}

/** Cody suggests, somebody approves, and then the kitchen: three steps in one sheet. */
export function SuggestSheet({
  days,
  avoid,
  onClose,
}: {
  days: DinnerDay[];
  avoid: string;
  onClose: () => void;
}) {
  const [asked, setAsked] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [saved, setSaved] = useState<Meal[] | null>(null);
  const { error, busy, submit } = useSubmit();
  const kept = (rows ?? []).filter((r) => r.keep).map((r) => r.idea);
  const free = days.filter((d) => d.dinner === null).map((d) => d.day);

  const where = useCodyButtons();
  const think = async () => {
    if (where === "chat") {
      onClose();
      const wish = asked.trim() ? ` ${asked.trim()}` : "";
      openChat({ text: `Suggest dinners for the open evenings.${wish}`, send: true });
      return;
    }
    await submit(async () => {
      const { ideas } = await send<DinnerIdeas>("POST", "/dinners/suggest", { asked });
      setRows(ideas.map((idea) => ({ idea, keep: true })));
    });
  };
  const approve = () =>
    submit(async () => {
      const { meals } = await send<DinnersSaved>("POST", "/dinners", {
        dinners: kept.map(({ day, mealId, meal }) => ({
          day,
          mealId,
          ...(mealId === null ? { meal } : {}),
        })),
      });
      if (meals.some((m) => m.ingredients.length > 0)) setSaved(meals);
      else onClose();
    });
  /** Two dinners can't have one evening, so the other one takes the evening this one leaves. */
  const move = (n: number, day: string) =>
    setRows((all) => {
      const from = all?.[n]?.idea.day;
      return (all ?? []).map((row, i) => {
        if (i === n) return { ...row, idea: { ...row.idea, day } };
        return row.idea.day === day && from ? { ...row, idea: { ...row.idea, day: from } } : row;
      });
    });

  if (saved) {
    return (
      <TodaySheet title="What do you have?" onClose={onClose}>
        <Needs meals={saved} onDone={onClose} />
      </TodaySheet>
    );
  }
  return (
    <TodaySheet title="Suggest dinners" onClose={onClose}>
      {rows && (
        <>
          <ul className="ideas">
            {rows.map(({ idea, keep }, n) => (
              <li key={idea.meal.name} className={keep ? undefined : "off"}>
                <input
                  type="checkbox"
                  checked={keep}
                  aria-label={`${idea.meal.name} on ${longDay(idea.day)}`}
                  onChange={(e) =>
                    setRows(rows.map((r, i) => (i === n ? { ...r, keep: e.target.checked } : r)))
                  }
                />
                <span>
                  <b>{idea.meal.name}</b> {idea.mealId === null && <em className="tag">New</em>}
                  <small>
                    {mealFacts(idea.meal)}
                    {mealFacts(idea.meal) && idea.why ? ". " : ""}
                    {idea.why}
                  </small>
                  {idea.meal.careful && <small className="idea-mind">{idea.meal.careful}</small>}
                  <select
                    aria-label={`Evening for ${idea.meal.name}`}
                    value={idea.day}
                    onChange={(e) => move(n, e.target.value)}
                  >
                    {free.map((day) => (
                      <option key={day} value={day}>
                        {longDay(day)}
                      </option>
                    ))}
                  </select>
                </span>
              </li>
            ))}
          </ul>
          {avoid && <p className="muted small">{CHECK_LABELS}</p>}
          <button
            type="button"
            className="primary"
            disabled={busy || kept.length === 0}
            onClick={() => void approve()}
          >
            {kept.length === 1 ? "Plan 1 dinner" : `Plan ${kept.length} dinners`}
          </button>
        </>
      )}
      <label className="meals-said">
        <span>{rows ? "Something else?" : "Anything you feel like?"}</span>
        <input
          value={asked}
          maxLength={500}
          disabled={busy}
          placeholder="Something new, no fish this week"
          onChange={(e) => setAsked(e.target.value)}
          {...(rows ? {} : { "data-first": true })}
        />
      </label>
      <ErrorNote error={error} />
      {rows && (
        <TalkLink
          text={`About these dinner ideas, ${rows.map((r) => r.idea.meal.name).join(", ")}: `}
          onOpen={onClose}
        />
      )}
      <CodyButton
        label={busy ? "Thinking…" : rows ? "Suggest again" : "Suggest"}
        kind={rows ? "small" : "primary"}
        className="meals-ask"
        disabled={busy}
        onClick={() => void think()}
      >
        {busy ? "Thinking…" : rows ? "Suggest again" : "Suggest"}
      </CodyButton>
      {!rows && (
        <p className="muted small">
          Cody looks at the calendar, how full each evening is, and what you had lately. It plans
          three or four and leaves the rest open. Nothing is saved until you say so.
        </p>
      )}
    </TodaySheet>
  );
}
