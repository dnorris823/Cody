// Shapes the server returns and the frontend reads.

import type { BriefBlock } from "./briefBlocks.ts";
import type { ChoreDates, Closed } from "./choreDates.ts";
import type { FeedbackDraft } from "./feedback.ts";
import type { Made } from "./made.ts";
import type { NoteFind, NoteLabel } from "./notes.ts";
import type { TonightWhy } from "./tonight.ts";

/** How often a chore repeats. `every` repeats every `everyDays` days. */
export type Cadence = "daily" | "weekly" | "every" | "once";

/**
 * The days a weekly chore can fall on, as JavaScript numbers them: 0 is
 * Sunday. Listed Monday first, the way the pickers show them.
 */
export const WEEKDAYS = [
  { value: 1, name: "Monday" },
  { value: 2, name: "Tuesday" },
  { value: 3, name: "Wednesday" },
  { value: 4, name: "Thursday" },
  { value: 5, name: "Friday" },
  { value: 6, name: "Saturday" },
  { value: 0, name: "Sunday" },
] as const;

/** A weekday's name, such as "Tuesday", from its number. */
export function weekdayName(weekday: number): string {
  return WEEKDAYS.find((d) => d.value === weekday)?.name ?? "";
}

/** The fewest and most days an `every` chore can wait between turns. */
export const EVERY_DAYS_MIN = 2;
export const EVERY_DAYS_MAX = 30;

/**
 * Where a repeating chore is in its interval. Soon starts at 75% of it, and
 * due at 100%. A flexible chore shows this instead of ever being overdue.
 */
export type Freshness = "fresh" | "soon" | "due";

/** How much a chore takes out of you. Low-energy chores still happen on a flat evening. */
export const ENERGIES = ["low", "medium", "high"] as const;
export type Energy = (typeof ENERGIES)[number];

export interface User {
  id: number;
  name: string;
  tailscaleLogin: string | null;
  color: string;
}

/** The signed-in person, from `GET /me`. */
export interface Me extends User {
  /** Whether they want to see points and perks. */
  showsPoints: boolean;
}

export interface Area {
  id: number;
  name: string;
  ownerId: number | null;
  /** What the area covers, in a few words. Empty when nobody wrote one. */
  description: string;
  /** Set when Cody made it. Null for a person's own. */
  made: Made | null;
}

/**
 * A label on chores (issue 199). Its rules are optional: `points` adds to what
 * its chores pay, and `goesFirst` puts them ahead of the others.
 */
export interface Tag {
  id: number;
  name: string;
  /** Data, like a person's colour. One of TAG_COLORS. */
  color: string;
  /** Extra points for each of its chores, from 0 to 3. */
  points: number;
  /** Its chores lead the nudge and the lists, and count double in the dice. */
  goesFirst: boolean;
  /** The Minimum tag. Nobody can rename or delete it. */
  builtin: boolean;
}

/** An area as `GET /areas` returns it. */
export interface AreaWithHealth extends Area {
  /**
   * The average freshness of its repeating chores, from 0 to 1. Each is 1 on
   * the day it is done and 0 when it is one full interval overdue. A chore
   * outside its dates or season is left out. Null with no chores to count.
   */
  health: number | null;
}

/**
 * A repeating chore, or a task, which is done once. `isTask` in tasks.ts tells
 * them apart by the cadence. Its dates come from `ChoreDates`. They are all null
 * for a chore that always runs, and for a task with no dates.
 */
/**
 * Who a chore's rounds belong to: its owner every time, everyone in turn, or whoever gets
 * to it first. A task is always its owner's.
 */
export const WHO_DOES = ["owner", "turns", "either"] as const;
export type WhoDoes = (typeof WHO_DOES)[number];

/** The longest description the server takes. */
export const CHORE_DESCRIPTION_MAX = 4000;

export interface Chore extends ChoreDates {
  id: number;
  title: string;
  areaId: number | null;
  /** Set only when the chore is pinned to someone other than its area's owner. */
  assigneeId: number | null;
  /**
   * Who does this round. Whoever took it over, else the person whose turn it is, else the
   * pinned assignee or the area's owner. Null when nobody has it, or whoever gets to it does.
   */
  effectiveAssigneeId: number | null;
  whoDoes: WhoDoes;
  /** With `turns`, everyone in order, and whose turn it is comes first. Empty otherwise. */
  turnOrder: number[];
  cadence: Cadence;
  /** Days between turns, from 2 to 30, for an `every` chore. Null for the others. */
  everyDays: number | null;
  /**
   * The day of the week a weekly chore falls on, 0 for Sunday. Null for a
   * weekly chore that comes 7 days after it was last done, and for the others.
   */
  weekday: number | null;
  /**
   * A repeating chore that is fine a little late, such as "every 3 days or
   * so". It shows fresh, soon or due, and never shows as overdue.
   */
  flexible: boolean;
  /** Its tags, the built-in one first, then by name. Often none. */
  tags: Tag[];
  /** Medium unless someone tagged it. The low-battery filter shows only low ones. */
  energy: Energy;
  /** The first physical move, such as "Open the dishwasher". Null when unset. */
  firstStep: string | null;
  /** Anything more there is to say about it, in lines. Null when nobody wrote one. */
  description: string | null;
  /**
   * Set when several people do it, each for themselves. This is one person's copy, `people` is
   * everybody who has one, and `id` is the same for all of them.
   */
  together: { id: number; people: number[] } | null;
  /** A checklist for a big chore, in order (issue 90). Empty for most chores. */
  steps: ChoreStep[];
  lastDoneAt: string | null;
  lastDoneBy: number | null;
  /**
   * Whether it is ready to do now. A repeating chore is ready from the day it
   * falls due. A task is ready from its "Show from" day until someone does it,
   * which can be weeks before `dueOn`. Never true while `waiting` is, or for a task
   * left over from a plan that is over (`isLeftover` in plans.ts).
   */
  due: boolean;
  /**
   * Whether something else has to finish first (issue 200). A repeating chore
   * only waits once its own dates say it is time, so one that is done for now
   * isn't waiting.
   */
  waiting: boolean;
  /**
   * The spells this waited for something, as a first day and the day it was free
   * again. Those days never count as late. Left out when there are none.
   */
  waited?: DaySpan[];
  /** The spells it stands still because the house is paused, like `waited`. */
  paused?: DaySpan[];
  /**
   * The day someone moved this round to, as YYYY-MM-DD, and the day it had before. "Not
   * tonight" moves it too. Both null once the round is done. `points.dueOn` is the day
   * that counts.
   */
  movedTo: string | null;
  movedFrom: string | null;
  /** What has to finish before this can start. What is left comes first. */
  waitsFor: WaitsFor[];
  /** What can't start until this is done. */
  holdsUp: WaitEnd[];
  /**
   * Set while today is outside its dates or season (issue 196), and on a task
   * before its "Show from" day. It is then never due and never late. Null while
   * it runs, and on a finished task.
   */
  closed: Closed | null;
  /** Fresh, soon or due. Null for a task, and while it is `closed` or `waiting`. */
  freshness: Freshness | null;
  /** When it was added. A chore never done has been due since then. */
  createdAt: string;
  /**
   * What doing it is worth to the person asking, as receipt lines (issue
   * 135). `server/bounty.ts` builds it, so the client never repeats the rules.
   */
  points: PointsInfo;
  /**
   * How long it usually takes, in whole minutes. 0 means under a minute. Null
   * when nobody typed a guess and it has fewer than 3 finished sessions.
   * Compare it directly, such as `estimateMinutes <= 2` for a two-minute list.
   */
  estimateMinutes: number | null;
  /** Where `estimateMinutes` came from. Learned replaces typed after 3 sessions. */
  estimateSource: EstimateSource | null;
  /** The guess a person typed, kept even once a learned estimate replaces it. */
  typedEstimateMinutes: number | null;
  /** The plan it belongs to (issue 201). Null outside a plan, and for a repeating chore. */
  plan: ChorePlan | null;
  /**
   * The chore's open handoff, asked or accepted (issue 177). While one is
   * accepted, `effectiveAssigneeId` is the person who took it.
   */
  handoff: ChoreHandoff | null;
  /** Set when Cody made it. Null for a person's own. */
  made: Made | null;
}

/** From one YYYY-MM-DD day up to another, which isn't part of it. */
export type DaySpan = readonly [from: string, until: string];

/** The chore at the other end of a wait, with what a line about it shows. */
export interface WaitEnd
  extends Pick<Chore, "id" | "title" | "effectiveAssigneeId" | "cadence" | "startsOn" | "closed"> {
  /**
   * Whether it is done. In `waitsFor`, a task needs doing once. A repeating chore
   * needs doing since the waiting one was last done, or since the link was made.
   */
  done: boolean;
  /** Whether the link holds anything up now. Never through a chore that has ended. */
  holding: boolean;
  /** The day it falls due next, or fell due, as YYYY-MM-DD. Null for a finished task. */
  dueOn: string | null;
}

export interface WaitsFor extends WaitEnd {
  /**
   * How many days late this has run since the link was made. Its lateness has
   * already moved the waiting task, so only a larger number moves it again.
   */
  lateDays: number;
}

/** What an event is. It names the plan's kind, and templates go by it later. */
export const PLAN_KINDS = ["trip", "birthday", "holiday", "visitors", "school", "other"] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];

/** An event with a date, and the tasks to do for it (issue 201). */
export interface Plan {
  id: number;
  title: string;
  kind: PlanKind;
  /** The event's first day, as YYYY-MM-DD. Its tasks count from this day. */
  eventOn: string;
  /** The last day. The same as `eventOn` for a one-day event. */
  endsOn: string;
  /** Set once the plan is over and settled. Null while it is open. */
  closedAt: string | null;
  createdAt: string;
  /** How many tasks it has, and how many of them are done. */
  tasks: number;
  done: number;
  /**
   * The template it came from, or was saved as (issue 203). Null for neither, and
   * while that template is removed.
   */
  template: Pick<PlanTemplate, "id" | "title"> | null;
  /** Set when Cody drafted it. Null for a person's own. */
  made: Made | null;
}

/** A list of tasks to start a plan from (issue 203). It has no dates and no people. */
export interface PlanTemplate {
  id: number;
  title: string;
  kind: PlanKind;
  /** The soonest due first. */
  tasks: PlanTemplateTask[];
}

export interface PlanTemplateTask {
  title: string;
  /** Days from the event's first day, negative for before. */
  dueOffset: number;
  /**
   * `dueOffset` counts from the event's last day instead. Every task due after the
   * event is kept this way, so "1 day after" fits an event of any length.
   */
  fromEnd: boolean;
  showDays: number;
  estimateMinutes: number | null;
  steps: string[];
  tagIds: number[];
  /** Where in `tasks` the ones it waits for are. */
  waitsFor: number[];
}

/** One thing that updating a template from a plan would do. */
export interface TemplateChange {
  /** Names the change, so a person can leave it out. */
  key: string;
  action: "add" | "change" | "remove";
  /** The task, as the plan calls it, or the template for one that goes. */
  title: string;
  /** What is different, such as "3 weeks before, not 5 weeks before". */
  details: string[];
}

/** A task's place in its plan, as the task carries it. */
export interface ChorePlan {
  id: number;
  title: string;
  eventOn: string;
  /** The event's last day. */
  endsOn: string;
  /**
   * Days from the event to the task's due day, such as -21 for 3 weeks before.
   * `dueOn` then follows the event. Null for a task with an exact date.
   */
  dueOffset: number | null;
  /** How many days before `dueOn` it first shows. `startsOn` follows from it. */
  showDays: number;
}

/** A plan's card, for the person who sees it. */
export interface PlanCard {
  plan: Plan;
  /** The event's last day has passed, so the card asks what to do with the tasks left. */
  over: boolean;
  /** The soonest few tasks that are ready, and theirs or nobody's. */
  ready: Chore[];
  /** How many more are ready. */
  more: number;
}

/**
 * A plan's tasks for someone to look over, change and save (issue 202). Nothing
 * is saved yet. It can come from Cody or from anywhere else, and every draft
 * opens in the same sheet.
 */
export interface PlanDraft {
  title: string;
  kind: PlanKind;
  /** The event's first day, as YYYY-MM-DD. Null when nobody said, and the sheet then asks. */
  eventOn: string | null;
  /** The last day. Null when `eventOn` is. */
  endsOn: string | null;
  /** One or two sentences to show above the tasks. Never saved. */
  note: string | null;
  /** The template it started from. The saved plan then keeps it. Null for none. */
  templateId: number | null;
  /** The soonest due first. */
  tasks: PlanDraftTask[];
}

export interface PlanDraftTask {
  title: string;
  /** Days from the event's first day, negative for before. */
  dueOffset: number;
  /** Set on a template's task. When true, `dueOffset` counts from the last day. */
  fromEnd?: boolean;
  showDays: number;
  estimateMinutes: number | null;
  steps: string[];
  /** Only tags that exist. */
  tagIds: number[];
  /** Where in `tasks` the ones it waits for are. They never make a circle. */
  waitsFor: number[];
  /**
   * Who Cody would give it to. Every task starts with nobody, so this does
   * nothing until the person turns on "Suggest who does each".
   */
  suggestedId: number | null;
}

/** The kinds of event Cody offers to make a plan for (issue 206). */
export const OFFER_KINDS = ["trip", "birthday", "holiday", "visitors", "school"] as const;
export type OfferKind = (typeof OFFER_KINDS)[number];

/** An event on the calendar that Cody offers to make a plan for. */
export interface PlanOffer {
  id: number;
  /** Read from the calendar each time. Cody doesn't store it. */
  title: string;
  kind: OfferKind;
  /** The event's first and last day on the calendar, as YYYY-MM-DD. */
  eventOn: string;
  endsOn: string;
  /** A list Cody wrote ahead of time. Null until someone asks for one. */
  draft: PlanDraft | null;
}

/** Where a handoff is. Asked and accepted are open. The rest are closed. */
export type HandoffState = "asked" | "accepted" | "declined" | "cancelled" | "returned" | "done";

/** A chore's open handoff, as the chore carries it. */
export interface ChoreHandoff {
  id: number;
  fromId: number | null;
  toId: number | null;
  state: "asked" | "accepted";
}

/** One person asking another to take one chore for one round (issue 177). */
export interface Handoff {
  id: number;
  choreId: number;
  choreTitle: string;
  fromId: number | null;
  toId: number | null;
  state: HandoffState;
  askedAt: string;
}

/** One item on a chore's checklist. */
export interface ChoreStep {
  id: number;
  text: string;
  /**
   * Ticked in this round of the chore. A tick from before the last time the
   * chore was done stops counting once the chore comes due again.
   */
  done: boolean;
}

/** Steps Cody proposed for a chore. Nothing is saved until the person accepts. */
export interface StepProposal {
  choreId: number;
  choreTitle: string;
  steps: string[];
}
/**
 * `typed`: a person's guess. `learned`: the median of the last 5 sessions that
 * ended with done.
 */
export type EstimateSource = "typed" | "learned";

/** What kind of points line it is. A client renders any kind by its label. */
export type PointsKind =
  | "effort"
  | "size"
  | "on_time"
  | "rescue"
  | "together"
  | "tag"
  | "list_view"
  | "welcome_back";

/** One line of a chore's points receipt, such as "High effort 3". */
export interface PointsLine {
  kind: PointsKind;
  /** "High effort", "Waited 3 days". */
  label: string;
  amount: number;
}

/** Who a chore last paid, in the window that holds now. */
export interface PointsPaid {
  /** Null only for rows from before people had ids, which never happens today. */
  userId: number | null;
  amount: number;
  /** When it paid, as an ISO instant. */
  at: string;
}

/**
 * What a chore is worth to one person, as a receipt. Together and welcome
 * back depend on the completion itself, so they appear only in what the done
 * endpoint returns, never on a listed chore.
 */
export interface PointsInfo {
  /**
   * What doing it now would pay this person, line by line, before the
   * once-per-window check. Their sum can pass `cap`.
   */
  lines: PointsLine[];
  /** The total for the person asking, at most `cap`. 0 once it paid in this window. */
  now: number;
  /** The same one day later, if still not done. */
  tomorrow: number;
  /** The most one completion can pay. */
  cap: number;
  /** The payment in the window that holds now. Null if it has not paid in this window. */
  paid: PointsPaid | null;
  /** The day it pays again, YYYY-MM-DD in the family's timezone. Null unless paid, and for a task. */
  paysAgainOn: string | null;
  /**
   * The day it fell due or falls due next, YYYY-MM-DD. For a task this is its
   * "Due by" day, else the day it first showed. Null for a task that is done, or
   * a chore that has ended.
   */
  dueOn: string | null;
}

/** What `completeChore` returns: the chore, and what the completion paid. */
export interface CompletedChore extends Chore {
  /** The person's first chore after 3 or more days with none. */
  welcomeBack: boolean;
  /**
   * Points this completion paid, for the message that follows. 0 when the chore
   * already paid in this window, or when the person has points off.
   */
  pointsEarned: number;
  /** The lines it paid. Empty when it paid nothing. */
  pointsLines: PointsLine[];
}

/** What the done endpoint returns: the completion, and any new best time. */
export interface ChoreDone extends CompletedChore {
  /** The time that beat the person's best on this chore. Null when it didn't, or wasn't timed. */
  newBestMs: number | null;
}

/** Chores one person has done. Never a streak, never a missed count. */
export interface DoneTotals {
  thisMonth: number;
  allTime: number;
}

/** What Cody's agent runs of one kind cost. Kinds include chat, tell, plan and breakdown. */
export interface SpendByKind {
  kind: string;
  costUsd: number;
  runs: number;
}

/** What Cody has cost this calendar month, in the family's timezone. Every run counts, failed ones too. */
export interface AgentSpend {
  /** YYYY-MM in the family's timezone. */
  month: string;
  costUsd: number;
  runs: number;
  /** Highest cost first. */
  byKind: SpendByKind[];
  /** The family's monthly limit in dollars. The server's own sums leave it out. */
  limitUsd?: number;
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
  /**
   * How many tasks go if undoing this removes a plan, so the page can ask
   * first. Null when it doesn't.
   */
  removesPlan: { tasks: number; done: number } | null;
  /**
   * Set on a long talk someone saved, while undo would take some of it back.
   * `going` counts what nobody has touched, and `staying` what somebody has.
   */
  removesTell: { going: number; staying: number } | null;
  /** The tasks that went when this closed a plan, by name. Empty for anything else. */
  dropped: string[];
  /**
   * On a chore completion that still stands and that a person did: its high
   * fives. Null on every other entry.
   */
  highFives: HighFives | null;
}

/** The high fives on one completion, as the person reading the history sees them. */
export interface HighFives {
  completionId: number;
  /** Who did the chore. They get the high fives. */
  doerId: number;
  count: number;
  /** Whether the person reading already gave one. */
  fromMe: boolean;
}

/** One high five, from one person, on one completion. */
export interface HighFive {
  id: number;
  completionId: number;
  fromUserId: number;
  createdAt: string;
}

export interface Timer {
  id: number;
  startedBy: number | null;
  minutes: number;
  startedAt: string;
  endsAt: string;
  stoppedAt: string | null;
}

export type SessionOutcome = "done" | "stopped" | "expired";

/** One person working on one chore, from Start until done, stop or expiry. */
export interface ChoreSession {
  id: number;
  choreId: number;
  choreTitle: string;
  /** The chore's area, so a "who's tidying now" view can offer a chore nearby. */
  areaId: number | null;
  userId: number;
  /** The first session of the group this one joined. Null for a session started alone. */
  joinedSessionId: number | null;
  startedAt: string;
  /** Null while the session is open. */
  endedAt: string | null;
  /** Null while the session is open. Only `done` counts for timing. */
  outcome: SessionOutcome | null;
  /** How long it took. Null while open. */
  durationMs: number | null;
}

/** A person's fastest done session on one chore. */
export interface BestTime {
  choreId: number;
  durationMs: number;
}

/** A photo in somebody's own note. The picture has an address of its own. */
export interface NotePhoto {
  id: number;
  /** What Cody read in it. Null until somebody asks. */
  words: string | null;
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
  /** Whose own note it is. Null for what Cody knows, which everybody sees. */
  ownerId: number | null;
  /** Whether its owner lets everybody see it and change it. Only for a note with an owner. */
  shared: boolean;
  label: NoteLabel | null;
  /** Stays at the top. */
  pinned: boolean;
  /** The day its owner wants to see it again, as YYYY-MM-DD. Null for no day. */
  backOn: string | null;
  /** What they were in the middle of. It waits on Today and not in the list. */
  leftOff: boolean;
  /** When its owner last said to keep it. */
  keptAt: string | null;
  /** Comes up in the next Sunday reset, where everybody sees its name. */
  forReset: boolean;
  photos: NotePhoto[];
  /** The chore it is for. */
  chore: { id: number; title: string } | null;
  /** What Cody found in it, until the person takes it or leaves it. Only its owner gets these. */
  finds: NoteFind[];
  /** When its words last changed. */
  updatedAt: string;
  updatedBy: number | null;
  /** Set when Cody wrote it. Null for a person's own. */
  made: Made | null;
}

export interface Summary {
  /** Tasks nobody owns that are ready to do. Everyone sees the same ones. */
  upForGrabs: Chore[];
  /** A card for each open plan with something to say, soonest first. */
  plans: PlanCard[];
}

export interface PointBalance {
  userId: number;
  points: number;
}

/** One row of a person's points: earned for a chore, or spent. */
export interface PointEntry {
  id: number;
  amount: number;
  /** What kind of row it is, such as "bounty". */
  reason: string;
  /** The chore that earned it. Null for rows that are not a completion. */
  choreTitle: string | null;
  /** The perk it bought. Null for rows that are not a purchase. */
  perkTitle: string | null;
  createdAt: string;
}

/** Something the family agreed points can buy (issue 102). */
export interface Perk {
  id: number;
  title: string;
  price: number;
  /** On sale until someone retires it. False for an offer, which is on sale only in its window. */
  standing: boolean;
  /** The last day of the offer now on sale, YYYY-MM-DD in the family's timezone. Null for a standing perk. */
  endsOn: string | null;
  /** "Today only", "Until Sunday" or "Until Dec 31". Null for a standing perk. */
  ends: string | null;
}

/** How long an offer is on sale: today, this Monday-to-Sunday week, or this calendar month. */
export const PERK_SPANS = ["day", "week", "month"] as const;
export type PerkSpan = (typeof PERK_SPANS)[number];

/** A perk in the library: every perk not retired, on sale now or not. */
export interface LibraryPerk {
  id: number;
  title: string;
  price: number;
  standing: boolean;
  timesBought: number;
  /** The last day it was on offer, YYYY-MM-DD. Null if it never was. */
  lastOfferedOn: string | null;
  onSale: boolean;
}

/** One perk Cody proposes for the store. Nothing is saved until the person confirms. */
export interface PerkProposal {
  title: string;
  price: number;
  /** The library perk this reuses, or null for a new one. */
  reuseOf: { id: number; title: string } | null;
}

/** What `POST /perks/suggest` returns. */
export interface PerkProposals {
  span: PerkSpan;
  /** The last day the offers would be on sale. */
  endsOn: string;
  ends: string;
  perks: PerkProposal[];
}

/** One person buying one perk. `id` is the negative points row. */
export interface Purchase {
  id: number;
  userId: number;
  perkId: number;
  perkTitle: string;
  price: number;
  /** The buyer's balance after paying. */
  balance: number;
  createdAt: string;
}

/**
 * A perk a person bought and hasn't used yet (issue 174). `id` is the
 * purchase. `price` is what they paid, even if the perk costs more now.
 */
export interface OwnedPerk {
  id: number;
  perkId: number;
  title: string;
  price: number;
  boughtAt: string;
}

/** A person using a perk they own. */
export interface PerkUse {
  purchaseId: number;
  userId: number;
  title: string;
  usedAt: string;
}

export interface Points {
  balances: PointBalance[];
  /** The asking person's newest rows, newest first. */
  recent: PointEntry[];
}

/** A calendar shared with Cody's Google account. */
export interface CalendarInfo {
  /** Google's calendar ID. Often an email address, so keep it out of the database. */
  id: string;
  /** The calendar's name, as Cody's account sees it. */
  name: string;
  color: string;
}

/** One event from a calendar shared with Cody's Google account. */
export interface CalendarEvent {
  /** Calendar ID and event ID, unique across calendars. */
  key: string;
  /**
   * The IDs of every shared calendar that holds this event. The first is the
   * calendar it shows under. An event two people are invited to sits on both
   * of their calendars and shows once.
   */
  calendarIds: string[];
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
  /**
   * From a public holiday calendar or the school's "No school" calendar. The
   * page shows it as a label on the day, not as an event.
   */
  holiday: boolean;
  /** The owner hid this event's details. */
  private: boolean;
  /** The calendar shares only free and busy times with Cody. */
  busyOnly: boolean;
  /** Keys of the events this one overlaps. */
  overlapsWith: string[];
}

/** A person on an event, by name. The email shows only when Google has no name. */
export interface EventPerson {
  name: string;
  /** Null for the organizer when Google sends no reply state. */
  response: "accepted" | "declined" | "tentative" | "needsAction" | null;
}

/**
 * One event, in full. Fetched from Google when someone opens it, held in
 * memory only, and never written to the database.
 */
export interface CalendarEventDetails {
  key: string;
  calendar: string;
  color: string;
  title: string;
  allDay: boolean;
  /** "Monday, Dec 7, 6:00 PM to 8:00 PM" in the family's timezone. */
  when: string;
  free: boolean;
  private: boolean;
  busyOnly: boolean;
  location: string | null;
  /** A maps search for the location. */
  mapsUrl: string | null;
  /** Plain text. Google sends HTML, and the server strips it. */
  description: string | null;
  organizer: EventPerson | null;
  attendees: EventPerson[];
  /** The link to join a video call. */
  videoUrl: string | null;
  /** "Every Tuesday". Null for a one-off event. */
  recurrence: string | null;
  /** Null for busy-only calendars, where the link opens nothing useful. */
  googleUrl: string | null;
}

export type CalendarEventResponse =
  | { status: "ok"; event: CalendarEventDetails }
  | { status: "not-found" }
  | { status: "not-connected" }
  | { status: "access-lost" }
  | { status: "unavailable" };

export interface CalendarDay {
  /** YYYY-MM-DD in the family's timezone. */
  date: string;
  events: CalendarEvent[];
}

export type CalendarResponse =
  | { status: "ok"; calendars: CalendarInfo[]; days: CalendarDay[] }
  | { status: "not-connected" }
  | { status: "access-lost" }
  | { status: "unavailable" };

/** One message in a person's chat with Cody. */
export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
  /** On an answer, the model and thinking level that wrote it. Null otherwise. */
  model: string | null;
  effort: string | null;
  /** Files sent with the message, oldest first. */
  attachments: ChatAttachment[];
}

/** A file sent with a chat message. Its contents are deleted after 30 days. */
export interface ChatAttachment {
  id: number;
  name: string;
  /** The type found from the file's bytes, such as image/png. */
  type: string;
  size: number;
  createdAt: string;
  /** True once the contents are gone. The name stays. */
  expired: boolean;
}

/** A model a chat can use, with the most one answer on it may cost. */
export interface ChatModelOption {
  value: string;
  label: string;
  help: string;
  capUsd: number;
}

/** A model and thinking level together. */
export interface ChatChoice {
  model: string;
  effort: string;
}

/** One of a person's chats with Cody. Each person sees only their own. */
export interface ChatConversation {
  id: number;
  /** Cody's short title, or the person's. Null until one exists: show the date. */
  title: string | null;
  pinned: boolean;
  createdAt: string;
  /** When the last message was sent. */
  updatedAt: string;
  /** What the chat last ran on. Null until its first message since issue 170. */
  model: string | null;
  effort: string | null;
}

export interface ChatState {
  /** False until an Anthropic API key is set on the server. */
  enabled: boolean;
  /** The open chat. Null for a new chat with no messages yet. */
  conversation: ChatConversation | null;
  /** The open chat's messages, oldest first. */
  messages: ChatMessage[];
  /** The models on offer and what each answer may cost. */
  models: ChatModelOption[];
  /** The person's default for a new chat, from Settings. */
  defaults: ChatChoice;
}

/** What `POST /chat` streams, one server-sent event at a time. */
export type ChatEvent =
  /** The chat the message went into. Sent first, and again when Cody names it. */
  | { type: "conversation"; conversation: ChatConversation }
  | { type: "text"; text: string }
  | { type: "tool"; name: string }
  /** Cody proposed steps for a chore. The chat shows them for the person to save. */
  | { type: "steps"; proposal: StepProposal }
  /** Cody drafted a plan. The chat offers it for the person to look over and save. */
  | { type: "plan"; draft: PlanDraft }
  /** Cody wrote feedback about the app. The person checks it and sends it. */
  | { type: "feedback"; draft: FeedbackDraft; pictures: ChatAttachment[] }
  /** Cody changed something. `undoId` is the history line that takes it back. */
  | { type: "did"; undoId: number | null; says: string }
  /** A change that waits for a yes, by its id for `POST /chat/changes`. */
  | { type: "ask"; id: string; says: string }
  | { type: "done"; message: ChatMessage }
  | { type: "error"; error: string };

/** A task, or a weekly or every-N-days chore, on the day it falls due. */
export interface CalendarChore {
  chore: Chore;
  /**
   * It fell due before today and still isn't done. Only ever on today. Never
   * true for a flexible chore.
   */
  overdue: boolean;
}

export interface ChoreDay {
  /** YYYY-MM-DD in the family's timezone. */
  date: string;
  chores: CalendarChore[];
}

export interface CalendarChores {
  /** YYYY-MM-DD in the family's timezone. */
  today: string;
  days: ChoreDay[];
  /** Daily chores still to do today. The calendar shows them as one line, not per day. */
  dailyDue: number;
}

/** One time a chore falls due in the next seven days. */
export interface WeekRound {
  /** One of the week's `chores`. */
  choreId: number;
  /** Who does this round. Null when nobody has it. */
  whoId: number | null;
  /** It fell due before today and still isn't done. Only ever on today, and never flexible. */
  overdue: boolean;
}

export interface WeekDay {
  /** YYYY-MM-DD in the family's timezone. */
  date: string;
  rounds: WeekRound[];
  /**
   * The asking person's own minutes, daily chores among them. Nobody else's are sent:
   * Cody never compares two people's loads.
   */
  minutes: number;
}

/** The next seven days, today first (GET /week). Events come from GET /calendar. */
export interface Week {
  /** YYYY-MM-DD in the family's timezone. */
  today: string;
  /** Every chore and task named on a day, once each. */
  chores: Chore[];
  days: WeekDay[];
}

export interface TonightChore {
  /** One of the evening's `chores`. */
  choreId: number;
  why: TonightWhy;
  /** Who did it today, and when. Null while it is still to do. */
  done: { byId: number | null; at: string } | null;
}

/** One person's evening (GET /tonight). */
export interface Tonight {
  /** YYYY-MM-DD in the family's timezone. */
  date: string;
  /** Your time for tonight. Only you get yours. */
  minutes: number;
  /** Your usual time on each evening, Sunday first. */
  usual: number[];
  /** What Cody picked, what you added, and what you did today. It keeps its order. */
  list: TonightChore[];
  /** Yours and due by tonight, and not on the list: "The rest can wait". */
  rest: TonightChore[];
  /**
   * Due by tonight and nobody's: a chore for whoever gets to it, or one nobody owns. It
   * leaves once somebody puts it on their list.
   */
  anyone: TonightChore[];
  /** Yours that Cody asks about on Sunday. The ones that slipped are on no list. */
  asking: SlipAsk[];
  /** What is on everyone else's list. Never their time, or how long theirs have waited. */
  others: Array<{ userId: number; list: Array<{ choreId: number; done: boolean }> }>;
  /** Every chore and task named above, once each. */
  chores: Chore[];
}

/** A reply's header with the history line that undoes what the request changed. */
export const UNDO_HEADER = "x-cody-undo";

/** What "Not tonight" did (POST /tonight/chores/:id/later). */
export interface PutOff {
  /** The day it comes back, as YYYY-MM-DD. */
  backOn: string | null;
  evening: Tonight;
}

/** A chore or task Cody asks its owner about on Sunday, because it keeps waiting. */
export interface SlipAsk {
  choreId: number;
  /** Who answers. Null for one that is nobody's, which anyone can answer. */
  whoId: number | null;
  /**
   * It was on three lists in a row and nobody did it, or it has been due for two weeks and
   * was never on one.
   */
  why: "slipped" | "never";
  /** The day it fell due, as YYYY-MM-DD. */
  since: string;
}

/**
 * What happens to a chore that keeps waiting. `keep` puts it back on the evenings, `less`
 * makes a chore come round half as often, `date` gives a task a day it is due by, `ask`
 * asks someone else to do it this time, and `drop` removes it.
 */
export const SLIP_ANSWERS = ["keep", "less", "date", "ask", "drop"] as const;
export type SlipAnswer = (typeof SLIP_ANSWERS)[number];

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
  /** Plain text, with what the cards say in it. */
  body: string;
  /** The brief as it was made, with its cards. Null for a plain one, and one from before them. */
  blocks: BriefBlock[] | null;
  /** The pages behind the topics in it, from the search and never from the model's words. */
  sources: BriefSource[];
  trigger: BriefTrigger;
  createdAt: string;
}

/** A web page a brief's topics came from. */
export interface BriefSource {
  title: string;
  url: string;
}

/** One kind of brief as the chat shows it. */
export interface BriefSlot {
  /** The person's setting for this kind of brief. */
  mode: "scheduled" | "on-demand" | "off";
  /** When the next scheduled brief arrives, as HH:MM. */
  time: string;
  /** The weekday it arrives, or null for a morning brief that comes every day at one time. */
  weekday: number | null;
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
