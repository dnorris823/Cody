// Every scheduled job Cody runs. To add one, add it to the list below.

import type { Db } from "./db.ts";
import { nudgeJobs } from "./evening.ts";
import type { Notifier } from "./push.ts";
import type { Job } from "./scheduler.ts";

export function allJobs(db: Db, notifier: Notifier, timezone: string): Job[] {
  return [...nudgeJobs(db, notifier, timezone)];
}
