// Every scheduled job Cody runs. To add one, add it to the list below.

import { env } from "node:process";
import { expireAttachmentsJob } from "./attachments.ts";
import { backupNow, backupsEnabled } from "./backup.ts";
import { type BriefWriter, briefJobs } from "./briefs.ts";
import type { Calendar } from "./calendar.ts";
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
  /** Brief jobs run only with both. No writer means no API key is set. */
  calendar?: Calendar;
  briefWriter?: BriefWriter | null;
}

export function allJobs(db: Db, options: JobOptions): Job[] {
  const { notifier, timezone, calendar, briefWriter } = options;
  const jobs = [
    ...nudgeJobs(db, notifier, timezone),
    ...(calendar
      ? briefJobs({ db, timezone, calendar, notifier, writer: briefWriter ?? null })
      : []),
    laterJob(db, notifier),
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
