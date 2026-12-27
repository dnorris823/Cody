// Every chore and task, with views over it (docs/redesign/README.md). A view is a set of
// filters. The rules for what shows are in shared/listView.ts.

import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  changedFrom,
  EVERYTHING,
  headingOf,
  type ListFilters,
  type ListView,
  type ListWorld,
  listed,
  VIEW_NAME_MAX,
} from "../../shared/listView.ts";
import { needsCheck } from "../../shared/made.ts";
import { planDates } from "../../shared/plans.ts";
import type { Area, Chore, Plan, Tag } from "../../shared/types.ts";
import { EditableTitle } from "../components/EditableTitle.tsx";
import { Icon } from "../components/Icon.tsx";
import { JoinCard } from "../components/JoinCard.tsx";
import { useRoomy, useSpacious } from "../components/PageFrame.tsx";
import { planLink } from "../components/Plans.tsx";
import { TagsSheet } from "../components/Tags.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { Filters } from "../list/Filters.tsx";
import { useKept } from "../list/kept.ts";
import { ListRow } from "../list/ListRow.tsx";
import "../list/list.css";
import { openAdd } from "../lib/addBox.ts";
import { api } from "../lib/api.ts";
import { todayHere } from "../lib/points.ts";
import { useSession, useShowsPoints } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { SaveView } from "../list/SaveView.tsx";
import { type Tab, tabsFor } from "../list/views.ts";
import { HeadPrint, SmallPrint } from "../themes/SmallPrint.tsx";
import { Frame, REFRESH_MS } from "../today/Frame.tsx";
import { useToday } from "../today/TodayContext.tsx";

interface ListData {
  areas: Area[];
  chores: Chore[];
  tags: Tag[];
  plans: Plan[];
  views: ListView[];
}

export function ListPage() {
  const { data, error } = useLoad<ListData>(
    async () => {
      const [areas, chores, tags, plans, views] = await Promise.all([
        api<Area[]>("/areas"),
        api<Chore[]>("/chores"),
        api<Tag[]>("/tags"),
        api<Plan[]>("/plans"),
        api<ListView[]>("/views"),
      ]);
      return { areas, chores, tags, plans, views };
    },
    { refreshMs: REFRESH_MS },
  );
  return (
    <Frame name="list">
      {data ? (
        <List data={data} />
      ) : (
        <>
          <header className="page-head list-top">
            <h1>List</h1>
            <HeadPrint />
          </header>
          <ErrorNote error={error} />
        </>
      )}
    </Frame>
  );
}

const doneToday = (chore: Chore): boolean =>
  !chore.due && chore.lastDoneAt !== null && todayHere(new Date(chore.lastDoneAt)) === todayHere();

function List({ data: { areas, chores, tags, plans, views } }: { data: ListData }) {
  const { me, users, userById } = useSession();
  const { evening, change, renamed } = useToday();
  const showPoints = useShowsPoints();
  const wide = useRoomy();
  // With room to spare the filters stand beside the rows, always open.
  const spacious = useSpacious();
  const [kept, keep] = useKept(me.id);
  const [search, setSearch] = useState("");
  const [panel, setPanel] = useState(false);
  const [sheet, setSheet] = useState<"tags" | "save" | null>(null);
  const [params, setParams] = useSearchParams();

  const tabs = tabsFor({
    others: users.filter((u) => u.id !== me.id),
    plans,
    saved: views,
    asking: evening.asking.length > 0,
    unchecked: chores.some(needsCheck),
  });
  // Its plan may be over, or somebody removed the view.
  const tab = tabs.find((t) => t.id === kept.view) ?? (tabs[0] as Tab);
  const changes = tab.id === kept.view ? kept.changes : {};
  const filters = usable({ ...tab.filters, ...changes }, { areas, tags, plans, showPoints });
  const changed = Object.keys(changedFrom(tab.filters, filters)).length > 0;
  const pickTab = (id: string) => keep({ view: id, changes: {} });
  const setFilters = (patch: Partial<ListFilters>) =>
    keep({ view: tab.id, changes: changedFrom(tab.filters, { ...filters, ...patch }) });

  // A link can ask for a view, an area or a plan. What it asks for then stays, and the
  // address goes back to plain, so a reload doesn't undo what somebody changed since.
  const asked = ["view", "area", "plan"].some((key) => params.has(key));
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each such address
  useEffect(() => {
    if (!asked) return;
    const area = Number(params.get("area"));
    const plan = Number(params.get("plan"));
    keep({
      view: params.get("view") ?? (plan ? `p${plan}` : "all"),
      changes: area ? { area } : {},
    });
    setParams(
      (was) => {
        const next = new URLSearchParams(was);
        for (const key of ["view", "area", "plan"]) next.delete(key);
        return next;
      },
      { replace: true },
    );
  }, [asked]);
  // The tab in use can be out of view on a phone.
  const tabRow = useRef<HTMLElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: when the tab changes
  useEffect(() => {
    const on = tabRow.current?.querySelector<HTMLElement>('[aria-current="true"]');
    if (on && tabRow.current) {
      tabRow.current.scrollLeft = on.offsetLeft - (tabRow.current.clientWidth - on.offsetWidth) / 2;
    }
  }, [tab.id]);

  const world: ListWorld = {
    today: evening.date,
    meId: me.id,
    areaName: (id) => areas.find((a) => a.id === id)?.name,
    personName: (id) => (id === null ? undefined : userById(id)?.name),
    asking: new Set(evening.asking.map((a) => a.choreId)),
    doneToday,
  };
  const shown = listed(chores, filters, search, world);
  const rows = wide ? kept.wideRows : kept.rows;
  const joinId = Number(params.get("join")) || null;
  const plan = plans.find((p) => p.id === filters.plan);
  const choose = (
    <Filters
      filters={filters}
      onChange={setFilters}
      rows={rows}
      onRows={(next) => keep(wide ? { wideRows: next } : { rows: next })}
      areas={areas}
      tags={tags}
      plans={plans}
      onTags={() => setSheet("tags")}
    />
  );

  const groups: Array<{ heading: string | null; chores: Chore[] }> = [];
  for (const chore of shown) {
    const heading = headingOf(chore, filters, world);
    const last = groups.at(-1);
    if (last && last.heading === heading) last.chores.push(chore);
    else groups.push({ heading, chores: [chore] });
  }

  return (
    <>
      <header className="page-head list-top">
        <h1>List</h1>
        <HeadPrint />
        <div className="list-find">
          <label>
            <Icon name="search" size={20} />
            <input
              type="search"
              placeholder="Find a chore, a person or a day"
              aria-label="Find"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          {!spacious && (
            <button
              type="button"
              className="list-tool"
              aria-expanded={panel}
              aria-controls="list-filters"
              aria-label="Filters, order and rows"
              onClick={() => setPanel(!panel)}
            >
              <Icon name="filter" />
            </button>
          )}
        </div>
      </header>
      <div className="page-body list-split">
        <nav className="list-views" aria-label="Views" ref={tabRow}>
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-current={t.id === tab.id}
              onClick={() => pickTab(t.id)}
            >
              {t.name}
              {t.id === tab.id && changed && <i className="list-dot" title="Changed" />}
            </button>
          ))}
        </nav>
        <div className="list-body">
          {joinId !== null && (
            <JoinCard
              sessionId={joinId}
              chores={chores}
              onClose={() => setParams({}, { replace: true })}
            />
          )}
          {panel && !spacious && choose}
          {tab.own && (
            <EditableTitle
              // Another view is another name.
              key={tab.id}
              as="h2"
              className="list-name"
              title={tab.name}
              rename={{ path: `/views/${tab.own.id}`, field: "name", max: VIEW_NAME_MAX }}
              onRenamed={renamed}
            />
          )}
          {(changed || ((panel || spacious) && tab.own)) && (
            <div className="list-save">
              <span>{shown.length === 0 ? "Nothing here" : `${shown.length} here`}</span>
              {changed && tab.own && (
                <button
                  type="button"
                  className="today-link"
                  onClick={() =>
                    void change({
                      method: "PATCH",
                      path: `/views/${tab.own?.id}`,
                      body: { filters: changedFrom(EVERYTHING, filters) },
                      text: `Changed the view "${tab.name}".`,
                    }).then((ok) => ok && keep({ changes: {} }))
                  }
                >
                  Save the change
                </button>
              )}
              {changed && (
                <>
                  <button type="button" className="today-link" onClick={() => setSheet("save")}>
                    Save as a view
                  </button>
                  <button
                    type="button"
                    className="today-link"
                    onClick={() => keep({ view: tab.id, changes: {} })}
                  >
                    Clear
                  </button>
                </>
              )}
              {!changed && tab.own && (
                <button
                  type="button"
                  className="today-link"
                  onClick={() =>
                    void change({
                      method: "DELETE",
                      path: `/views/${tab.own?.id}`,
                      text: `Removed the view "${tab.name}".`,
                    }).then((ok) => ok && pickTab("all"))
                  }
                >
                  Remove this view
                </button>
              )}
            </div>
          )}
          {filters.show === "sunday" && shown.length > 0 && (
            <p className="list-why">
              These keep waiting, so Cody asks about each one once, on Sunday.{" "}
              <Link to="/reset">Answer now</Link>
            </p>
          )}
          {filters.made === "unchecked" && shown.length > 0 && (
            <p className="list-why">
              Cody made these and nobody has looked them over.{" "}
              <Link to="/check">Keep, fix or remove them</Link>
            </p>
          )}
          {plan && (
            <p className="list-why">
              {planDates(plan)}. <Link to={planLink(plan.id)}>Open the plan</Link>
            </p>
          )}
          {groups.map(({ heading, chores: some }) => (
            <section key={heading ?? "all"} className="list-group">
              {heading && <h2>{heading}</h2>}
              <ul className="rows">
                {some.map((chore) => (
                  <ListRow
                    key={chore.id}
                    chore={chore}
                    show={rows}
                    wide={wide}
                    // One plan or one area is already said over the rows.
                    place={
                      typeof (chore.plan ? filters.plan : filters.area) === "number"
                        ? undefined
                        : (chore.plan?.title ?? world.areaName(chore.areaId))
                    }
                    done={doneToday(chore)}
                    ask={filters.show === "sunday"}
                  />
                ))}
              </ul>
            </section>
          ))}
          {shown.length === 0 && (
            <div className="list-empty">
              <SmallPrint name="list" />
              <p>
                {chores.length === 0
                  ? "Nothing in here yet."
                  : search
                    ? `Nothing matches "${search}".`
                    : "Nothing here."}
              </p>
              {chores.length === 0 && (
                <button type="button" className="primary" onClick={() => openAdd()}>
                  Add the first one
                </button>
              )}
            </div>
          )}
        </div>
        {spacious && (
          <aside className="list-aside" aria-label="Filters, order and rows">
            {choose}
          </aside>
        )}
      </div>
      {sheet === "tags" && <TagsSheet chores={chores} onClose={() => setSheet(null)} />}
      {sheet === "save" && (
        <SaveView
          filters={changedFrom(EVERYTHING, filters)}
          onClose={() => setSheet(null)}
          onSaved={(view) => {
            keep({ view: `v${view.id}`, changes: {} });
            setSheet(null);
          }}
        />
      )}
    </>
  );
}

/** Drops a filter for a tag, an area or a plan that is gone, and points for who has them off. */
function usable(
  filters: ListFilters,
  has: { areas: Area[]; tags: Tag[]; plans: Plan[]; showPoints: boolean },
): ListFilters {
  const known = (value: ListFilters["area"], list: ReadonlyArray<{ id: number }>) =>
    typeof value === "number" && !list.some((x) => x.id === value) ? "all" : value;
  return {
    ...filters,
    area: known(filters.area, has.areas),
    tag: known(filters.tag, has.tags),
    plan: known(filters.plan, has.plans),
    sort: filters.sort === "points" && !has.showPoints ? "due" : filters.sort,
  };
}
