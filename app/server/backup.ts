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

export function restic(args: string[], cwd?: string): Promise<string> {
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
}

/** Create the repository the first time. Safe to call every run. */
async function ensureRepository(): Promise<void> {
  try {
    await restic(["cat", "config"]);
  } catch {
    await restic(["init"]);
  }
}

/** Snapshot, upload, then thin out old snapshots. */
export async function backupNow(db: Db, dataDir: string): Promise<void> {
  if (!backupConfigured()) throw new Error("Backups aren't configured. Set RESTIC_REPOSITORY.");
  const staging = snapshot(db, dataDir);
  try {
    await ensureRepository();
    // Back up from inside the folder so snapshots hold plain file names.
    await restic(["backup", ".", "--tag", "cody", "--host", "cody"], staging);
    await restic([
      "forget",
      "--tag",
      "cody",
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
