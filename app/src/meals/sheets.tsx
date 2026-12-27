import { useState } from "react";
import {
  AVOID_MAX,
  CHECK_LABELS,
  type DinnerDay,
  type DinnerPick,
  ingredientLine,
  inTurn,
  KIND_NAME,
  longDay,
  MEAL_NAME_MAX,
  type Meal,
  mealFacts,
} from "../../shared/meals.ts";
import { ErrorNote } from "../components/ui.tsx";
import { send } from "../lib/api.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { TodaySheet } from "../today/parts.tsx";
import { useToday } from "../today/TodayContext.tsx";
import { MealForm } from "./MealForm.tsx";

/** "last on Dec 12", or nothing for one that was never planned. */
export function lastHad(meal: Pick<Meal, "lastOn">, today: string): string {
  if (meal.lastOn === null) return "";
  if (meal.lastOn === today) return "tonight";
  const day = new Date(`${meal.lastOn}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return `last on ${day}`;
}

/** What is for dinner on one evening: any of theirs, leftovers, takeout, or nothing. */
export function DaySheet({
  day: { day, dinner },
  meals,
  today,
  onClose,
}: {
  day: DinnerDay;
  meals: Meal[];
  today: string;
  onClose: () => void;
}) {
  const { busy, change } = useToday();
  const now = dinner?.kind === "meal" ? meals.find((m) => m.id === dinner.mealId) : undefined;
  function pick(to: DinnerPick | null, name: string) {
    onClose();
    void change({
      method: "PUT",
      path: `/dinners/${day}`,
      body: { pick: to },
      text: to ? `${name} on ${longDay(day)}.` : `${longDay(day)} is open.`,
    });
  }
  return (
    <TodaySheet title={longDay(day)} onClose={onClose}>
      {dinner && (
        <div className="day-now">
          <b>{dinner.name}</b>
          {now && now.ingredients.length > 0 && (
            <p className="muted">{now.ingredients.map(ingredientLine).join(", ")}</p>
          )}
          {now?.careful && <p>{now.careful}</p>}
          <div className="button-row">
            {now?.link && (
              <a
                className="secondary button-link"
                href={now.link}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open the recipe
              </a>
            )}
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => pick(null, "")}
            >
              Leave it open
            </button>
          </div>
        </div>
      )}
      <ul className="dinner-picks">
        {(["leftovers", "takeout"] as const)
          .filter((kind) => kind !== dinner?.kind)
          .map((kind) => (
            <li key={kind}>
              <button type="button" disabled={busy} onClick={() => pick({ kind }, KIND_NAME[kind])}>
                <b>{KIND_NAME[kind]}</b>
              </button>
            </li>
          ))}
        {inTurn(meals)
          .filter((m) => m.id !== now?.id)
          .map((meal) => (
            <li key={meal.id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => pick({ kind: "meal", mealId: meal.id }, meal.name)}
              >
                <b>{meal.name}</b>
                <small>{[mealFacts(meal), lastHad(meal, today)].filter(Boolean).join(", ")}</small>
              </button>
            </li>
          ))}
      </ul>
    </TodaySheet>
  );
}

/** One of their dinners: what goes in it, and everything else about it. */
export function MealSheet({ meal, onClose }: { meal: Meal; onClose: () => void }) {
  const { change } = useToday();
  const { error, busy, submit } = useSubmit();
  return (
    <TodaySheet
      title={meal.name}
      rename={{ path: `/meals/${meal.id}`, field: "name", max: MEAL_NAME_MAX }}
      onClose={onClose}
    >
      {meal.link && (
        <a href={meal.link} target="_blank" rel="noopener noreferrer">
          Open the recipe
        </a>
      )}
      <MealForm
        meal={meal}
        named={false}
        saveLabel="Save"
        busy={busy}
        error={error}
        onSave={async ({ name: _, ...fields }) => {
          if (await submit(() => send("PATCH", `/meals/${meal.id}`, fields))) onClose();
        }}
        onRemove={() => {
          onClose();
          void change({
            method: "DELETE",
            path: `/meals/${meal.id}`,
            text: `${meal.name} is off your usual dinners.`,
          });
        }}
      />
    </TodaySheet>
  );
}

/** What the family doesn't eat, in their own words. */
export function AvoidSheet({ avoid, onClose }: { avoid: string; onClose: () => void }) {
  const [text, setText] = useState(avoid);
  const { error, busy, submit } = useSubmit();
  return (
    <TodaySheet title="Foods to avoid" onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await submit(() => send("PUT", "/meals/avoid", { avoid: text }))) onClose();
        }}
      >
        <label>
          In your own words
          <textarea
            className="plain-text"
            rows={4}
            value={text}
            maxLength={AVOID_MAX}
            placeholder="No mushrooms. Nothing very spicy on weeknights."
            onChange={(e) => setText(e.target.value)}
            data-first
          />
        </label>
        <p className="muted small">
          Cody reads this every time it suggests a dinner, and never suggests one with these foods
          in it on purpose. {CHECK_LABELS}
        </p>
        <ErrorNote error={error} />
        <button type="submit" className="primary" disabled={busy}>
          Save
        </button>
      </form>
    </TodaySheet>
  );
}
