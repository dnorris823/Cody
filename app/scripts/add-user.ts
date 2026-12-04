// Adds a person who can sign in through Tailscale.
//
//   npm run user:add -- "Name" you@example.com [#hexcolor]
//
// The login is the email Tailscale shows for that person in the admin console.

import { loadConfig } from "../server/config.ts";
import { openDb } from "../server/db.ts";
import * as repo from "../server/repo.ts";

const [name, login, color] = process.argv.slice(2);
if (!name || !login) {
  console.error('Usage: npm run user:add -- "Name" tailscale-login@example.com [#hexcolor]');
  process.exit(1);
}

const db = openDb(loadConfig().dbPath);
if (repo.getUserByLogin(db, login)) {
  console.error(`${login} is already a Cody user.`);
  process.exit(1);
}
const user = repo.createUser(
  db,
  { userId: null, via: "system" },
  {
    name,
    tailscaleLogin: login,
    ...(color ? { color } : {}),
  },
);
console.log(`Added ${user.name} (${login}) as user ${user.id}.`);
