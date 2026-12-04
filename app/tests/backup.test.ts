import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { snapshot } from "../server/backup.ts";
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
