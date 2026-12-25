import { useState } from "react";
import { Link } from "react-router";
import { type DinnerPick, KIND_NAME, longDay, type Meal, mealFacts } from "../../shared/meals.ts";
import { Icon } from "../components/Icon.tsx";
import { api, sendUndoable } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { TodaySheet } from "../today/parts.tsx";
import { useToday } from "../today/TodayContext.tsx";
import "./meals.css";
import { type Dinners, useToBuy } from "./useDinners.ts";

/**
 * Tonight's dinner on Today, in one line, with the grocery list beside it. Every theme's first
 * page has it. Nothing shows for a family that uses neither.
 */
export function DinnerLine({ dinners: { week, on } }: { dinners: Dinners }) {
  const toBuy = useToBuy();
  const [open, setOpen] = useState(false);
  if (!week || (!week.any && toBuy === 0)) return null;
  const dinner = on(week.today);
  const facts = dinner?.kind === "meal" ? mealFacts(dinner) : "";
  return (
    <div className="dinner-line">
      {week.any && (
        <>
          <Link to="/meals" className="dinner-name">
            <Icon name="meals" size={20} />
            <span>
              <span className="sr-only">Dinner tonight: </span>
              <b>{dinner?.name ?? "No dinner planned"}</b>
              {facts && <small>{facts}</small>}
            </span>
          </Link>
          <button type="button" className="today-link" onClick={() => setOpen(true)}>
            {dinner === null ? "Pick one" : dinner.kind === "meal" ? "Too tired?" : "Change"}
          </button>
        </>
      )}
      <Link to="/groceries" className="today-link dinner-list">
        <Icon name="groceries" size={18} />
        <span>
          {week.any ? "" : "Groceries "}
          {toBuy}
          <span className="sr-only"> to buy</span>
        </span>
      </Link>
      {open && <TiredSheet planned={dinner !== null} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Two or three of their own easy dinners, leftovers and takeout. One tap, and it's settled. */
function TiredSheet({ planned, onClose }: { planned: boolean; onClose: () => void }) {
  const { busy, run } = useToday();
  const { data: easy } = useLoad(() => api<Meal[]>("/dinners/easy"));

  async function pick(what: DinnerPick, name: string) {
    onClose();
    await run(async () => {
      const { body, undoId } = await sendUndoable<{
        movedTo: string | null;
        dropped: string | null;
      }>("POST", "/dinners/tonight", what);
      const { movedTo, dropped } = body;
      const rest = movedTo
        ? ` What was planned is on ${longDay(movedTo)} now.`
        : dropped
          ? ` The other evenings are taken, so ${dropped} is off the plan.`
          : "";
      return { text: `${name} tonight.${rest}`, undoId };
    });
  }
  return (
    <TodaySheet title={planned ? "Too tired tonight?" : "Dinner tonight"} onClose={onClose}>
      {planned && <p className="muted">What was planned moves to an open evening.</p>}
      <ul className="dinner-picks">
        {(easy ?? []).map((meal) => (
          <li key={meal.id}>
            <button
              type="button"
              disabled={busy}
              onClick={() => void pick({ kind: "meal", mealId: meal.id }, meal.name)}
            >
              <b>{meal.name}</b>
              <small>{mealFacts(meal)}</small>
            </button>
          </li>
        ))}
        {(["leftovers", "takeout"] as const).map((kind) => (
          <li key={kind}>
            <button
              type="button"
              disabled={busy}
              onClick={() => void pick({ kind }, KIND_NAME[kind])}
            >
              <b>{KIND_NAME[kind]}</b>
            </button>
          </li>
        ))}
      </ul>
      <p className="muted small">
        {easy?.length === 0 && "None of your dinners is marked easy yet. "}
        <Link to="/meals" onClick={onClose}>
          All dinners
        </Link>
      </p>
    </TodaySheet>
  );
}
