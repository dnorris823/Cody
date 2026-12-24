import type { ReactNode } from "react";
import type { ListFilters } from "../../shared/listView.ts";
import type { Area, PlanCard, Tag } from "../../shared/types.ts";
import { ENERGY_LABEL } from "../components/ChoreRow.tsx";
import { Icon } from "../components/Icon.tsx";
import { useSession, useShowsPoints } from "../lib/session.tsx";
import type { RowsShow } from "./kept.ts";

type Options = ReadonlyArray<readonly [value: string | number, label: string]>;

const SHOWS: Options = [
  ["all", "Any day"],
  ["tonight", "By tonight"],
  ["week", "This week"],
  ["waiting", "Waiting"],
  ["done", "Done"],
];
const SORTS: Options = [
  ["due", "By day"],
  ["area", "By area"],
  ["who", "By person"],
  ["quickest", "Quickest first"],
  ["name", "A to Z"],
  ["last", "Done longest ago"],
];
const ROWS: ReadonlyArray<[keyof RowsShow, string]> = [
  ["area", "Area"],
  ["minutes", "Minutes"],
  ["who", "Person"],
  ["last", "Last done"],
  ["points", "Points"],
];

/** Every way to narrow the list and to order it, and what its rows say. */
export function Filters({
  filters,
  onChange,
  rows,
  onRows,
  areas,
  tags,
  plans,
  onTags,
}: {
  filters: ListFilters;
  onChange: (patch: Partial<ListFilters>) => void;
  rows: RowsShow;
  onRows: (rows: RowsShow) => void;
  areas: readonly Area[];
  tags: readonly Tag[];
  plans: ReadonlyArray<PlanCard["plan"]>;
  onTags: () => void;
}) {
  const { me, users } = useSession();
  const showPoints = useShowsPoints();
  const pick = (name: string, key: keyof ListFilters, options: Options): ReactNode => (
    <label key={key}>
      {name}
      <select
        id={`list-${key}`}
        value={String(filters[key])}
        onChange={(e) => {
          const { value } = e.target;
          onChange({ [key]: /^\d+$/.test(value) ? Number(value) : value });
        }}
      >
        {options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
  const named = (list: ReadonlyArray<{ id: number; name: string }>): Options =>
    list.map((x) => [x.id, x.name] as const);
  return (
    <div id="list-filters">
      <div className="list-filters">
        {pick("Who", "who", [
          ["everyone", "Anyone"],
          ["mine", "Me"],
          ...named(users.filter((u) => u.id !== me.id)),
          ["nobody", "Nobody yet"],
        ])}
        {pick(
          "When",
          "show",
          filters.show === "sunday" ? [...SHOWS, ["sunday", "Asking on Sunday"]] : SHOWS,
        )}
        {pick("Area", "area", [["all", "Any"], ...named(areas), ["none", "No area"]])}
        {pick("Sort", "sort", showPoints ? [...SORTS, ["points", "Most points"]] : SORTS)}
        {pick("Tag", "tag", [["all", "Any"], ...named(tags), ["none", "No tag"]])}
        {pick("Energy", "energy", [
          ["all", "Any"],
          ...(["low", "medium", "high"] as const).map((e) => [e, ENERGY_LABEL[e]] as const),
        ])}
        {pick("Plan", "plan", [
          ["all", "Any"],
          ...plans.map((p) => [p.id, p.title] as const),
          ["none", "Not in a plan"],
        ])}
        {pick("Kind", "kind", [
          ["all", "Both"],
          ["chores", "Chores, which repeat"],
          ["tasks", "Tasks, done once"],
        ])}
        {pick("Made by", "made", [
          ["all", "Anyone"],
          ["cody", "Cody"],
          ["unchecked", "Cody, not looked over"],
        ])}
      </div>
      <div className="list-says">
        <span>Rows show</span>
        {ROWS.filter(([key]) => showPoints || key !== "points").map(([key, name]) => (
          <button
            key={key}
            type="button"
            className="pill"
            aria-pressed={rows[key]}
            onClick={() => onRows({ ...rows, [key]: !rows[key] })}
          >
            {rows[key] && <Icon name="chores" size={16} />}
            {name}
          </button>
        ))}
        <button type="button" className="today-link" onClick={onTags}>
          Change the tags
        </button>
      </div>
    </div>
  );
}
