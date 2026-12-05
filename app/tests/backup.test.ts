import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backupNow, backupsEnabled, snapshot } from "../server/backup.ts";
import { openDb } from "../server/db.ts";
import * as repo from "../server/repo.ts";

let dir: string;
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("backup snapshot", () => {
  it("copies a consistent database and the push keys into a staging folder", () => {
    dir = mkdtempSync(join(tmpdir(), "cody-backup-"));
    const db = openDb(join(dir, "cody.db"));
    repo.createUser(db, { userId: null, via: "system" }, { name: "Alex" });
    writeFileSync(join(dir, "vapid.json"), '{"publicKey":"p","privateKey":"k"}');

    const staging = snapshot(db, dir);

    expect(readFileSync(join(staging, "vapid.json"), "utf8")).toContain("publicKey");
    const copy = openDb(join(staging, "cody.db"));
    expect(repo.listUsers(copy).map((u) => u.name)).toEqual(["Alex"]);
    copy.close();
    db.close();
  });

  it("starts from an empty staging folder each time", () => {
    dir = mkdtempSync(join(tmpdir(), "cody-backup-"));
    const db = openDb(join(dir, "cody.db"));
    const staging = snapshot(db, dir);
    writeFileSync(join(staging, "leftover.txt"), "old");
    snapshot(db, dir);
    expect(existsSync(join(staging, "leftover.txt"))).toBe(false);
    db.close();
  });
});

describe("the nightly backup job", () => {
  it("is scheduled only when a restic repository is configured", async () => {
    const { allJobs } = await import("../server/jobs.ts");
    const { memoryNotifier } = await import("../server/push.ts");
    const db = openDb(":memory:");
    const options = { notifier: memoryNotifier(), timezone: "UTC", dataDir: "." };
    const names = () => allJobs(db, options).map((j) => j.name);

    const saved = { repo: process.env.RESTIC_REPOSITORY, pass: process.env.RESTIC_PASSWORD };
    try {
      delete process.env.RESTIC_REPOSITORY;
      expect(names()).not.toContain("backup");
      process.env.RESTIC_REPOSITORY = "/tmp/repo";
      process.env.RESTIC_PASSWORD = "test";
      expect(names()).toContain("backup");
    } finally {
      if (saved.repo === undefined) delete process.env.RESTIC_REPOSITORY;
      else process.env.RESTIC_REPOSITORY = saved.repo;
      if (saved.pass === undefined) delete process.env.RESTIC_PASSWORD;
      else process.env.RESTIC_PASSWORD = saved.pass;
    }
  });
});

// The live copy and development mode can share one .env and one repository
// (issue 65). These run against a fake restic. CI never reaches Backblaze.
describe("live and development backups stay apart", () => {
  const keys = ["RESTIC_REPOSITORY", "RESTIC_PASSWORD", "CODY_DEV", "CODY_DEV_BACKUPS"] as const;
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
    process.env.RESTIC_REPOSITORY = "/tmp/repo";
    process.env.RESTIC_PASSWORD = "test";
    delete process.env.CODY_DEV;
    delete process.env.CODY_DEV_BACKUPS;
  });
  afterEach(() => {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  function fakeRestic() {
    const calls: string[][] = [];
    const run = async (args: string[]) => {
      calls.push(args);
      return "";
    };
    return { calls, run };
  }

  async function backUp(source: "live" | "dev") {
    dir = mkdtempSync(join(tmpdir(), "cody-backup-"));
    const db = openDb(join(dir, "cody.db"));
    const { calls, run } = fakeRestic();
    try {
      await backupNow(db, dir, { source, run });
    } finally {
      db.close();
    }
    const of = (command: string) => calls.find((c) => c[0] === command) ?? [];
    return { backup: of("backup"), forget: of("forget") };
  }

  it("tags live snapshots live, on host cody", async () => {
    const { backup, forget } = await backUp("live");
    expect(backup).toEqual(["backup", ".", "--tag", "cody,live", "--host", "cody"]);
    expect(forget.slice(0, 5)).toEqual(["forget", "--tag", "cody,live", "--host", "cody"]);
  });

  it("tags development snapshots dev, on host cody-dev", async () => {
    process.env.CODY_DEV_BACKUPS = "1";
    const { backup, forget } = await backUp("dev");
    expect(backup).toEqual(["backup", ".", "--tag", "cody,dev", "--host", "cody-dev"]);
    expect(forget.slice(0, 5)).toEqual(["forget", "--tag", "cody,dev", "--host", "cody-dev"]);
  });

  it("refuses a development backup unless asked", async () => {
    await expect(backUp("dev")).rejects.toThrow(/Development mode makes no backups/);
    expect(backupsEnabled("dev")).toBe(false);
    expect(backupsEnabled("live")).toBe(true);
  });

  it("schedules no nightly backup in development mode", async () => {
    const { allJobs } = await import("../server/jobs.ts");
    const { memoryNotifier } = await import("../server/push.ts");
    const db = openDb(":memory:");
    const names = () =>
      allJobs(db, { notifier: memoryNotifier(), timezone: "UTC", dataDir: "." }).map((j) => j.name);

    process.env.CODY_DEV = "1";
    expect(names()).not.toContain("backup");
    process.env.CODY_DEV_BACKUPS = "1";
    expect(names()).toContain("backup");
    delete process.env.CODY_DEV;
    delete process.env.CODY_DEV_BACKUPS;
    expect(names()).toContain("backup");
  });
});
