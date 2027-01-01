// Every scheduled job Cody runs. To add one, add it to the list below.

import { env } from "node:process";
import { expireAttachmentsJob } from "./attachments.ts";
import { backupNow, backupsEnabled } from "./backup.ts";
import { type BriefDeps, type BriefWriter, briefJobs } from "./briefs.ts";
import type { TopicSearcher } from "./briefTopics.ts";
import type { Calendar } from "./calendar.ts";
import { closePlansJob } from "./closePlans.ts";
import { limitAlertsJob } from "./costAlerts.ts";
import type { Db } from "./db.ts";
import { nudgeJobs } from "./evening.ts";
import { feedbackDir, feedbackJob, githubIssues } from "./feedback.ts";
import { laterJob } from "./later.ts";
import { dropPhotosJob } from "./notePhotos.ts";
import { type OfferJobDeps, offerJob } from "./offerJob.ts";
import type { Notifier } from "./push.ts";
import { resetNudgeJobs } from "./reset.ts";
import { daily, type Job } from "./scheduler.ts";
import { expireSessionsJob } from "./sessions.ts";
import { snowAlertsJob } from "./snowAlerts.ts";

export interface JobOptions {
  notifier: Notifier;
  timezone: string;
  dataDir: string;
  /** Brief jobs run only with both. No writer means no API key is set. */
  calendar?: Calendar;
  briefWriter?: BriefWriter | null;
  /** Looks up a brief's topics on the web. */
  topicSearcher?: TopicSearcher | null;
  /** With this and a calendar, Cody looks for events to plan for. */
  config?: OfferJobDeps["config"];
  /** For the weather in the morning brief, and to tell about snow. */
  weather?: BriefDeps["weather"];
}

export function allJobs(db: Db, options: JobOptions): Job[] {
  const { notifier, timezone, calendar, briefWriter, topicSearcher, config, weather } = options;
  const jobs = [
    ...nudgeJobs(db, notifier, timezone, calendar),
    // The reset needs Cody, so without an API key nobody hears about it.
    ...(config?.anthropicApiKey ? resetNudgeJobs(db, notifier, timezone) : []),
    // Before the briefs, which name a new offer. Jobs due in one tick run in this order.
    ...(calendar && config ? [offerJob({ db, config, calendar })] : []),
    ...(calendar
      ? briefJobs({
          db,
          timezone,
          calendar,
          notifier,
          writer: briefWriter ?? null,
          searcher: topicSearcher,
          weather,
        })
      : []),
    laterJob(db, notifier),
    limitAlertsJob(db, notifier),
    ...(weather ? [snowAlertsJob(db, notifier, weather)] : []),
    ...(config?.github
      ? [feedbackJob(db, githubIssues(config.github), notifier, feedbackDir(options.dataDir))]
      : []),
    expireSessionsJob,
    closePlansJob,
    expireAttachmentsJob,
    dropPhotosJob,
  ];
  // Development mode skips the nightly backup unless CODY_DEV_BACKUPS=1.
  if (backupsEnabled()) {
    jobs.push(
      daily("backup", env.CODY_BACKUP_TIME ?? "03:00", () => backupNow(db, options.dataDir)),
    );
  }
  return jobs;
}
