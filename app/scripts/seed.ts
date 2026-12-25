// Fills an empty database with invented people and chores for development.
// Everything here is made up. Real family data never goes in this repository.

import { loadConfig } from "../server/config.ts";
import { addDays, localDate } from "../server/dates.ts";
import { openDb } from "../server/db.ts";
import { createStore, syncGroceries } from "../server/groceries.ts";
import { createMeal, setAvoid, setDinner } from "../server/meals.ts";
import { createPerk } from "../server/perks.ts";
import { createPlan } from "../server/plans.ts";
import * as repo from "../server/repo.ts";
import type { NewOp } from "../shared/groceries.ts";
import { type Effort, readIngredients } from "../shared/meals.ts";

const config = loadConfig();
const db = openDb(config.dbPath);

if (repo.listUsers(db).length > 0) {
  console.log("The database already has people in it. Seed skipped.");
  process.exit(0);
}

const system: repo.Actor = { userId: null, via: "system" };
const alex = repo.createUser(db, system, {
  name: "Alex",
  tailscaleLogin: "alex@example.com",
  color: "#e4572e",
});
const sam = repo.createUser(db, system, {
  name: "Sam",
  tailscaleLogin: "sam@example.com",
  color: "#2e86ab",
});

const kitchen = repo.createArea(db, system, { name: "Kitchen", ownerId: alex.id });
const laundry = repo.createArea(db, system, { name: "Laundry", ownerId: sam.id });
const nursery = repo.createArea(db, system, { name: "Nursery", ownerId: sam.id });

const minimum = repo.listTags(db).find((t) => t.builtin);
const tonight = minimum ? [minimum.id] : [];
const outside = repo.createTag(db, system, {
  name: "Outside",
  color: "#3f8f5a",
  points: 0,
  goesFirst: false,
});
const yuck = repo.createTag(db, system, {
  name: "Nobody's favorite",
  color: "#c9a227",
  points: 2,
  goesFirst: false,
});

const tz = config.timezone;
repo.createChore(db, system, tz, {
  title: "Run the dishwasher",
  areaId: kitchen.id,
  assigneeId: null,
  cadence: "daily",
  tagIds: tonight,
});
repo.createChore(db, system, tz, {
  title: "Wash bottles",
  areaId: kitchen.id,
  assigneeId: null,
  cadence: "daily",
  tagIds: tonight,
});
repo.createChore(db, system, tz, {
  title: "Wipe the counters",
  areaId: kitchen.id,
  assigneeId: null,
  cadence: "daily",
});
const washer = repo.createChore(db, system, tz, {
  title: "Run the washer",
  areaId: laundry.id,
  assigneeId: alex.id,
  cadence: "weekly",
});
const fold = repo.createChore(db, system, tz, {
  title: "Fold and put away",
  areaId: laundry.id,
  assigneeId: null,
  cadence: "weekly",
});
repo.addWait(db, system, tz, fold.id, washer.id);
repo.createChore(db, system, tz, {
  title: "Change the sheets",
  areaId: laundry.id,
  assigneeId: alex.id,
  cadence: "weekly",
});
repo.createChore(db, system, tz, {
  title: "Restock diapers",
  areaId: nursery.id,
  assigneeId: null,
  cadence: "weekly",
});
repo.createChore(db, system, tz, {
  title: "Water the plants",
  areaId: kitchen.id,
  assigneeId: null,
  cadence: "every",
  everyDays: 3,
  flexible: true,
  tagIds: [outside.id],
});

repo.createChore(db, system, tz, {
  title: "Scrub the trash can",
  areaId: kitchen.id,
  assigneeId: null,
  cadence: "every",
  everyDays: 30,
  tagIds: [outside.id, yuck.id],
});
repo.createChore(db, system, tz, {
  title: "Mow the lawn",
  areaId: null,
  assigneeId: alex.id,
  cadence: "weekly",
  seasonFrom: "04-01",
  seasonTo: "10-31",
});

// Tasks, done once. One is due soon, one shows later, one has no dates, and
// one has nobody, so it is up for grabs.
const today = localDate(new Date(), tz);
repo.createChore(db, system, tz, {
  title: "Return the library books",
  areaId: null,
  assigneeId: alex.id,
  cadence: "once",
  energy: "low",
  dueOn: addDays(today, 2),
});
repo.createChore(db, system, tz, {
  title: "Buy sunscreen",
  areaId: null,
  assigneeId: sam.id,
  cadence: "once",
  energy: "low",
  startsOn: addDays(today, 21),
  dueOn: addDays(today, 35),
});
repo.createChore(db, system, tz, {
  title: "Fix the cabinet door",
  areaId: kitchen.id,
  assigneeId: null,
  cadence: "once",
});
repo.createChore(db, system, tz, {
  title: "Book the pet sitter",
  areaId: null,
  assigneeId: null,
  cadence: "once",
  energy: "low",
  dueOn: addDays(today, 3),
});

// A plan with tasks behind it, ready now and still to come, and one exact date.
// Some of them wait for others.
const { tasks } = createPlan(db, system, tz, {
  title: "Beach trip",
  kind: "trip",
  eventOn: addDays(today, 16),
  endsOn: addDays(today, 23),
  tasks: [
    { title: "Pick the dates", dueOffset: -16 },
    { title: "Book the train", dueOffset: -18 },
    { title: "Find someone to feed the cat", dueOffset: -14, assigneeId: alex.id },
    { title: "Check everyone's travel documents", dueOffset: -11 },
    { title: "Renew the library card", dueOn: addDays(today, 4) },
    { title: "Ask a neighbour to collect the mail", dueOffset: -7, showDays: 10 },
    { title: "Wash the beach towels", dueOffset: -4, energy: "low" },
    { title: "Pack snacks for the train", dueOffset: -2 },
    { title: "Take out the trash and lock up", dueOffset: 0, showDays: 1 },
    { title: "Unpack and start the laundry", dueOffset: 8, showDays: 1 },
  ],
});
const [dates, train, , documents, , , , snacks, lockUp] = tasks;
for (const [then, first] of [
  [train, dates],
  [documents, train],
  [snacks, train],
  [lockUp, snacks],
]) {
  if (then && first) repo.addWait(db, system, tz, then.id, first.id);
}
if (dates) repo.completeChore(db, { userId: sam.id, via: "app" }, tz, dates.id);

// The grocery list, with two made-up stores. The weeks before are there too, so "Running
// low?" has something to say.
const market = createStore(db, system, { name: "Corner Market" });
const barn = createStore(db, system, { name: "Big Barn" });
let sent = 0;
const op = (daysAgo: number, change: NewOp) => ({
  ...change,
  key: `seed-op-${++sent}`,
  at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
});
const buy = (name: string, amount = "", storeId: number | null = null): NewOp => ({
  kind: "add",
  name,
  amount,
  storeId,
  section: null,
});
const shopper: repo.Actor = { userId: sam.id, via: "app" };
for (const [name, every] of [
  ["Milk", 7],
  ["Bananas", 6],
  ["Coffee", 14],
  ["Paper towels", 20],
] as const) {
  for (let ago = every * 3; ago >= every; ago -= every) {
    if (ago > 59) continue;
    const added = op(ago, buy(name));
    const bought = op(ago, { kind: "check", item: added.key, checked: true });
    const away = op(ago, { kind: "clear", items: [added.key] });
    syncGroceries(db, shopper, tz, { ops: [added, bought, away] });
  }
}
syncGroceries(db, shopper, tz, {
  ops: [
    buy("Eggs", "1 dozen"),
    buy("Chicken thighs", "2 lb"),
    buy("Tomatoes", "4"),
    buy("Tortillas", "", market.id),
    buy("Cheddar"),
    buy("Black beans", "2 cans"),
    buy("Rice", "10 lb", barn.id),
    buy("Dish soap", "", barn.id),
    buy("Oat milk", "", market.id),
    buy("Frozen peas"),
    buy("Baby wipes", "1 case", barn.id),
    buy("Onions", "3"),
    buy("Apples", "6"),
    buy("Olive oil"),
  ].map((change) => op(0, change)),
});

// Dinners. Two were planned last week, two are for this week, and most evenings are open.
const dinner = (
  name: string,
  minutes: number,
  effort: Effort,
  ingredients: string,
  careful: string | null = null,
) =>
  createMeal(db, system, {
    name,
    minutes,
    effort,
    ingredients: readIngredients(ingredients),
    link: null,
    careful,
  });
const tacos = dinner("Tacos", 25, "easy", "1 lb ground beef, tortillas, cheddar, salsa, lettuce");
const chili = dinner(
  "White bean chili",
  50,
  "some",
  "3 cans white beans, 2 onions, 1 lb chicken thighs, sour cream",
);
dinner("Pesto pasta with peas", 15, "easy", "1 lb pasta, pesto, frozen peas, parmesan");
const salmon = dinner(
  "Sheet pan salmon",
  35,
  "some",
  "4 salmon fillets, 2 lb potatoes, broccoli, 2 lemons",
);
dinner("Eggs and toast", 10, "easy", "1 dozen eggs, bread, 4 tomatoes");
dinner(
  "Lasagna",
  100,
  "lots",
  "lasagna noodles, 1 lb Italian sausage, ricotta, mozzarella, marinara",
);
dinner(
  "Sausages and slaw",
  20,
  "easy",
  "1 pack sausages, coleslaw mix, buns",
  "Cut sausages lengthwise for small children.",
);
setDinner(db, system, addDays(today, -4), { kind: "meal", mealId: tacos.id });
setDinner(db, system, addDays(today, -9), { kind: "meal", mealId: salmon.id });
setDinner(db, system, today, { kind: "meal", mealId: chili.id });
setDinner(db, system, addDays(today, 2), { kind: "meal", mealId: salmon.id });
setAvoid(db, system, "No mushrooms. Nothing very spicy.");

createPerk(db, system, { title: "Pick the movie", price: 20 });
createPerk(db, system, { title: "Skip dishes for a night", price: 30 });
createPerk(db, system, { title: "Choose takeout", price: 50 });

console.log(
  `Seeded ${repo.listUsers(db).length} people, 3 areas, 10 chores, 4 tasks, 1 plan, 2 tags, 3 perks, 7 dinners and a grocery list into ${config.dbPath}.`,
);
