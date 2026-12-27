import { type FormEvent, useId, useState } from "react";
import {
  EFFORT_LABEL,
  EFFORTS,
  type Effort,
  ingredientLine,
  MEAL_NAME_MAX,
  type MealFields,
  readIngredients,
  realLink,
} from "../../shared/meals.ts";
import { scanForNeverStore } from "../../shared/neverStore.ts";
import { ErrorNote } from "../components/ui.tsx";

export const NO_MEAL: MealFields = {
  name: "",
  ingredients: [],
  minutes: null,
  effort: "easy",
  link: null,
  careful: null,
};

/** One dinner: a name, what goes in it, how long, how easy, and maybe a link. */
export function MealForm({
  meal,
  named = true,
  saveLabel,
  busy = false,
  error = null,
  onSave,
  onRemove,
}: {
  meal: MealFields;
  /** False for a dinner that is there already. The sheet around it has its name. */
  named?: boolean;
  saveLabel: string;
  busy?: boolean;
  error?: string | null;
  onSave: (meal: MealFields) => void;
  onRemove?: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(meal.name);
  const [ingredients, setIngredients] = useState(meal.ingredients.map(ingredientLine).join("\n"));
  const [minutes, setMinutes] = useState(meal.minutes?.toString() ?? "");
  const [effort, setEffort] = useState<Effort>(meal.effort);
  const [link, setLink] = useState(meal.link ?? "");
  const [careful, setCareful] = useState(meal.careful ?? "");
  const [problem, setProblem] = useState<string | null>(null);

  function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    const url = realLink(link);
    if (link.trim() && url === null) {
      setProblem("That link isn't a web address. Fix it or leave it out.");
      return;
    }
    if (scanForNeverStore([name, ingredients, link, careful].join("\n")).length > 0) {
      setProblem("This looks like it has a password or a number Cody never stores.");
      return;
    }
    const time = Math.round(Number(minutes));
    onSave({
      name: name.trim(),
      ingredients: readIngredients(ingredients),
      minutes: minutes.trim() && time >= 1 && time <= 600 ? time : null,
      effort,
      link: url,
      careful: careful.trim() || null,
    });
  }
  return (
    <form className="form" onSubmit={save} noValidate>
      {named && (
        <label>
          Name
          <input
            value={name}
            maxLength={MEAL_NAME_MAX}
            placeholder="Tacos"
            onChange={(e) => setName(e.target.value)}
            data-first
          />
        </label>
      )}
      <label>
        Main ingredients, one on each line
        <textarea
          className="plain-text"
          rows={5}
          value={ingredients}
          maxLength={2000}
          placeholder={"1 lb ground beef\nTortillas\nCheddar"}
          onChange={(e) => setIngredients(e.target.value)}
        />
      </label>
      <div className="row">
        <label>
          Minutes
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={600}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </label>
        <label htmlFor={`${id}-effort`}>
          How easy
          <select
            id={`${id}-effort`}
            value={effort}
            onChange={(e) => setEffort(e.target.value as Effort)}
          >
            {EFFORTS.map((e) => (
              <option key={e} value={e}>
                {EFFORT_LABEL[e]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Link to a recipe, if there is one
        <input
          type="text"
          inputMode="url"
          autoComplete="off"
          value={link}
          onChange={(e) => setLink(e.target.value)}
        />
      </label>
      <label>
        Something to mind
        <input
          value={careful}
          maxLength={200}
          placeholder="Cut the grapes lengthwise"
          onChange={(e) => setCareful(e.target.value)}
        />
      </label>
      <ErrorNote error={problem ?? error} />
      <div className="button-row">
        <button type="submit" className="primary" disabled={busy || !name.trim()}>
          {saveLabel}
        </button>
        {onRemove && (
          <button type="button" className="secondary" disabled={busy} onClick={onRemove}>
            Remove it
          </button>
        )}
      </div>
    </form>
  );
}
