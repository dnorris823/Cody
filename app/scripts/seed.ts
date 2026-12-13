// Fills an empty database with invented people and chores for development.
// Everything here is made up. Real family data never goes in this repository.

import { loadConfig } from "../server/config.ts";
import { openDb } from "../server/db.ts";
import { createPerk } from "../server/perks.ts";
import * as repo from "../server/repo.ts";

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

const tz = config.timezone;
repo.createChore(db, system, tz, {
  title: "Run the dishwasher",
  areaId: kitchen.id,
  assigneeId: null,
  cadence: "daily",
});
repo.createChore(db, system, tz, {
  title: "Wash bottles",
  areaId: kitchen.id,
  assigneeId: null,
  cadence: "daily",
});
repo.createChore(db, system, tz, {
  title: "Wipe the counters",
  areaId: kitchen.id,
  assigneeId: null,
  cadence: "daily",
});
repo.createChore(db, system, tz, {
  title: "Fold and put away",
  areaId: laundry.id,
  assigneeId: null,
  cadence: "weekly",
});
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
});
repo.createChore(db, system, tz, {
  title: "Mow the lawn",
  areaId: null,
  assigneeId: alex.id,
  cadence: "weekly",
  seasonFrom: "04-01",
  seasonTo: "10-31",
});

createPerk(db, system, { title: "Pick the movie", price: 20 });
createPerk(db, system, { title: "Skip dishes for a night", price: 30 });
createPerk(db, system, { title: "Choose takeout", price: 50 });

console.log(
  `Seeded ${repo.listUsers(db).length} people, 3 areas, 8 chores and 3 perks into ${config.dbPath}.`,
);
