// Filters and sorting for the History page, shared by the page and the server.

/** Kinds of thing a change can be about. Each groups one or more history entities. */
export const HISTORY_GROUPS = {
  chores: {
    label: "Chores",
    entities: ["chore", "chore_step", "session", "high_five", "handoff", "tag", "tell", "evening"],
  },
  groceries: { label: "Groceries", entities: ["grocery", "grocery_store"] },
  meals: { label: "Dinners", entities: ["meal", "dinner", "food_rules"] },
  plans: { label: "Plans", entities: ["plan", "plan_template", "event_offer", "reset"] },
  areas: { label: "Areas", entities: ["area"] },
  notes: { label: "Notes", entities: ["note"] },
  briefs: { label: "Briefs", entities: ["brief", "brief_form"] },
  perks: { label: "Perks and points", entities: ["perk", "offer", "purchase", "perk_use"] },
  people: { label: "People and settings", entities: ["user", "setting", "list_view", "pause"] },
  timer: { label: "Tidy timer", entities: ["timer"] },
} as const;

/**
 * What History leaves out for a person who has points and perks off. A perk
 * someone used stays in, because it can ask something of them.
 */
export const POINTS_ENTITIES = ["perk", "offer", "purchase"] as const;

/** A change's line without what it paid, for a person who has points off. */
export function withoutPoints(entry: { entity: string; action: string; summary: string }): string {
  if (entry.entity === "chore") return entry.summary.replace(/" for \d+ points?(?=\.|$)/, '"');
  if (entry.entity === "tag") {
    return entry.summary.replace(
      /^(Undid: )?The (.+) tag (?:no longer adds points|now adds \d+ points?)$/,
      "$1Changed the $2 tag",
    );
  }
  return entry.summary;
}

export type HistoryGroup = keyof typeof HISTORY_GROUPS;

/** The kinds this person can filter by. Perks are only for someone who sees points. */
export function historyGroups(showPoints: boolean): HistoryGroup[] {
  return (Object.keys(HISTORY_GROUPS) as HistoryGroup[]).filter((g) => showPoints || g !== "perks");
}

/** Who made a change happen: a person in the app, Cody working for them, or setup. */
export type HistorySource = "all" | "app" | "cody" | "system";
export type HistoryWhen = "today" | "week" | "month" | "all";
export type HistoryOrder = "newest" | "oldest";

export interface HistoryQuery {
  /** Everyone, or one person by id. */
  who: "everyone" | number;
  source: HistorySource;
  what: "all" | HistoryGroup;
  when: HistoryWhen;
  order: HistoryOrder;
  /** Words to find in the summary. Empty finds everything. */
  search: string;
}

export const DEFAULT_HISTORY_QUERY: HistoryQuery = {
  who: "everyone",
  source: "all",
  what: "all",
  when: "all",
  order: "newest",
  search: "",
};

export const SOURCE_LABEL: Record<HistorySource, string> = {
  all: "Anyone or Cody",
  app: "By hand",
  cody: "By Cody",
  system: "Setup",
};

export const WHEN_LABEL: Record<HistoryWhen, string> = {
  today: "Today",
  week: "Last 7 days",
  month: "Last 30 days",
  all: "All time",
};

export const ORDER_LABEL: Record<HistoryOrder, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
};

/** How many days back each window starts, counting today. Null means no limit. */
export const WHEN_DAYS: Record<HistoryWhen, number | null> = {
  today: 1,
  week: 7,
  month: 30,
  all: null,
};

export const HISTORY_PAGE = 100;
export const HISTORY_MAX = 1000;

/** The query string for `GET /api/history`. Defaults are left out. */
export function historyParams(query: HistoryQuery, limit: number): string {
  const params = new URLSearchParams();
  if (query.who !== "everyone") params.set("who", String(query.who));
  if (query.source !== "all") params.set("source", query.source);
  if (query.what !== "all") params.set("what", query.what);
  if (query.when !== "all") params.set("when", query.when);
  if (query.order !== "newest") params.set("order", query.order);
  const search = query.search.trim();
  if (search) params.set("q", search);
  params.set("limit", String(limit));
  return params.toString();
}
