// Every scheduled job Cody runs. To add one, add it to the list below.

import { env } from "node:process";
import { expireAttachmentsJob } from "./attachments.ts";
import { backupNow, backupsEnabled } from "./backup.ts";
import type { Db } from "./db.ts";
import { nudgeJobs } from "./evening.ts";
import { laterJob } from "./later.ts";
import type { Notifier } from "./push.ts";
import { daily, type Job } from "./scheduler.ts";
import { expireSessionsJob } from "./sessions.ts";

export interface JobOptions {
  notifier: Notifier;
  timezone: string;
  dataDir: string;
}

export function allJobs(db: Db, options: JobOptions): Job[] {
  const jobs = [
    ...nudgeJobs(db, options.notifier, options.timezone),
    laterJob(db, options.notifier),
    expireSessionsJob,
    expireAttachmentsJob,
  ];
  // Development mode skips the nightly backup unless CODY_DEV_BACKUPS=1.
  if (backupsEnabled()) {
    jobs.push(
      daily("backup", env.CODY_BACKUP_TIME ?? "03:00", () => backupNow(db, options.dataDir)),
    );
  }
  return jobs;
}
