import { EVERYTHING, type ListFilters, type ListView } from "../../shared/listView.ts";
import type { PlanCard } from "../../shared/types.ts";

/** One tab over the list. */
export interface Tab {
  id: string;
  name: string;
  filters: ListFilters;
  /** Set for a view somebody saved, which can be changed and removed. */
  own?: ListView;
}

const tab = (id: string, name: string, filters: Partial<ListFilters> = {}): Tab => ({
  id,
  name,
  filters: { ...EVERYTHING, ...filters },
});

/** The views everyone has, then the plans, then the ones people saved. */
export function tabsFor({
  others,
  plans,
  saved,
  asking,
  unchecked,
}: {
  /** Everyone but the person who looks. */
  others: ReadonlyArray<{ id: number; name: string }>;
  plans: ReadonlyArray<Pick<PlanCard["plan"], "id" | "title">>;
  saved: readonly ListView[];
  /** Whether Cody has something to ask on Sunday. */
  asking: boolean;
  /** Whether Cody made something that nobody has looked over. */
  unchecked: boolean;
}): Tab[] {
  return [
    tab("all", "Everything"),
    // With one person in the house, everything is theirs or nobody's.
    ...(others.length > 0 ? [tab("mine", "Mine", { who: "mine" })] : []),
    ...others.map((u) => tab(`u${u.id}`, u.name, { who: u.id })),
    tab("waiting", "Waiting", { show: "waiting" }),
    tab("easy", "Low energy", { energy: "low", sort: "quickest" }),
    tab("nobody", "Nobody has it", { who: "nobody" }),
    ...plans.map((p) => tab(`p${p.id}`, p.title, { plan: p.id })),
    ...(asking ? [tab("sunday", "Asking on Sunday", { show: "sunday" })] : []),
    ...(unchecked ? [tab("made", "New from Cody", { made: "unchecked" })] : []),
    ...saved.map((v) => ({ ...tab(`v${v.id}`, v.name, v.filters), own: v })),
  ];
}
