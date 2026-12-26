// Dinners: the ones the family usually makes, and what is planned for each evening.
//
// A dinner that nobody made is not late, and nothing counts it. There is no "made it" button,
// so a planned day that passed says only when they last had it, as far as Cody knows.

import { addDays } from "./calendarDates.ts";
import { addAmounts, groceryWord } from "./groceries.ts";
import { readItem } from "./readGroceries.ts";
import { lasts } from "./tonightWords.ts";

export const MEAL_NAME_MAX = 80;
export const INGREDIENTS_MAX = 25;
export const AVOID_MAX = 500;
/** What is said to Cody about the dinners the family makes, or wants this week. */
export const MEALS_SAID_MAX = 4000;
/** Three or four a week. The other evenings stay open. */
export const DINNERS_A_WEEK = 4;
/** How many days the plan shows, today among them. */
export const PLAN_DAYS = 7;
/** The furthest somebody can plan. A Sunday reset plans the whole week after it. */
export const PLAN_DAYS_MAX = 14;

export const EFFORTS = ["easy", "some", "lots"] as const;
export type Effort = (typeof EFFORTS)[number];
export const EFFORT_LABEL: Record<Effort, string> = {
  easy: "Easy",
  some: "Some work",
  lots: "A lot of work",
};

export interface Ingredient {
  name: string;
  amount: string;
}

/** What a person fills in for one dinner. */
export interface MealFields {
  name: string;
  ingredients: Ingredient[];
  minutes: number | null;
  effort: Effort;
  /** Only a person opens it. The server never does. */
  link: string | null;
  /** Something to mind, such as food that small children can choke on. */
  careful: string | null;
}

export interface Meal extends MealFields {
  id: number;
  /** The last day it was planned that is over, or today. Null when it never was. */
  lastOn: string | null;
}

/** What is on an evening: one of their own dinners, leftovers, or takeout. */
export type Dinner =
  | { kind: "meal"; mealId: number; name: string; minutes: number | null; effort: Effort }
  | { kind: "leftovers" | "takeout"; name: string };
export type DinnerPick = { kind: "meal"; mealId: number } | { kind: "leftovers" | "takeout" };

export const KIND_NAME = { leftovers: "Leftovers", takeout: "Takeout" } as const;

export interface DinnerDay {
  /** YYYY-MM-DD in the family's timezone. */
  day: string;
  /** Null for an open evening. */
  dinner: Dinner | null;
}

export interface DinnerWeek {
  today: string;
  days: DinnerDay[];
  /** Whether the family has any dinners in Cody, so a page can stay quiet without. */
  any: boolean;
}

export interface MealsState extends DinnerWeek {
  meals: Meal[];
  /** Foods to avoid, in the family's own words. */
  avoid: string;
  /** False until an Anthropic API key is set on the server. */
  enabled: boolean;
}

/** One dinner Cody suggests. Nothing is saved until someone approves it. */
export interface DinnerIdea {
  day: string;
  /** One of the family's own, or null for a new one. */
  mealId: number | null;
  meal: MealFields;
  /** A short reason, such as "Late meeting, so this one takes 15 minutes". */
  why: string;
}

export interface DinnerIdeas {
  ideas: DinnerIdea[];
}

/** One evening someone approved. */
export interface ApprovedDinner {
  day: string;
  mealId: number | null;
  /** Only for a new dinner. It joins the ones they usually make. */
  meal?: MealFields | undefined;
}

export interface DinnersSaved {
  /** The dinners that are on the plan now, with what they need. */
  meals: Meal[];
}

/** Said wherever Cody names a dinner to a family that avoids something. */
export const CHECK_LABELS =
  "Cody can't tell if a food is safe for an allergy. Check the label every time.";

// ---------------------------------------------------------------- words

/** "20 min, easy". Empty when nothing is known. */
export function mealFacts(m: { minutes: number | null; effort: Effort }): string {
  const effort = m.effort === "some" ? "" : EFFORT_LABEL[m.effort].toLowerCase();
  return [m.minutes === null ? "" : lasts(m.minutes), effort].filter(Boolean).join(", ");
}

export const ingredientLine = (i: Ingredient): string =>
  [i.amount, i.name].filter(Boolean).join(" ");

/** One ingredient on each line, or with commas, as somebody typed them. */
export function readIngredients(text: string): Ingredient[] {
  const seen = new Map<string, Ingredient>();
  for (const piece of text.split(/\n|,(?!\d)/)) {
    const read = readItem(piece, [], true);
    if (!read) continue;
    const key = groceryWord(read.name);
    const there = seen.get(key);
    if (there) there.amount = addAmounts(there.amount, read.amount);
    else seen.set(key, { name: read.name, amount: read.amount });
  }
  return [...seen.values()].slice(0, INGREDIENTS_MAX);
}

/** Only a web address, so a link can never run code. */
export function realLink(text: string | null | undefined): string | null {
  const said = text?.trim();
  if (!said) return null;
  try {
    const url = new URL(/^[a-z]+:/i.test(said) ? said : `https://${said}`);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".")) return null;
    // A name or a password in an address is something Cody never stores.
    if (url.username || url.password) return null;
    return url.href.slice(0, 500);
  } catch {
    return null;
  }
}

export interface Need extends Ingredient {
  /** The dinners it is for. */
  meals: string[];
}

/** What some dinners need, each thing once. */
export function needsOf(meals: ReadonlyArray<Pick<Meal, "name" | "ingredients">>): Need[] {
  const needs = new Map<string, Need>();
  for (const meal of meals) {
    for (const { name, amount } of meal.ingredients) {
      const key = groceryWord(name);
      const need = needs.get(key);
      if (need) {
        need.amount = addAmounts(need.amount, amount);
        if (!need.meals.includes(meal.name)) need.meals.push(meal.name);
      } else needs.set(key, { name, amount, meals: [meal.name] });
    }
  }
  return [...needs.values()];
}

// ---------------------------------------------------------------- the tired evening

/** The longest ago first. One they never had comes before all of them. */
const longestAgo = (a: Meal, b: Meal) =>
  (a.lastOn ?? "").localeCompare(b.lastOn ?? "") || a.name.localeCompare(b.name);

/**
 * Two or three easy dinners for an evening when somebody is too tired. Not what is planned
 * tonight. One from later in the week may come, and then the two swap evenings.
 */
export function easyOnes(
  meals: readonly Meal[],
  days: readonly DinnerDay[],
  today: string,
): Meal[] {
  const on = (m: Meal) => days.find((d) => d.dinner?.kind === "meal" && d.dinner.mealId === m.id);
  const quick = (m: Meal) => m.effort === "easy" || (m.minutes !== null && m.minutes <= 20);
  return meals
    .filter((m) => quick(m) && on(m)?.day !== today)
    .sort((a, b) => {
      // Food for later in the week may not be in the house yet.
      const later = Number(on(a) !== undefined) - Number(on(b) !== undefined);
      return later || longestAgo(a, b);
    })
    .slice(0, 3);
}

/** All of them, the ones they haven't had for longest first. */
export const inTurn = (meals: readonly Meal[]): Meal[] => [...meals].sort(longestAgo);

/**
 * The first open evening after a day, or null when the plan is full. One that is busy comes
 * only when there is no other, because a dinner that has to wait takes some work.
 */
export function nextOpen(
  days: readonly DinnerDay[],
  after: string,
  busy: ReadonlySet<string> = new Set(),
): string | null {
  const open = days.filter((d) => d.day > after && d.dinner === null).map((d) => d.day);
  return open.find((day) => !busy.has(day)) ?? open[0] ?? null;
}

/** Some evenings in a row, tonight first. */
export const planDays = (today: string, days = PLAN_DAYS): string[] =>
  Array.from({ length: days }, (_, n) => addDays(today, n));

/** "Thursday, December 31". */
export const longDay = (day: string): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

/** The words in what a family avoids that a food has to have all of: "no peanuts" is one. */
const avoided = (avoid: string): string[][] =>
  avoid
    .split(/[\n,;.]|\b(?:and|or)\b/i)
    .map((part) => groceryWord(part).split(" "))
    .map((words) =>
      words.filter((w) => !/^(?:no|not|without|avoid|any|never|allergic|to)$/.test(w)),
    )
    .filter((words) => words.length > 0 && words.join("").length > 2);

/**
 * Whether a dinner names something the family avoids. Cody gets the same words and should
 * never suggest one, so this only catches what slipped through. It knows nothing about what
 * is inside a food, so it never means that a dinner is fine.
 */
export function namesAvoided(meal: Pick<MealFields, "name" | "ingredients">, avoid: string) {
  const foods = [meal.name, ...meal.ingredients.map((i) => i.name)].map(
    (name) => new Set(groceryWord(name).split(" ")),
  );
  return avoided(avoid).some((words) => foods.some((has) => words.every((w) => has.has(w))));
}

// ---------------------------------------------------------------- what Cody writes

/** Words that promise more than anyone can know from a list of ingredients. */
const PROMISES =
  /\b(?:safe (?:for|to eat|if|with)|allerg\w*|free (?:of|from)|(?:nut|peanut|dairy|gluten|egg|soy|milk|wheat|fish|shellfish|sesame)[- ]free|won't (?:trigger|cause)|contains? no)\b/i;
/** The same promises in a whole text, where "free from 3" and "allergist" are ordinary words. */
const PROMISE_IN_TEXT =
  /(?<!\bnot |n't )\bsafe (?:for|to eat|if|with)\b|\b(?:nut|peanut|dairy|gluten|egg|soy|milk|wheat|fish|shellfish|sesame)[- ]free\b|\bwon't (?:trigger|cause)\b|\bcontains? no\b|\bno (?:nuts|peanuts|dairy|gluten|eggs?|soy|milk|wheat|fish|shellfish|sesame|allergens)\b/gi;

/**
 * A text without the sentences that promise that a food is safe. Words from `facts` are the
 * family's own, such as an event called "Nut-free snack day", so those stay.
 */
export function dropPromises(text: string, facts = ""): string {
  const known = facts.toLowerCase();
  const promises = (s: string) =>
    (s.match(PROMISE_IN_TEXT) ?? []).some((words) => !known.includes(words.toLowerCase()));
  return text
    .split("\n")
    .map((line) =>
      promises(line)
        ? (line.match(/[^.!?]+[.!?]*\s*/g) ?? []).filter((s) => !promises(s)).join("")
        : line,
    )
    .join("\n")
    .trim();
}

/** Whose evening is how full stays with that person. */
const ABOUT_PEOPLE =
  /\b(?:chores?|minutes? free|free time|(?:your|his|her|their|\w+'s) (?:evening|night|list|load|plate)|more than|less than|busier|does (?:more|less))\b/i;

/**
 * A reason somebody may read out at the table. It never says that food is safe, compares two
 * people or tells one how full the other's evening is. Then a plain one takes its place.
 */
export function cleanWhy(
  why: string,
  meal: Pick<MealFields, "minutes" | "effort">,
  people: readonly string[],
): string {
  const said = why.replace(/\s+/g, " ").trim().slice(0, 140);
  const names = people.some((name) =>
    new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(said),
  );
  if (said && !names && !PROMISES.test(said) && !ABOUT_PEOPLE.test(said)) return said;
  if (meal.minutes !== null) return `Takes about ${meal.minutes} minutes`;
  return meal.effort === "easy" ? "An easy one" : "Not planned lately";
}

/** A warning is worth showing. A promise isn't, so it drops out. */
export const cleanCareful = (text: string | null | undefined): string | null => {
  const said = text?.replace(/\s+/g, " ").trim().slice(0, 200);
  // "Not safe for small children" is the kind of thing to keep.
  return said && !/(?<!\bnot |\w't )\bsafe\b|[- ]free\b/i.test(said) ? said : null;
};
