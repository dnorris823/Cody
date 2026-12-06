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

/** One event from a calendar shared with Cody's Google account. */
export interface CalendarEvent {
  /** Calendar ID and event ID, unique across calendars. */
  key: string;
  /** The calendar's name, as Cody's account sees it. */
  calendar: string;
  color: string;
  title: string;
  allDay: boolean;
  /** An instant for timed events. A YYYY-MM-DD date for all-day events. */
  start: string;
  /** Exclusive. For all-day events, the day after the last day. */
  end: string;
  /** "9:00 AM to 10:30 AM" in the family's timezone, or "All day". */
  time: string;
  /** Marked "free" in Google Calendar, so it never counts as an overlap. */
  free: boolean;
  /** Keys of the events this one overlaps. */
  overlapsWith: string[];
}

export interface CalendarDay {
  /** YYYY-MM-DD in the family's timezone. */
  date: string;
  events: CalendarEvent[];
}

export type CalendarResponse =
  | { status: "ok"; days: CalendarDay[] }
  | { status: "not-connected" }
  | { status: "access-lost" }
  | { status: "unavailable" };

/** One message in a person's chat with Cody. */
export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
}

export interface ChatState {
  /** False until an Anthropic API key is set on the server. */
  enabled: boolean;
  /** The current conversation, oldest first. */
  messages: ChatMessage[];
}

/** What `POST /chat` streams, one server-sent event at a time. */
export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "tool"; name: string }
  | { type: "done"; message: ChatMessage }
  | { type: "error"; error: string };

export type BriefKind = "morning" | "weekly";

/** Whether the scheduler wrote a brief, or a person asked for it. */
export type BriefTrigger = "scheduled" | "on-demand";

/** A short written summary Cody prepares for one person. */
export interface Brief {
  id: number;
  userId: number;
  kind: BriefKind;
  /** The family date it was written for, YYYY-MM-DD. */
  forDate: string;
  /** Plain text. */
  body: string;
  trigger: BriefTrigger;
  createdAt: string;
}

/** One kind of brief as the summary page shows it. */
export interface BriefSlot {
  /** The person's setting for this kind of brief. */
  mode: "scheduled" | "on-demand" | "off";
  /** When a scheduled brief arrives, as HH:MM. */
  time: string;
  /** The latest brief that is still current: today's, or this week's. */
  latest: Brief | null;
  /** Whether the person can ask for one now. */
  canAsk: boolean;
}

export interface BriefsResponse {
  /** False until an Anthropic API key is set on the server. */
  enabled: boolean;
  morning: BriefSlot;
  weekly: BriefSlot;
}
