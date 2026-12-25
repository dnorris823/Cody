import { useState } from "react";
import { ingredientLine, MEALS_SAID_MAX, type MealFields, mealFacts } from "../../shared/meals.ts";
import { Icon } from "../components/Icon.tsx";
import { CodyButton, ErrorNote } from "../components/ui.tsx";
import { send } from "../lib/api.ts";
import { useDictation } from "../lib/dictation.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { TodaySheet } from "../today/parts.tsx";
import { MealForm, NO_MEAL } from "./MealForm.tsx";

interface Found {
  meal: MealFields;
  keep: boolean;
}

/**
 * New dinners, both ways. Somebody names the ones they make and Cody fills in the rest for
 * them to check, or they type one in. What they said stays in this sheet.
 */
export function AddMeals({ enabled, onClose }: { enabled: boolean; onClose: () => void }) {
  const [said, setSaid] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [fixing, setFixing] = useState<number | null>(null);
  const [byHand, setByHand] = useState(!enabled);
  const { error, busy, submit } = useSubmit();
  const voice = useDictation(setSaid);
  const kept = (found ?? []).filter((f) => f.keep).map((f) => f.meal);

  async function fillIn() {
    voice.stop();
    await submit(async () => {
      const { meals } = await send<{ meals: MealFields[] }>("POST", "/meals/fill-in", { said });
      setFound(meals.map((meal) => ({ meal, keep: true })));
    });
  }
  async function saveAll() {
    if (await submit(() => send("POST", "/meals/several", { meals: kept }))) onClose();
  }

  if (byHand) {
    return (
      <TodaySheet title="Add a dinner" onClose={onClose}>
        <MealForm
          meal={NO_MEAL}
          saveLabel="Add it"
          busy={busy}
          error={error}
          onSave={async (meal) => {
            if (await submit(() => send("POST", "/meals", meal))) onClose();
          }}
        />
      </TodaySheet>
    );
  }
  if (found === null) {
    return (
      <TodaySheet title="Your usual dinners" onClose={onClose}>
        <label className="meals-said">
          <span>Which dinners do you make? Cody fills in what goes in them, for you to check.</span>
          <textarea
            className="plain-text"
            rows={4}
            value={said}
            maxLength={MEALS_SAID_MAX}
            disabled={busy}
            placeholder="Tacos, lemon chicken with rice, the pasta with peas"
            onChange={(e) => setSaid(e.target.value)}
            data-first
          />
        </label>
        <ErrorNote error={voice.error ?? error} />
        <div className="button-row">
          <CodyButton
            label={busy ? "Filling them in…" : "Fill them in"}
            disabled={busy || !said.trim()}
            onClick={() => void fillIn()}
          >
            {busy ? "Filling them in…" : "Fill them in"}
          </CodyButton>
          {voice.supported && (
            <button
              type="button"
              className="secondary meals-mic"
              aria-pressed={voice.listening}
              disabled={busy}
              onClick={() => (voice.listening ? voice.stop() : voice.start(said))}
            >
              <Icon name={voice.listening ? "stop" : "mic"} size={18} />
              {voice.listening ? "Stop" : "Talk"}
            </button>
          )}
          <button type="button" className="ghost" onClick={() => setByHand(true)}>
            Type one in myself
          </button>
        </div>
        <p className="muted small">
          What you say here is never saved. Only the dinners you keep are.
        </p>
      </TodaySheet>
    );
  }
  const open = fixing === null ? null : found[fixing];
  if (open && fixing !== null) {
    return (
      <TodaySheet title={open.meal.name} onClose={() => setFixing(null)}>
        <MealForm
          meal={open.meal}
          saveLabel="Done"
          onSave={(meal) => {
            setFound(found.map((f, n) => (n === fixing ? { meal, keep: true } : f)));
            setFixing(null);
          }}
        />
      </TodaySheet>
    );
  }
  return (
    <TodaySheet title="Look these over" onClose={onClose}>
      <ul className="ideas">
        {found.map(({ meal, keep }, n) => (
          <li key={meal.name} className={keep ? undefined : "off"}>
            <input
              type="checkbox"
              checked={keep}
              aria-label={`Keep ${meal.name}`}
              onChange={(e) =>
                setFound(found.map((f, i) => (i === n ? { ...f, keep: e.target.checked } : f)))
              }
            />
            <span>
              <b>{meal.name}</b>
              <small>{mealFacts(meal)}</small>
              <small>{meal.ingredients.map(ingredientLine).join(", ")}</small>
              {meal.careful && <small>{meal.careful}</small>}
            </span>
            <button type="button" className="today-link" onClick={() => setFixing(n)}>
              Fix
            </button>
          </li>
        ))}
      </ul>
      <ErrorNote error={error} />
      <div className="button-row">
        <button
          type="button"
          className="primary"
          disabled={busy || kept.length === 0}
          onClick={() => void saveAll()}
        >
          {kept.length === 1 ? "Keep 1 dinner" : `Keep ${kept.length} dinners`}
        </button>
        <button type="button" className="ghost" disabled={busy} onClick={() => setFound(null)}>
          Back
        </button>
      </div>
    </TodaySheet>
  );
}
