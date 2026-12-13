// Tells people when someone else gives them a chore or an area (issue 19).

import { kindOf } from "../shared/tasks.ts";
import type { Area, Chore } from "../shared/types.ts";
import type { Db } from "./db.ts";
import { aboutChore, type Notifier, notifyUser, type PushMessage } from "./push.ts";
import { type Actor, getUser, resolveSettings } from "./repo.ts";

function wantsAssignmentNotices(db: Db, userId: number): boolean {
  const setting = resolveSettings(db, userId).find((s) => s.key === "notifyOnAssign");
  return setting?.effective === true;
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
  const by = actor.userId === null ? "Cody" : (getUser(db, actor.userId)?.name ?? "Someone");
  const what = chore ? kindOf(chore) : "chore";
  const message: PushMessage = { title: `${by} gave you a ${what}`, body, url, tag: url };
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
  return tell(db, notifier, actor, after.effectiveAssigneeId, after.title, "/chores", after);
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
