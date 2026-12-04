// Run a backup now, outside the nightly schedule.
//
//   npm run backup
//   docker compose exec cody node scripts/backup.ts

import { backupNow } from "../server/backup.ts";
import { loadConfig } from "../server/config.ts";
import { openDb } from "../server/db.ts";

const config = loadConfig();
try {
  await backupNow(openDb(config.dbPath), config.dataDir);
  console.log("Backup done.");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
