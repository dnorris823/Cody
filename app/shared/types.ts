// Shapes the server returns and the frontend reads.

export type Cadence = "daily" | "weekly" | "once";

export interface User {
  id: number;
  name: string;
  tailscaleLogin: string | null;
  color: string;
}

export interface Area {
  id: number;
  name: string;
  ownerId: number | null;
}

export interface Chore {
  id: number;
  title: string;
  areaId: number | null;
  /** Set only when the chore is pinned to someone other than its area's owner. */
  assigneeId: number | null;
  /** Who does it: the pinned assignee, else the area's owner. */
  effectiveAssigneeId: number | null;
  cadence: Cadence;
  /** Part of the minimum evening: what counts as done on a hard day. */
  minimum: boolean;
  lastDoneAt: string | null;
  lastDoneBy: number | null;
  due: boolean;
}

export type Via = "app" | "cody" | "system";

export interface HistoryEntry {
  id: number;
  at: string;
  actorId: number | null;
  via: Via;
  entity: string;
  entityId: number | null;
  action: string;
  summary: string;
  /** Whether the history page offers an undo for this entry. */
  undoable: boolean;
  /** Set once someone undid this change. */
  undone: boolean;
}

export interface Timer {
  id: number;
  startedBy: number | null;
  minutes: number;
  startedAt: string;
  endsAt: string;
  stoppedAt: string | null;
}

export interface Note {
  id: number;
  title: string;
  /** Markdown. */
  body: string;
  /** The person the note is about. Null means the whole household. */
  aboutUserId: number | null;
  /**
   * Health, money or a child's details. Cody leaves sensitive notes out of
   * what it sends to Claude unless someone asks about them directly.
   */
  sensitive: boolean;
  updatedAt: string;
  updatedBy: number | null;
}

export interface Summary {
  me: User;
  /** Due chores for me, minimum ones first. */
  dueForMe: Chore[];
  /** My minimum-evening chores, and how many are done for now. */
  minimum: { total: number; done: number };
  doneThisWeek: Array<{ userId: number; count: number }>;
  recent: HistoryEntry[];
}
