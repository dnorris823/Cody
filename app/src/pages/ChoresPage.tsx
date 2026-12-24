import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { countChoresAndTasks, isFinished } from "../../shared/tasks.ts";
import type { AreaWithHealth, Chore, Plan, Tag } from "../../shared/types.ts";
import { AddArea, AddChore, OwnerPicker } from "../components/ChoreForms.tsx";
import { ChoreRow } from "../components/ChoreRow.tsx";
import { HealthMeter } from "../components/HealthMeter.tsx";
import { Icon } from "../components/Icon.tsx";
import { JoinCard } from "../components/JoinCard.tsx";
import { MadeTag } from "../components/Made.tsx";
import { NewPlan, usePlanDrafting } from "../components/PlanDraft.tsx";
import { PlansTab } from "../components/PlansTab.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { TagsSheet } from "../components/Tags.tsx";
import { TemplatesSheet } from "../components/Templates.tsx";
import { Card, Empty, ErrorNote, Page } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import {
  AREA_SORT_LABEL,
  type AreaSort,
  DEFAULT_AREA_VIEW,
  type OwnerFilter,
  useAreaView,
  viewAreas,
} from "../lib/areaList.ts";
import {
  type AreaFilter,
  type ChoreView,
  DEFAULT_VIEW,
  KIND_LABEL,
  type KindFilter,
  MADE_LABEL,
  type MadeFilter,
  type PlanFilter,
  SHOW_LABEL,
  type ShowFilter,
  SORT_LABEL,
  type SortOrder,
  sortsFor,
  type TagFilter,
  useChoreView,
  viewChores,
  type WhoFilter,
} from "../lib/choreList.ts";
import { lowBatteryChores, useLowBattery } from "../lib/lowBattery.ts";
import { useSession, useShowsPoints } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { useLook } from "../themes/LookProvider.tsx";
import type { ChoreListProps } from "../themes/parts.ts";
import { JustOneLink } from "./JustOnePage.tsx";

const TABS = { chores: "Chores", areas: "Areas", plans: "Plans" } as const;
type Tab = keyof typeof TABS;
type Open = "add-chore" | "add-task" | "add-area" | "new-plan" | "templates" | "tags" | null;

const INTRO: Record<Tab, string> = {
  chores:
    "A chore repeats. A task is done once. Both go to the area's owner unless you pin one to someone else.",
  areas: "The rooms and parts of the house. Each one's chores go to its owner.",
  plans: "A trip, a birthday or a visit, and everything to do before it.",
};

/** The Chores page: a tab each for chores, areas and plans. `?tab=areas` opens the second. */
export function ChoresPage() {
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab");
  const tab: Tab = asked === "areas" || asked === "plans" ? asked : "chores";
  // Set by the push someone else's start sends: /chores?join=<session>.
  const joinId = Number(params.get("join")) || null;
  const [choreView, setChoreView] = useChoreView(useShowsPoints());
  const [open, setOpen] = useState<Open>(null);
  const drafting = usePlanDrafting();
  const { data, error } = useLoad(async () => {
    const [areas, chores, tags, plans] = await Promise.all([
      api<AreaWithHealth[]>("/areas"),
      api<Chore[]>("/chores"),
      api<Tag[]>("/tags"),
      api<Plan[]>("/plans"),
    ]);
    return { areas, chores, tags, plans };
  });

  // A tap on a chore notification opens /chores#chore-12. The rows load after
  // the page does, so the browser can't scroll to them on its own. A row the list
  // leaves out, such as a plan's task, opens its own page instead.
  const { hash } = useLocation();
  const navigate = useNavigate();
  const loaded = data !== undefined;
  useEffect(() => {
    if (!loaded || !hash.startsWith("#chore-")) return;
    const row = document.getElementById(hash.slice(1));
    if (row) row.scrollIntoView({ block: "center" });
    else navigate(`/chores/${hash.slice("#chore-".length)}`, { replace: true });
  }, [loaded, hash, navigate]);

  function withParams(change: (q: URLSearchParams) => void) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      change(next);
      return next;
    });
  }
  const goTo = (next: Tab) =>
    withParams((q) => (next === "chores" ? q.delete("tab") : q.set("tab", next)));

  /** From the Areas tab: show every chore in one area. */
  function showAreaChores(areaId: number) {
    setChoreView({
      kind: "all",
      who: "everyone",
      area: areaId,
      tag: "all",
      plan: "all",
      made: "all",
      show: "all",
    });
    goTo("chores");
  }

  const areas = data?.areas ?? [];
  const chores = data?.chores ?? [];
  const plans = data?.plans ?? [];
  const close = () => setOpen(null);

  return (
    <Page
      title="Chores"
      intro={INTRO[tab]}
      actions={
        <div className="chores-actions">
          {tab === "chores" && <JustOneLink />}
          {tab !== "plans" && (
            <Link to="/tell" className="secondary reset-link">
              Tell Cody
            </Link>
          )}
          {tab === "chores" ? (
            <>
              <button type="button" className="secondary" onClick={() => setOpen("add-chore")}>
                Add a chore
              </button>
              <button type="button" className="secondary" onClick={() => setOpen("add-task")}>
                Add a task
              </button>
            </>
          ) : tab === "areas" ? (
            <button type="button" className="secondary" onClick={() => setOpen("add-area")}>
              Add an area
            </button>
          ) : (
            <>
              <button type="button" className="secondary" onClick={() => setOpen("new-plan")}>
                New plan
              </button>
              <button type="button" className="secondary" onClick={() => setOpen("templates")}>
                Templates
              </button>
            </>
          )}
        </div>
      }
    >
      <ErrorNote error={error} />
      {joinId !== null && data && (
        <JoinCard
          sessionId={joinId}
          chores={data.chores}
          onClose={() => withParams((q) => q.delete("join"))}
        />
      )}
      {/* A file folder: the tabs are its labels, and the list is its body. */}
      <div className="folder">
        <div className="folder-tabs" role="tablist" aria-label="Chores, areas or plans">
          {(Object.keys(TABS) as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`tab-${t}`}
              aria-selected={tab === t}
              aria-controls="tab-panel"
              onClick={() => goTo(t)}
            >
              {TABS[t]}
            </button>
          ))}
        </div>
        <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === "plans" ? (
            <PlansTab plans={plans} loaded={loaded} />
          ) : tab === "chores" ? (
            <ChoresTab
              areas={areas}
              chores={chores}
              plans={plans}
              tags={data?.tags ?? []}
              loaded={loaded}
              view={choreView}
              setView={setChoreView}
              onTags={() => setOpen("tags")}
            />
          ) : (
            <AreasTab areas={areas} chores={chores} loaded={loaded} onShowChores={showAreaChores} />
          )}
        </div>
      </div>

      {open === "add-chore" && (
        <Sheet title="Add a chore" onClose={close}>
          <AddChore areas={areas} onAdded={close} />
        </Sheet>
      )}
      {open === "add-task" && (
        <Sheet title="Add a task" onClose={close}>
          <AddChore kind="task" areas={areas} onAdded={close} />
        </Sheet>
      )}
      {open === "tags" && <TagsSheet chores={chores} onClose={close} />}
      {open === "templates" && <TemplatesSheet onClose={close} />}
      {open === "new-plan" && (
        <Sheet title="New plan" onClose={close}>
          <NewPlan drafting={drafting} onSaved={(plan) => navigate(`/plans/${plan.id}`)} />
        </Sheet>
      )}
      {open === "add-area" && (
        <Sheet title="Add an area" onClose={close}>
          <AddArea onAdded={close} />
        </Sheet>
      )}
    </Page>
  );
}

function ChoresTab({
  areas,
  chores,
  plans,
  tags,
  loaded,
  view: saved,
  setView,
  onTags,
}: {
  areas: AreaWithHealth[];
  chores: Chore[];
  plans: Plan[];
  tags: Tag[];
  loaded: boolean;
  view: ChoreView;
  setView: (patch: Partial<ChoreView>) => void;
  onTags: () => void;
}) {
  // Someone may have deleted the tag or the plan this phone was filtering by.
  const tagGone = typeof saved.tag === "number" && !tags.some((t) => t.id === saved.tag);
  const planGone = typeof saved.plan === "number" && !plans.some((p) => p.id === saved.plan);
  const view: ChoreView = {
    ...saved,
    tag: tagGone ? DEFAULT_VIEW.tag : saved.tag,
    plan: planGone ? DEFAULT_VIEW.plan : saved.plan,
  };
  const { me } = useSession();
  const lowBattery = useLowBattery();
  const areaName = (id: number | null) => areas.find((a) => a.id === id)?.name;
  const shown = viewChores(lowBatteryChores(chores, lowBattery.on), view, me.id, areaName);
  // How many of the eight choices differ from the default. The button shows it,
  // so a closed toolbar never hides a filter that is on.
  const changed = [
    view.kind !== DEFAULT_VIEW.kind,
    view.who !== DEFAULT_VIEW.who,
    view.area !== DEFAULT_VIEW.area,
    view.tag !== DEFAULT_VIEW.tag,
    view.plan !== DEFAULT_VIEW.plan,
    view.made !== DEFAULT_VIEW.made,
    view.show !== DEFAULT_VIEW.show,
    view.sort !== DEFAULT_VIEW.sort,
  ].filter(Boolean).length;
  const filtered =
    lowBattery.on ||
    view.kind !== DEFAULT_VIEW.kind ||
    view.who !== DEFAULT_VIEW.who ||
    view.area !== DEFAULT_VIEW.area ||
    view.tag !== DEFAULT_VIEW.tag ||
    view.plan !== DEFAULT_VIEW.plan ||
    view.made !== DEFAULT_VIEW.made ||
    view.show !== DEFAULT_VIEW.show;
  const [filtersOpen, setFiltersOpen] = useState(false);

  function showEverything() {
    setView({
      kind: DEFAULT_VIEW.kind,
      who: DEFAULT_VIEW.who,
      area: DEFAULT_VIEW.area,
      tag: DEFAULT_VIEW.tag,
      plan: DEFAULT_VIEW.plan,
      show: DEFAULT_VIEW.show,
    });
    if (lowBattery.on) lowBattery.toggle();
  }

  return (
    <Card>
      <div className="chore-toolbar">
        <button
          type="button"
          className={`pill${changed > 0 ? " on" : ""}`}
          aria-expanded={filtersOpen}
          aria-controls="chore-filters"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          {changed > 0 ? `Filter and sort (${changed})` : "Filter and sort"}
        </button>
        <button
          type="button"
          className={`pill${lowBattery.on ? " on" : ""}`}
          aria-pressed={lowBattery.on}
          onClick={lowBattery.toggle}
          title="Show only low-energy chores. Turns off at midnight."
        >
          Low battery
        </button>
        <button type="button" className="pill" onClick={onTags}>
          Tags
        </button>
        {filtersOpen && (
          <ChoreFilters view={view} setView={setView} areas={areas} plans={plans} tags={tags} />
        )}
      </div>
      {loaded && shown.length === 0 ? (
        filtered ? (
          <Empty>
            Nothing matches these filters.{" "}
            <button type="button" className="ghost small" onClick={showEverything}>
              Show everything
            </button>
          </Empty>
        ) : (
          <Empty>Nothing to do yet. Add a chore or a task, or tell Cody a few at once.</Empty>
        )
      ) : (
        <ChoreList chores={shown} areas={areas} sort={view.sort} />
      )}
    </Card>
  );
}

/** The chores the filters let through. A theme may draw the list its own way. */
function ChoreList(props: ChoreListProps) {
  const Own = useLook().parts?.ChoreList;
  if (Own) return <Own {...props} />;
  return (
    <ul className="rows">
      {props.chores.map((chore) => (
        <ChoreRow
          key={chore.id}
          chore={chore}
          areaName={props.areas.find((a) => a.id === chore.areaId)?.name}
        />
      ))}
    </ul>
  );
}

/** Chores or tasks, who, area, tag, plan, show and sort. They open from the Filter and sort button. */
function ChoreFilters({
  view,
  setView,
  areas,
  plans,
  tags,
}: {
  view: ChoreView;
  setView: (patch: Partial<ChoreView>) => void;
  areas: AreaWithHealth[];
  plans: Plan[];
  tags: Tag[];
}) {
  const { me, users } = useSession();
  const showPoints = useShowsPoints();
  return (
    <div id="chore-filters" className="chore-filters">
      <label>
        Type
        <select
          id="chores-kind"
          value={view.kind}
          onChange={(e) => setView({ kind: e.target.value as KindFilter })}
        >
          {(Object.keys(KIND_LABEL) as KindFilter[]).map((key) => (
            <option key={key} value={key}>
              {KIND_LABEL[key]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Who
        <select
          id="chores-who"
          value={String(view.who)}
          onChange={(e) => setView({ who: parseWho(e.target.value) })}
        >
          <option value="everyone">Everyone</option>
          <option value="mine">Mine</option>
          {users
            .filter((u) => u.id !== me.id)
            .map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          <option value="nobody">Nobody</option>
        </select>
      </label>
      <label>
        Area
        <select
          id="chores-area"
          value={String(view.area)}
          onChange={(e) => setView({ area: parseAllOrId(e.target.value) })}
        >
          <option value="all">All areas</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
          <option value="none">No area</option>
        </select>
      </label>
      <label>
        Tag
        <select
          id="chores-tag"
          value={String(view.tag)}
          onChange={(e) => setView({ tag: parseAllOrId(e.target.value) })}
        >
          <option value="all">Any tag</option>
          {tags.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
          <option value="none">No tag</option>
        </select>
      </label>
      <label>
        Plan
        <select
          id="chores-plan"
          value={String(view.plan)}
          onChange={(e) => setView({ plan: parsePlan(e.target.value) })}
        >
          <option value="usual">Not in a plan</option>
          <option value="all">With every plan</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        Made by
        <select
          id="chores-made"
          value={view.made}
          onChange={(e) => setView({ made: e.target.value as MadeFilter })}
        >
          {(Object.keys(MADE_LABEL) as MadeFilter[]).map((key) => (
            <option key={key} value={key}>
              {MADE_LABEL[key]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Show
        <select
          id="chores-show"
          value={view.show}
          onChange={(e) => setView({ show: e.target.value as ShowFilter })}
        >
          {(Object.keys(SHOW_LABEL) as ShowFilter[]).map((key) => (
            <option key={key} value={key}>
              {SHOW_LABEL[key]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Sort
        <select
          id="chores-sort"
          value={view.sort}
          onChange={(e) => setView({ sort: e.target.value as SortOrder })}
        >
          {sortsFor(showPoints).map((key) => (
            <option key={key} value={key}>
              {SORT_LABEL[key]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function AreasTab({
  areas,
  chores,
  loaded,
  onShowChores,
}: {
  areas: AreaWithHealth[];
  chores: Chore[];
  loaded: boolean;
  onShowChores: (areaId: number) => void;
}) {
  const { me, users } = useSession();
  const [view, setView] = useAreaView();
  const choresIn = (areaId: number) => chores.filter((c) => c.areaId === areaId && !isFinished(c));
  const shown = viewAreas(areas, view, me.id, (id) => choresIn(id).length);

  return (
    <Card>
      <div className="chore-toolbar">
        <label>
          Owner
          <select
            id="areas-owner"
            value={String(view.owner)}
            onChange={(e) => setView({ owner: parseOwner(e.target.value) })}
          >
            <option value="everyone">Everyone</option>
            <option value="mine">Mine</option>
            {users
              .filter((u) => u.id !== me.id)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            <option value="nobody">Nobody</option>
          </select>
        </label>
        <label>
          Sort
          <select
            id="areas-sort"
            value={view.sort}
            onChange={(e) => setView({ sort: e.target.value as AreaSort })}
          >
            {(Object.keys(AREA_SORT_LABEL) as AreaSort[]).map((key) => (
              <option key={key} value={key}>
                {AREA_SORT_LABEL[key]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {loaded && shown.length === 0 ? (
        areas.length === 0 ? (
          <Empty>No areas yet. Add one, or tell Cody about the rooms in your house.</Empty>
        ) : (
          <Empty>
            No areas match.{" "}
            <button
              type="button"
              className="ghost small"
              onClick={() => setView({ owner: DEFAULT_AREA_VIEW.owner })}
            >
              Show everyone's
            </button>
          </Empty>
        )
      ) : (
        <ul className="rows area-list">
          {shown.map((area) => (
            <AreaRow
              key={area.id}
              area={area}
              chores={choresIn(area.id)}
              onShowChores={onShowChores}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

/** One area: who owns it, how many chores and tasks it has, and how fresh it is. The name opens its page. */
function AreaRow({
  area,
  chores,
  onShowChores,
}: {
  area: AreaWithHealth;
  /** The chores and the unfinished tasks in it. */
  chores: Chore[];
  onShowChores: (areaId: number) => void;
}) {
  return (
    <li className="area-row">
      <div className="area-row-head">
        <div className="area-row-name">
          <Link to={`/chores/areas/${area.id}`} className="row-link">
            <strong>{area.name}</strong>
            <Icon name="forward" size={16} />
          </Link>
          {chores.length > 0 ? (
            <button
              type="button"
              className="ghost small"
              onClick={() => onShowChores(area.id)}
              title={`Show what there is to do in ${area.name}`}
            >
              {countChoresAndTasks(chores)}
            </button>
          ) : (
            <span className="muted small">No chores yet</span>
          )}
          <MadeTag item={area} />
        </div>
        <OwnerPicker area={area} />
      </div>
      {area.description && <span className="muted small area-row-about">{area.description}</span>}
      <HealthMeter area={area} compact />
    </li>
  );
}

function parseWho(value: string): WhoFilter {
  if (value === "everyone" || value === "mine" || value === "nobody") return value;
  return Number(value);
}

function parseOwner(value: string): OwnerFilter {
  if (value === "everyone" || value === "mine" || value === "nobody") return value;
  return Number(value);
}

function parsePlan(value: string): PlanFilter {
  if (value === "usual" || value === "all") return value;
  return Number(value);
}

function parseAllOrId(value: string): AreaFilter & TagFilter {
  if (value === "all" || value === "none") return value;
  return Number(value);
}
