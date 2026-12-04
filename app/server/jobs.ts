// Every scheduled job Cody runs. To add one, add it to the list below.

import type { Db } from "./db.ts";
import type { Job } from "./scheduler.ts";

export function allJobs(_db: Db): Job[] {
  return [];
}
