// High fives (issue 107): the push to the person who did the chore. The high
// fives themselves live in repo.ts.

import type { HighFive } from "../shared/types.ts";
import type { Db } from "./db.ts";
import { type Notifier, notifyUser } from "./push.ts";
import { getUser, resolveSettings } from "./repo.ts";

function wantsHighFives(db: Db, userId: number): boolean {
  const setting = resolveSettings(db, userId).find((s) => s.key === "notifyOnHighFive");
  return setting?.effective === true;
}

/** Tell the person who did the chore, unless they turned it off. */
export async function highFived(
  db: Db,
  notifier: Notifier,
  highFive: HighFive,
  doerId: number,
  choreTitle: string,
): Promise<void> {
  if (!wantsHighFives(db, doerId)) return;
  const from = getUser(db, highFive.fromUserId)?.name ?? "Someone";
  await notifyUser(db, notifier, doerId, {
    title: "High five!",
    body: `${from} high-fived you for "${choreTitle}".`,
    url: "/me",
    tag: `high-five-${highFive.id}`,
  });
}
