import { useState } from "react";
import { groceryWord, isOpen } from "../../shared/groceries.ts";
import { ingredientLine, type Meal, needsOf } from "../../shared/meals.ts";
import { capital } from "../../shared/readGroceries.ts";
import { ErrorNote } from "../components/ui.tsx";
import { changeGroceries, useGroceries } from "../lib/groceries.ts";

/**
 * What some dinners need. Somebody ticks what is in the kitchen, and the rest goes on the
 * grocery list. Nothing gets there without this.
 */
export function Needs({ meals, onDone }: { meals: Meal[]; onDone: (added: number) => void }) {
  const { items } = useGroceries();
  const [listed] = useState(() => new Set(items.filter(isOpen).map((i) => groceryWord(i.name))));
  const needs = needsOf(meals);
  const [have, setHave] = useState<ReadonlySet<string>>(
    () => new Set(needs.map((n) => n.name).filter((name) => listed.has(groceryWord(name)))),
  );
  const [error, setError] = useState<string | null>(null);
  const buy = needs.filter((n) => !have.has(n.name));

  function add() {
    try {
      if (buy.length > 0) {
        changeGroceries(
          buy.map(({ name, amount }) => ({
            kind: "add",
            name: capital(name),
            amount,
            storeId: null,
            section: null,
          })),
        );
      }
      onDone(buy.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <div className="needs">
      <p>Tick what you have already. The rest goes on the grocery list.</p>
      <ul>
        {needs.map((need) => (
          <li key={need.name}>
            <label>
              <input
                type="checkbox"
                checked={have.has(need.name)}
                onChange={(e) => {
                  const next = new Set(have);
                  if (e.target.checked) next.add(need.name);
                  else next.delete(need.name);
                  setHave(next);
                }}
              />
              <span>
                {ingredientLine(need)}
                <small>
                  {listed.has(groceryWord(need.name))
                    ? "On the list already"
                    : need.meals.join(", ")}
                </small>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <ErrorNote error={error} />
      <div className="button-row needs-foot">
        <button type="button" className="primary" onClick={add}>
          {buy.length === 0 ? "I have it all" : `Put ${buy.length} on the list`}
        </button>
        {buy.length > 0 && (
          <button type="button" className="ghost" onClick={() => onDone(0)}>
            Not now
          </button>
        )}
      </div>
    </div>
  );
}
