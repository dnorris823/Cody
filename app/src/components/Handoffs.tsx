// Handoffs (issue 177): asking someone to take one chore for one round. The chore's card
// and its page ask, and Today shows the asks waiting on you.

import type { Chore, User } from "../../shared/types.ts";

/** A chore row's tag for its open handoff, from the viewer's side. Null when it has none. */
export function handoffTag(
  chore: Pick<Chore, "handoff">,
  meId: number,
  userById: (id: number | null) => User | undefined,
): string | null {
  const h = chore.handoff;
  if (!h) return null;
  const to = userById(h.toId)?.name ?? "Someone";
  const from = userById(h.fromId)?.name ?? "someone";
  if (h.state === "asked") return h.toId === meId ? `${from} asks for a hand` : `Asked ${to}`;
  return h.toId === meId ? `Covering for ${from}` : `${to} has it this time`;
}
