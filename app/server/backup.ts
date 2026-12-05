// Nightly encrypted backups with restic (D16, issue 21).
//
// The database is copied with VACUUM INTO first, which gives a consistent
// file even while the app keeps writing. That copy and the push keys go to
// restic, which encrypts before anything leaves the machine. Backblaze, or
// whatever the repository is, only ever sees ciphertext.
//
// Configure with restic's own environment variables:
//   RESTIC_REPOSITORY      for example b2:cody-backups:cody
//   RESTIC_PASSWORD_FILE   or RESTIC_PASSWORD
//   B2_ACCOUNT_ID, B2_ACCOUNT_KEY   for Backblaze
//
// The live copy and the development copy can share one .env, and so one
// repository (issue 65). Each snapshot carries its source as a tag and a
// host, and every forget and restore filters on both. A restore of the live
// copy can then never bring back invented development data. Development makes
// no backups unless CODY_DEV_BACKUPS=1.

import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { env } from "node:process";
import type { Db } from "./db.ts";

/** Files next to the database that a restore needs. */
const COMPANIONS = ["vapid.json", "google-token.json"];

export function backupConfigured(): boolean {
  return Boolean(env.RESTIC_REPOSITORY && (env.RESTIC_PASSWORD || env.RESTIC_PASSWORD_FILE));
}

/** Which copy of Cody a snapshot came from. */
export type BackupSource = "live" | "dev";

/** The source of this process: development mode is `dev`, anything else is `live`. */
export function backupSource(): BackupSource {
  return env.CODY_DEV === "1" ? "dev" : "live";
}

/** The restic tag and host that keep one source's snapshots apart from the other's. */
export function snapshotFilter(source: BackupSource): string[] {
  return ["--tag", `cody,${source}`, "--host", source === "live" ? "cody" : "cody-dev"];
}

/** Whether this process should back up: live always, development only when asked. */
export function backupsEnabled(source: BackupSource = backupSource()): boolean {
  return backupConfigured() && (source === "live" || env.CODY_DEV_BACKUPS === "1");
}

/** Write a consistent copy of everything worth keeping into a fresh folder. */
export function snapshot(db: Db, dataDir: string): string {
  const staging = join(dataDir, "backup-staging");
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  const target = join(staging, "cody.db").replaceAll("'", "''");
  db.exec(`VACUUM INTO '${target}'`);
  for (const name of COMPANIONS) {
    const source = join(dataDir, name);
    if (existsSync(source)) copyFileSync(source, join(staging, name));
  }
  return staging;
}

export type Restic = (args: string[], cwd?: string) => Promise<string>;

export const restic: Restic = (args, cwd) => {
  return new Promise((resolve, reject) => {
    const child = spawn("restic", args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => {
      out += chunk;
    });
    child.stderr.on("data", (chunk) => {
      err += chunk;
    });
    child.on("error", (error) =>
      reject(new Error(`Couldn't run restic. Is it installed? (${error.message})`)),
    );
    child.on("close", (code) =>
      code === 0 ? resolve(out) : reject(new Error(`restic ${args[0]} failed: ${err.trim()}`)),
    );
  });
};

/** Create the repository the first time. Safe to call every run. */
async function ensureRepository(run: Restic): Promise<void> {
  try {
    await run(["cat", "config"]);
  } catch {
    await run(["init"]);
  }
}

/** Snapshot, upload, then thin out this source's old snapshots. */
export async function backupNow(
  db: Db,
  dataDir: string,
  options: { source?: BackupSource; run?: Restic } = {},
): Promise<void> {
  const source = options.source ?? backupSource();
  const run = options.run ?? restic;
  if (!backupConfigured()) throw new Error("Backups aren't configured. Set RESTIC_REPOSITORY.");
  if (!backupsEnabled(source)) {
    throw new Error(
      "Development mode makes no backups. Set CODY_DEV_BACKUPS=1 to back up development data. " +
        "It is kept apart from the live backups.",
    );
  }
  const staging = snapshot(db, dataDir);
  try {
    await ensureRepository(run);
    // Back up from inside the folder so snapshots hold plain file names.
    await run(
      ["backup", ".", "--tag", `cody,${source}`, "--host", source === "live" ? "cody" : "cody-dev"],
      staging,
    );
    await run([
      "forget",
      ...snapshotFilter(source),
      "--keep-daily",
      "14",
      "--keep-weekly",
      "8",
      "--keep-monthly",
      "12",
      "--prune",
    ]);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
