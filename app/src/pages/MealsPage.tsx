// Dinners (issue 51): what is planned for the next evenings, and the dinners the family usually
// makes. Most evenings are meant to be open, so an open one is never shown as a gap to fill.

import { useState } from "react";
import {
  type DinnerDay,
  inTurn,
  type Meal,
  type MealsState,
  mealFacts,
} from "../../shared/meals.ts";
import { Icon } from "../components/Icon.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { AddMeals } from "../meals/AddMeals.tsx";
import { Needs } from "../meals/Needs.tsx";
import { SuggestSheet } from "../meals/SuggestSheet.tsx";
import { AvoidSheet, DaySheet, lastHad, MealSheet } from "../meals/sheets.tsx";
import "../meals/meals.css";
import { HeadPrint } from "../themes/SmallPrint.tsx";
import { Frame, REFRESH_MS } from "../today/Frame.tsx";
import { TodaySheet } from "../today/parts.tsx";
import { shortParts } from "../today/words.ts";

type Opened =
  | { kind: "day"; day: DinnerDay }
  | { kind: "meal"; meal: Meal }
  | { kind: "suggest" | "add" | "avoid" | "needs" };

export function MealsPage() {
  const { data, error } = useLoad(() => api<MealsState>("/meals"), { refreshMs: REFRESH_MS });
  return (
    <Frame name="meals">
      <Meals data={data} error={error} />
    </Frame>
  );
}

function Meals({ data, error }: { data: MealsState | undefined; error: string | null }) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const [easyOnly, setEasyOnly] = useState(false);
  const close = () => setOpened(null);
  const meals = data?.meals ?? [];
  const planned = (data?.days ?? []).flatMap(({ dinner }) =>
    dinner?.kind === "meal" ? (meals.find((m) => m.id === dinner.mealId) ?? []) : [],
  );
  const usual = inTurn(meals).filter((m) => !easyOnly || m.effort === "easy");

  return (
    <>
      <header className="page-head meals-top">
        <h1>
          Meals
          <HeadPrint />
        </h1>
        <div className="page-actions">
          <button type="button" className="secondary" onClick={() => setOpened({ kind: "add" })}>
            Add dinners
          </button>
          {data?.enabled && (
            <button
              type="button"
              className="primary"
              onClick={() => setOpened({ kind: "suggest" })}
            >
              Suggest
            </button>
          )}
        </div>
      </header>
      <div className="page-body meals-split">
        <ErrorNote error={data ? null : error} />
        {data && (
          <>
            <section aria-label="The next evenings">
              <h2>The next evenings</h2>
              <ul className="meal-days">
                {data.days.map((day) => (
                  <DayRow
                    key={day.day}
                    day={day}
                    tonight={day.day === data.today}
                    onOpen={() => setOpened({ kind: "day", day })}
                  />
                ))}
              </ul>
              {planned.some((m) => m.ingredients.length > 0) && (
                <button
                  type="button"
                  className="today-link meals-needs"
                  onClick={() => setOpened({ kind: "needs" })}
                >
                  <Icon name="groceries" size={18} />
                  Groceries for these
                </button>
              )}
            </section>
            <section aria-label="Your usual dinners">
              <div className="meals-head">
                <h2>Your usual dinners</h2>
                {meals.some((m) => m.effort === "easy") && (
                  <button
                    type="button"
                    className={easyOnly ? "pill on" : "pill"}
                    aria-pressed={easyOnly}
                    onClick={() => setEasyOnly(!easyOnly)}
                  >
                    Easy
                  </button>
                )}
              </div>
              {meals.length === 0 && (
                <p className="meals-none">
                  None yet. Tap Add dinners and name the ones you make. Cody fills in the rest.
                </p>
              )}
              <ul className="meal-list">
                {usual.map((meal) => (
                  <li key={meal.id}>
                    <button type="button" onClick={() => setOpened({ kind: "meal", meal })}>
                      <b>{meal.name}</b>
                      <small>
                        {[mealFacts(meal), lastHad(meal, data.today)].filter(Boolean).join(", ")}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="meals-avoid">
                <span>{data.avoid ? `Avoid: ${data.avoid}` : "Is there food you avoid?"}</span>
                <button
                  type="button"
                  className="today-link"
                  onClick={() => setOpened({ kind: "avoid" })}
                >
                  {data.avoid ? "Change" : "Tell Cody"}
                </button>
              </div>
            </section>
          </>
        )}
      </div>
      {data && opened?.kind === "day" && (
        <DaySheet day={opened.day} meals={meals} today={data.today} onClose={close} />
      )}
      {opened?.kind === "meal" && (
        // The list has its new name once somebody changed it.
        <MealSheet
          meal={meals.find((m) => m.id === opened.meal.id) ?? opened.meal}
          onClose={close}
        />
      )}
      {data && opened?.kind === "suggest" && (
        <SuggestSheet days={data.days.slice(0, 7)} avoid={data.avoid} onClose={close} />
      )}
      {data && opened?.kind === "add" && <AddMeals enabled={data.enabled} onClose={close} />}
      {data && opened?.kind === "avoid" && <AvoidSheet avoid={data.avoid} onClose={close} />}
      {opened?.kind === "needs" && (
        <TodaySheet title="What do you have?" onClose={close}>
          <Needs meals={planned} onDone={close} />
        </TodaySheet>
      )}
    </>
  );
}

function DayRow({
  day: { day, dinner },
  tonight,
  onOpen,
}: {
  day: DinnerDay;
  tonight: boolean;
  onOpen: () => void;
}) {
  const { weekday, date } = shortParts(day);
  const facts = dinner?.kind === "meal" ? mealFacts(dinner) : "";
  return (
    <li>
      <button type="button" onClick={onOpen}>
        <span className="day-name">
          <b>{tonight ? "Tonight" : weekday}</b>
          {!tonight && <small>{date}</small>}
        </span>
        <span className={dinner ? "meal-what" : "meal-what open"}>
          <b>{dinner?.name ?? "Open"}</b>
          {facts && <small>{facts}</small>}
        </span>
      </button>
    </li>
  );
}
