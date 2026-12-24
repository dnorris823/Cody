// Tells people when someone else gives them a chore or an area (issue 19).

import { staysQuiet } from "../shared/made.ts";
import { kindOf } from "../shared/tasks.ts";
import type { Area, Chore, Plan } from "../shared/types.ts";
import type { Db } from "./db.ts";
import { aboutChore, type Notifier, notifyUser, type PushMessage } from "./push.ts";
import { type Actor, getUser, resolveSettings } from "./repo.ts";

function wantsAssignmentNotices(db: Db, userId: number): boolean {
  const setting = resolveSettings(db, userId).find((s) => s.key === "notifyOnAssign");
  return setting?.effective === true;
}

/** Who gave it, for the title of a notification. */
function giver(db: Db, actor: Actor): string {
  return actor.userId === null ? "Cody" : (getUser(db, actor.userId)?.name ?? "Someone");
}

async function tell(
  db: Db,
  notifier: Notifier,
  actor: Actor,
  to: number | null,
  body: string,
  url: string,
  chore?: Chore,
): Promise<void> {
  // Nobody needs telling that they gave themselves a chore.
  if (to === null || to === actor.userId) return;
  if (!wantsAssignmentNotices(db, to)) return;
  const what = chore ? kindOf(chore) : "chore";
  const message: PushMessage = {
    title: `${giver(db, actor)} gave you a ${what}`,
    body,
    url,
    tag: url,
  };
  await notifyUser(db, notifier, to, chore ? aboutChore(message, chore.id) : message);
}

export function choreAssigned(
  db: Db,
  notifier: Notifier,
  actor: Actor,
  before: Chore | null,
  after: Chore,
): Promise<void> {
  if (before && before.effectiveAssigneeId === after.effectiveAssigneeId) return Promise.resolve();
  if (staysQuiet(after)) return Promise.resolve();
  return tell(db, notifier, actor, after.effectiveAssigneeId, after.title, "/chores", after);
}

/**
 * Tell each person about the tasks a new plan gave them, in one push each. A
 * plan can hand someone ten tasks at once.
 */
export async function planAssigned(
  db: Db,
  notifier: Notifier,
  actor: Actor,
  plan: Plan,
  tasks: readonly Chore[],
): Promise<void> {
  for (const to of new Set(tasks.map((t) => t.effectiveAssigneeId))) {
    const theirs = tasks.filter((t) => t.effectiveAssigneeId === to);
    const [first, ...rest] = theirs;
    if (!first) continue;
    if (rest.length === 0) {
      await choreAssigned(db, notifier, actor, null, first);
      continue;
    }
    if (to === null || to === actor.userId || !wantsAssignmentNotices(db, to)) continue;
    const url = `/plans/${plan.id}`;
    await notifyUser(db, notifier, to, {
      title: `${giver(db, actor)} gave you ${theirs.length} tasks`,
      body: `For ${plan.title}: ${first.title} and ${rest.length} more.`,
      url,
      tag: url,
    });
  }
}

export function areaAssigned(
  db: Db,
  notifier: Notifier,
  actor: Actor,
  before: Area,
  after: Area,
): Promise<void> {
  if (before.ownerId === after.ownerId) return Promise.resolve();
  return tell(db, notifier, actor, after.ownerId, `The ${after.name} is yours now.`, "/chores");
}
