// Every scheduled job Cody runs. To add one, add it to the list below.

import { env } from "node:process";
import { backupConfigured, backupNow } from "./backup.ts";
import type { Db } from "./db.ts";
import { nudgeJobs } from "./evening.ts";
import type { Notifier } from "./push.ts";
import { daily, type Job } from "./scheduler.ts";

export interface JobOptions {
  notifier: Notifier;
  timezone: string;
  dataDir: string;
}

export function allJobs(db: Db, options: JobOptions): Job[] {
  const jobs = [...nudgeJobs(db, options.notifier, options.timezone)];
  if (backupConfigured()) {
    jobs.push(
      daily("backup", env.CODY_BACKUP_TIME ?? "03:00", () => backupNow(db, options.dataDir)),
    );
  }
  return jobs;
}
