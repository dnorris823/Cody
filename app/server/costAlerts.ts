// One notification when Cody reaches 80% of the month's limit, and one at 100%. They go to
// whoever has "Tell me when Cody nears its limit" on. Cody keeps working either way.

import { formatUsd, markReached, monthName, wholeUsd } from "../shared/costs.ts";
import { monthlyLimit } from "./costs.ts";
import type { Db } from "./db.ts";
import { type Notifier, notifyUser, type PushMessage } from "./push.ts";
import { agentSpend, listUsers, resolveSettings } from "./repo.ts";
import type { Job } from "./scheduler.ts";

/** It can wait until morning. The first hour it may arrive, and the first it may not. */
const AWAKE = { from: 8, until: 22 };

const hourIn = (now: Date, timezone: string): number =>
  Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      hourCycle: "h23",
    }).format(now),
  );

export function limitMessage(
  mark: number,
  costUsd: number,
  limitUsd: number,
  month: string,
): PushMessage {
  const past = mark >= 100;
  return {
    title: past
      ? `Cody has reached its limit for ${monthName(month)}`
      : `Cody is close to its limit for ${monthName(month)}`,
    body: `${formatUsd(costUsd)} of ${wholeUsd(limitUsd)}. Cody keeps working${
      past ? ", unless the Anthropic console has a limit of its own" : ""
    }.`,
    url: "/costs",
    tag: "cost-limit",
  };
}

/**
 * Send what is due. A mark counts as sent once a device took it, so somebody who turns
 * notifications on later in the month still hears. Going past both marks at once sends
 * only the second.
 */
export async function sendLimitAlerts(
  db: Db,
  notifier: Notifier,
  timezone: string,
  now: Date,
): Promise<number> {
  const hour = hourIn(now, timezone);
  if (hour < AWAKE.from || hour >= AWAKE.until) return 0;
  const { month, costUsd } = agentSpend(db, timezone, now);
  const limitUsd = monthlyLimit(db);
  const mark = markReached(costUsd, limitUsd);
  if (mark === null) return 0;
  let sent = 0;
  for (const { id } of listUsers(db)) {
    const wants = resolveSettings(db, id).find((s) => s.key === "notifyOnLimit")?.effective;
    if (wants !== true) continue;
    const told = db
      .prepare("SELECT 1 FROM cost_alerts WHERE user_id = ? AND month = ? AND percent >= ?")
      .get(id, month, mark);
    if (told) continue;
    const devices = await notifyUser(
      db,
      notifier,
      id,
      limitMessage(mark, costUsd, limitUsd, month),
    );
    if (devices === 0) continue;
    db.prepare(
      "INSERT INTO cost_alerts (user_id, month, percent, sent_at) VALUES (?, ?, ?, ?)",
    ).run(id, month, mark, now.toISOString());
    sent++;
  }
  return sent;
}

export function limitAlertsJob(db: Db, notifier: Notifier): Job {
  return {
    name: "cost-limit",
    due: () => true,
    run: async (ctx) => {
      await sendLimitAlerts(db, notifier, ctx.timezone, ctx.now);
    },
  };
}
