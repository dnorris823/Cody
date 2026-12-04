// Every scheduled job Cody runs. To add one, add it to the list below.

import type { Db } from "./db.ts";
import type { Notifier } from "./push.ts";
import type { Job } from "./scheduler.ts";

export function allJobs(_db: Db, _notifier: Notifier): Job[] {
  return [];
}
