// Restore the latest backup into the data folder.
//
//   npm run restore                  refuses if a database is already there
//   npm run restore -- --force       replaces it
//   npm run restore -- --from live   picks the source explicitly
//
// Each copy restores its own snapshots by default: the live copy restores
// live snapshots, and development mode restores development ones. Pass
// `--from live` in development to look at real data on the PC.
//
// Stop the app first. Under Docker:
//   docker compose stop cody
//   docker compose run --rm cody node scripts/restore.ts
//   docker compose start cody

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { type BackupSource, backupSource, restic, snapshotFilter } from "../server/backup.ts";
import { loadConfig } from "../server/config.ts";

const config = loadConfig();
const force = process.argv.includes("--force");

function chosenSource(): BackupSource {
  const at = process.argv.indexOf("--from");
  if (at === -1) return backupSource();
  const value = process.argv[at + 1];
  if (value === "live" || value === "dev") return value;
  console.error("--from takes live or dev.");
  process.exit(1);
}
const source = chosenSource();

if (existsSync(config.dbPath) && !force) {
  console.error(
    `${config.dbPath} already exists. Stop the app, then run again with --force to replace it.`,
  );
  process.exit(1);
}

const target = join(config.dataDir, "restore-staging");
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
try {
  console.log(`Restoring the latest ${source} snapshot.`);
  await restic(["restore", "latest", ...snapshotFilter(source), "--target", target]);
  const files = readdirSync(target);
  if (!files.includes("cody.db")) {
    throw new Error(`The latest ${source} snapshot has no cody.db in it.`);
  }
  // The live database's journal files belong to the old copy.
  for (const suffix of ["-wal", "-shm"]) rmSync(`${config.dbPath}${suffix}`, { force: true });
  copyFileSync(join(target, "cody.db"), config.dbPath);
  for (const name of files.filter((f) => f !== "cody.db")) {
    copyFileSync(join(target, name), join(config.dataDir, name));
  }
  console.log(`Restored ${files.join(", ")} into ${config.dataDir}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  rmSync(target, { recursive: true, force: true });
}
