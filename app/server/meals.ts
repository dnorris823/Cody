// Dinners (issue 51): the ones the family usually makes, what is planned for each evening,
// and the foods they avoid. Cody's suggestions are in agent/dinners.ts, and save nothing.
//
// Writes follow the rule of repo.ts: guard, change, record, in one transaction. No entry says
// that somebody cooked, because nothing here knows or asks.

import { addDays, daysBetween, isYmd } from "../shared/calendarDates.ts";
import { named } from "../shared/groceries.ts";
import {
  type ApprovedDinner,
  AVOID_MAX,
  type Dinner,
  type DinnerPick,
  type DinnerWeek,
  type Effort,
  easyOnes,
  type Ingredient,
  ingredientLine,
  KIND_NAME,
  longDay,
  type Meal,
  type MealFields,
  mealFacts,
  nextOpen,
  PLAN_DAYS,
  PLAN_DAYS_MAX,
  planDays,
  realLink,
} from "../shared/meals.ts";
import { guardWrite } from "../shared/neverStore.ts";
import type { Calendar } from "./calendar.ts";
import { dayOfWeek, localDate } from "./dates.ts";
import { type Db, transaction } from "./db.ts";
import { type Actor, inBatch, listUsers, NotFoundError, recordChange } from "./repo.ts";
import { usualEvenings } from "./tonight.ts";
import { week } from "./week.ts";

type Row = Record<string, unknown>;

/** A dinner that can't be planned like that. */
export class MealError extends Error {
  override name = "MealError";
}

// ---------------------------------------------------------------- reading

const toMeal = (row: Row): Meal => ({
  id: row.id as number,
  name: row.name as string,
  ingredients: JSON.parse(row.ingredients as string) as Ingredient[],
  minutes: (row.minutes as number | null) ?? null,
  effort: row.effort as Effort,
  link: (row.link as string | null) ?? null,
  careful: (row.careful as string | null) ?? null,
  lastOn: (row.last_on as string | null) ?? null,
});

const MEALS = `SELECT m.*, (SELECT MAX(d.day) FROM dinners d
    WHERE d.meal_id = m.id AND d.kind = 'meal' AND d.day <= ?) AS last_on FROM meals m`;

/** The family's usual dinners. `lastOn` counts up to today. */
export function listMeals(db: Db, today: string): Meal[] {
  const rows = db
    .prepare(`${MEALS} WHERE m.archived = 0 ORDER BY m.name COLLATE NOCASE`)
    .all(today);
  return (rows as Row[]).map(toMeal);
}

function getMeal(db: Db, id: number, archived: 0 | 1 = 0): Meal {
  const row = db.prepare(`${MEALS} WHERE m.id = ? AND m.archived = ?`).get("", id, archived) as
    | Row
    | undefined;
  if (!row) throw new NotFoundError(`No dinner ${id}`);
  return toMeal(row);
}

const DINNERS = `SELECT d.id, d.day, d.kind, d.meal_id, m.name, m.minutes, m.effort
  FROM dinners d LEFT JOIN meals m ON m.id = d.meal_id`;

function toDinner(row: Row | undefined): Dinner | null {
  if (!row || row.kind === null) return null;
  const kind = row.kind as Dinner["kind"];
  if (kind !== "meal") return { kind, name: KIND_NAME[kind] };
  if (row.meal_id === null) return null;
  return {
    kind,
    mealId: row.meal_id as number,
    name: row.name as string,
    minutes: (row.minutes as number | null) ?? null,
    effort: row.effort as Effort,
  };
}

export const dinnerOn = (db: Db, day: string): Dinner | null =>
  toDinner(db.prepare(`${DINNERS} WHERE d.day = ?`).get(day) as Row | undefined);

/**
 * The dinners for the next seven evenings, tonight first. It goes on to the last one that is
 * planned, because a reset on a Sunday plans the Sunday after it too.
 */
export function dinnerWeek(db: Db, timezone: string, at = new Date()): DinnerWeek {
  const today = localDate(at, timezone);
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM meals WHERE archived = 0").get() as {
    n: number;
  };
  const { last } = db
    .prepare("SELECT MAX(day) AS last FROM dinners WHERE kind IS NOT NULL AND day <= ?")
    .get(addDays(today, PLAN_DAYS_MAX - 1)) as { last: string | null };
  const length = Math.max(PLAN_DAYS, last === null ? 0 : daysBetween(today, last) + 1);
  return {
    today,
    days: planDays(today, length).map((day) => ({ day, dinner: dinnerOn(db, day) })),
    any: n > 0,
  };
}

/** What the family avoids, in their own words. It goes to Cody with every suggestion. */
export const foodsToAvoid = (db: Db): string =>
  (db.prepare("SELECT avoid FROM food_rules").get() as { avoid: string } | undefined)?.avoid ?? "";

/** One line for the morning brief, or null on an open evening. */
export function dinnerLine(db: Db, today: string): string | null {
  const dinner = dinnerOn(db, today);
  if (!dinner) return null;
  const facts = dinner.kind === "meal" ? mealFacts(dinner) : "";
  return `Dinner tonight: ${dinner.name}${facts ? `, ${facts}` : ""}.`;
}

/** How full an evening is for the whole house. Never for one person. */
export type Room = "little" | "some" | "plenty";

/**
 * How much room each evening has, for everyone together. Nobody's own minutes leave this
 * function, so no reason Cody writes can tell one person about the other's evening.
 */
export function roomByDay(db: Db, timezone: string, days: number): Map<string, Room> {
  const people = listUsers(db);
  const chores = new Map<string, number>();
  for (const { id } of people) {
    for (const { date, minutes } of week(db, timezone, id, new Date(), days).days) {
      chores.set(date, (chores.get(date) ?? 0) + minutes);
    }
  }
  const usual = people.map((p) => usualEvenings(db, p.id));
  return new Map(
    [...chores].map(([date, minutes]) => {
      const all = usual.reduce((sum, w) => sum + (w[dayOfWeek(date)] ?? 0), 0);
      const share = all === 0 ? 1 : minutes / all;
      return [date, share >= 1 ? "little" : share >= 0.5 ? "some" : "plenty"];
    }),
  );
}

/** The family's dinners as the model sees them. */
export const mealsForAgent = (meals: readonly Meal[]) =>
  meals.map((m) => ({
    id: m.id,
    name: m.name,
    minutes: m.minutes,
    effort: m.effort,
    ingredients: m.ingredients.map(ingredientLine),
    last_had: m.lastOn,
  }));

// ---------------------------------------------------------------- the usual dinners

function guardMeal(meal: Partial<MealFields>): void {
  guardWrite(
    meal.name,
    meal.link,
    meal.careful,
    ...(meal.ingredients ?? []).flatMap((i) => [i.name, i.amount]),
  );
}

export function createMeal(db: Db, actor: Actor, input: MealFields): Meal {
  const name = input.name.trim();
  guardMeal({ ...input, name });
  return transaction(db, () => {
    const { lastInsertRowid } = db
      .prepare(
        `INSERT INTO meals (name, ingredients, minutes, effort, link, careful, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        name,
        JSON.stringify(input.ingredients),
        input.minutes,
        input.effort,
        realLink(input.link),
        input.careful,
        new Date().toISOString(),
      );
    const meal = getMeal(db, Number(lastInsertRowid));
    const entry = { entity: "meal", entityId: meal.id, action: "create" };
    recordChange(db, actor, { ...entry, summary: `Added the dinner ${name}` }, null, meal);
    return meal;
  });
}

/** Several at once, as one line in the history. One that is there by its name is left alone. */
export function createMeals(
  db: Db,
  actor: Actor,
  timezone: string,
  list: readonly MealFields[],
): Meal[] {
  return inBatch(db, () => {
    const before = lastEntry(db);
    const taken = new Set(
      listMeals(db, localDate(new Date(), timezone)).map((m) => m.name.toLowerCase()),
    );
    const made = list.flatMap((meal) => {
      const key = meal.name.trim().toLowerCase();
      if (taken.has(key)) return [];
      taken.add(key);
      return [createMeal(db, actor, meal)];
    });
    if (made.length > 1) {
      say(db, before, `Added ${made.length} dinners: ${named(made.map((m) => m.name))}`);
    }
    return made;
  });
}

export function updateMeal(db: Db, actor: Actor, id: number, change: Partial<MealFields>): Meal {
  guardMeal(change);
  return transaction(db, () => {
    const before = getMeal(db, id);
    const next = { ...before, ...change, name: change.name?.trim() ?? before.name };
    db.prepare(
      `UPDATE meals SET name = ?, ingredients = ?, minutes = ?, effort = ?, link = ?, careful = ?
       WHERE id = ?`,
    ).run(
      next.name,
      JSON.stringify(next.ingredients),
      next.minutes,
      next.effort,
      realLink(next.link),
      next.careful,
      id,
    );
    const after = getMeal(db, id);
    const entry = { entity: "meal", entityId: id, action: "update" };
    recordChange(
      db,
      actor,
      {
        ...entry,
        summary:
          before.name === after.name
            ? `Changed the dinner ${after.name}`
            : `Renamed the dinner ${before.name} to ${after.name}`,
      },
      before,
      after,
    );
    return after;
  });
}

/** It stays on the evenings it is planned for. */
export function archiveMeal(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const meal = getMeal(db, id);
    db.prepare("UPDATE meals SET archived = 1 WHERE id = ?").run(id);
    const entry = { entity: "meal", entityId: id, action: "archive" };
    recordChange(db, actor, { ...entry, summary: `Removed the dinner ${meal.name}` }, meal);
  });
}

/** Brings back a removed dinner. Undo calls this. */
export function restoreMeal(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const meal = getMeal(db, id, 1);
    db.prepare("UPDATE meals SET archived = 0 WHERE id = ?").run(id);
    const entry = { entity: "meal", entityId: id, action: "restore" };
    recordChange(
      db,
      actor,
      { ...entry, summary: `Brought back the dinner ${meal.name}` },
      null,
      meal,
    );
  });
}

/** The history says that it changed, and never what it says. */
export function setAvoid(db: Db, actor: Actor, text: string): string {
  const avoid = text.trim().slice(0, AVOID_MAX);
  guardWrite(avoid);
  return transaction(db, () => {
    const before = foodsToAvoid(db);
    if (before === avoid) return avoid;
    db.prepare(
      "INSERT INTO food_rules (id, avoid) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET avoid = excluded.avoid",
    ).run(avoid);
    const entry = { entity: "food_rules", entityId: 1, action: "update" };
    recordChange(
      db,
      actor,
      { ...entry, summary: "Changed the foods to avoid" },
      { avoid: before },
      { avoid },
    );
    return avoid;
  });
}

// ---------------------------------------------------------------- planning

const lastEntry = (db: Db): number =>
  (db.prepare("SELECT COALESCE(MAX(id), 0) AS id FROM history").get() as { id: number }).id;

/** Gives the first entry after `before` the words for a change of several parts. */
function say(db: Db, before: number, summary: string): void {
  db.prepare("UPDATE history SET summary = ? WHERE id = ?").run(summary, before + 1);
}

/** What a history entry keeps of an evening. Null is an open one. */
export type LoggedDinner = DinnerPick | null;
const pickOf = (dinner: Dinner | null): LoggedDinner =>
  dinner === null
    ? null
    : dinner.kind === "meal"
      ? { kind: "meal", mealId: dinner.mealId }
      : { kind: dinner.kind };

/** Sets one evening. Every write to the plan goes through here. */
export function setDinner(
  db: Db,
  actor: Actor,
  day: string,
  to: LoggedDinner,
): { before: Dinner | null; after: Dinner | null } {
  if (!isYmd(day)) throw new TypeError("Use a YYYY-MM-DD date.");
  return transaction(db, () => {
    const before = dinnerOn(db, day);
    if (JSON.stringify(pickOf(before)) === JSON.stringify(to)) return { before, after: before };
    if (to?.kind === "meal") mealById(db, to.mealId);
    db.prepare(
      `INSERT INTO dinners (day, kind, meal_id) VALUES (?, ?, ?)
       ON CONFLICT (day) DO UPDATE SET kind = excluded.kind, meal_id = excluded.meal_id`,
    ).run(day, to?.kind ?? null, to?.kind === "meal" ? to.mealId : null);
    const { id } = db.prepare("SELECT id FROM dinners WHERE day = ?").get(day) as { id: number };
    const after = dinnerOn(db, day);
    recordChange(
      db,
      actor,
      {
        entity: "dinner",
        entityId: id,
        action: after ? "plan" : "clear",
        summary: after
          ? `Planned ${after.name} for ${longDay(day)}`
          : `Took ${before?.name ?? "dinner"} off ${longDay(day)}`,
      },
      { day, pick: pickOf(before) },
      { day, pick: to },
    );
    return { before, after };
  });
}

/** Any dinner, also one that somebody removed. It can still be on an evening. */
export function mealById(db: Db, id: number): Meal {
  const row = db.prepare(`${MEALS} WHERE m.id = ?`).get("", id) as Row | undefined;
  if (!row) throw new NotFoundError(`No dinner ${id}`);
  return toMeal(row);
}

/** Only an evening that isn't over, and not months away. */
function checkDay(day: string, today: string): void {
  if (!planDays(today, PLAN_DAYS_MAX).includes(day)) {
    throw new MealError("Dinners can be planned for the next two weeks.");
  }
}

/** Sets an evening from the page. When the dinner is on another evening too, it moves. */
export function planDinner(
  db: Db,
  actor: Actor,
  timezone: string,
  day: string,
  to: LoggedDinner,
): void {
  const { today, days } = dinnerWeek(db, timezone);
  checkDay(day, today);
  if (to?.kind === "meal") getMeal(db, to.mealId);
  const there =
    to?.kind === "meal" &&
    days.find((d) => d.day !== day && d.dinner?.kind === "meal" && d.dinner.mealId === to.mealId);
  if (!there) {
    setDinner(db, actor, day, to);
    return;
  }
  // The two evenings swap, so nothing that was planned gets lost.
  inBatch(db, () => {
    const { before } = setDinner(db, actor, day, to);
    setDinner(db, actor, there.day, pickOf(before));
  });
}

/**
 * Too tired tonight: something easier takes its place, and what was planned moves to the next
 * open evening, or to the evening the easy one came from. Says where it went. Null when
 * nothing had to move or the week is full.
 */
export function easierTonight(
  db: Db,
  actor: Actor,
  timezone: string,
  pick: DinnerPick,
  /** Evenings with something on the calendar around dinner. */
  busy: ReadonlySet<string> = new Set(),
): { movedTo: string | null; dropped: string | null } {
  const { today, days } = dinnerWeek(db, timezone);
  if (pick.kind === "meal") getMeal(db, pick.mealId);
  const little = [...roomByDay(db, timezone, PLAN_DAYS)].filter(([, room]) => room === "little");
  const full = new Set([...busy, ...little.map(([day]) => day)]);
  return inBatch(db, () => {
    const first = lastEntry(db);
    const planned = days[0]?.dinner ?? null;
    const { after } = setDinner(db, actor, today, pick);
    const from =
      pick.kind === "meal"
        ? days.find(
            (d) => d.day > today && d.dinner?.kind === "meal" && d.dinner.mealId === pick.mealId,
          )
        : undefined;
    // Leftovers and takeout are for tonight only. Only a dinner to cook is worth moving.
    const moves = planned?.kind === "meal" ? planned : null;
    const to = moves ? (from?.day ?? nextOpen(days, today, full)) : null;
    if (from && !moves) setDinner(db, actor, from.day, null);
    if (moves && to) setDinner(db, actor, to, pickOf(moves));
    if (after && moves) {
      const where = to
        ? `, and moved ${moves.name} to ${longDay(to)}`
        : ` instead of ${moves.name}`;
      say(db, first, `Went easy tonight with ${after.name}${where}`);
    }
    return { movedTo: to, dropped: moves && !to ? moves.name : null };
  });
}

/**
 * The evenings with something on the calendar between 5 and 8 p.m. A tap can't wait for
 * Google, so a slow answer counts as none.
 */
export async function busyEvenings(
  calendar: Pick<Calendar, "range">,
  timezone: string,
): Promise<Set<string>> {
  const today = localDate(new Date(), timezone);
  const late = new Promise<null>((done) => setTimeout(() => done(null), 1500));
  const answer = await Promise.race([calendar.range(today, PLAN_DAYS), late]).catch(() => null);
  if (answer?.status !== "ok") return new Set();
  const hour = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    hourCycle: "h23",
  });
  const at = (iso: string) => Number(hour.format(new Date(iso)));
  return new Set(
    answer.days
      .filter((d) => d.events.some((e) => !e.allDay && at(e.start) < 20 && at(e.end) >= 17))
      .map((d) => d.date),
  );
}

/** The easy dinners to offer tonight. */
export function easyTonight(db: Db, timezone: string): Meal[] {
  const { today, days } = dinnerWeek(db, timezone);
  return easyOnes(listMeals(db, today), days, today);
}

/**
 * Saves the dinners somebody approved, as one change. A new one joins the family's usual
 * dinners first. An evening that got a dinner in the meantime keeps it.
 */
export function planDinners(
  db: Db,
  actor: Actor,
  timezone: string,
  approved: readonly ApprovedDinner[],
): { meals: Meal[]; skipped: string[] } {
  const today = localDate(new Date(), timezone);
  return inBatch(db, () => {
    const first = lastEntry(db);
    const meals: Meal[] = [];
    const skipped: string[] = [];
    for (const { day, mealId, meal } of approved) {
      if (day < today) throw new MealError("That evening is over. Pick another day.");
      checkDay(day, today);
      const known = mealId === null ? sameName(db, today, meal?.name) : getMeal(db, mealId);
      const picked = known ?? (meal ? createMeal(db, actor, meal) : null);
      if (!picked) throw new MealError("One dinner has no name.");
      if (dinnerOn(db, day) !== null) {
        skipped.push(picked.name);
        continue;
      }
      setDinner(db, actor, day, { kind: "meal", mealId: picked.id });
      meals.push(picked);
    }
    if (meals.length > 1) {
      say(db, first, `Planned ${meals.length} dinners: ${named(meals.map((m) => m.name))}`);
    } else if (meals[0] && lastEntry(db) > first + 1) {
      say(db, first, `Planned a new dinner: ${meals[0].name}`);
    }
    return { meals, skipped };
  });
}

const sameName = (db: Db, today: string, name: string | undefined): Meal | null =>
  listMeals(db, today).find((m) => m.name.toLowerCase() === name?.trim().toLowerCase()) ?? null;
