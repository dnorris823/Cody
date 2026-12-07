import { type FormEvent, useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import {
  type Area,
  type AreaWithHealth,
  type Chore,
  ENERGIES,
  type Energy,
} from "../../shared/types.ts";
import { ChoreRow, ENERGY_LABEL } from "../components/ChoreRow.tsx";
import { HealthMeter } from "../components/HealthMeter.tsx";
import { HowOftenSelect, type HowOftenValue } from "../components/HowOften.tsx";
import { JoinCard } from "../components/JoinCard.tsx";
import { PersonPicker } from "../components/PersonPicker.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { TellCody } from "../components/TellCody.tsx";
import { Card, Empty, ErrorNote, Page } from "../components/ui.tsx";
import { api, notifyChanged, send } from "../lib/api.ts";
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
  SHOW_LABEL,
  type ShowFilter,
  SORT_LABEL,
  type SortOrder,
  useChoreView,
  viewChores,
  type WhoFilter,
} from "../lib/choreList.ts";
import { lowBatteryChores, useLowBattery } from "../lib/lowBattery.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { JustOneLink } from "./JustOnePage.tsx";

type Tab = "chores" | "areas";
type Open = "tell" | "add-chore" | "add-area" | null;

const INTRO: Record<Tab, string> = {
  chores: "Each area has an owner. Its chores go to the owner unless you pin one to someone else.",
  areas: "The rooms and parts of the house. Each one's chores go to its owner.",
};

/** The Chores page: a tab for chores and a tab for areas. `?tab=areas` opens the second. */
export function ChoresPage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get("tab") === "areas" ? "areas" : "chores";
  // Set by the push someone else's start sends: /chores?join=<session>.
  const joinId = Number(params.get("join")) || null;
  const [choreView, setChoreView] = useChoreView();
  const [open, setOpen] = useState<Open>(null);
  const { data, error } = useLoad(async () => {
    const [areas, chores] = await Promise.all([
      api<AreaWithHealth[]>("/areas"),
      api<Chore[]>("/chores"),
    ]);
    return { areas, chores };
  });

  // A tap on a chore notification opens /chores#chore-12. The rows load after
  // the page does, so the browser can't scroll to them on its own.
  const { hash } = useLocation();
  const loaded = data !== undefined;
  useEffect(() => {
    if (loaded && hash.startsWith("#chore-")) {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: "center" });
    }
  }, [loaded, hash]);

  function withParams(change: (q: URLSearchParams) => void) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      change(next);
      return next;
    });
  }
  const goTo = (next: Tab) =>
    withParams((q) => (next === "areas" ? q.set("tab", "areas") : q.delete("tab")));

  /** From the Areas tab: show every chore in one area. */
  function showAreaChores(areaId: number) {
    setChoreView({ who: "everyone", area: areaId, show: "all" });
    goTo("chores");
  }

  const areas = data?.areas ?? [];
  const chores = data?.chores ?? [];
  const close = () => setOpen(null);

  return (
    <Page
      title="Chores"
      intro={INTRO[tab]}
      actions={
        <div className="chores-actions">
          {tab === "chores" && <JustOneLink />}
          <button type="button" className="secondary" onClick={() => setOpen("tell")}>
            Tell Cody
          </button>
          {tab === "chores" ? (
            <button type="button" className="secondary" onClick={() => setOpen("add-chore")}>
              Add a chore
            </button>
          ) : (
            <button type="button" className="secondary" onClick={() => setOpen("add-area")}>
              Add an area
            </button>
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
        <div className="folder-tabs" role="tablist" aria-label="Chores or areas">
          {(["chores", "areas"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`tab-${t}`}
              aria-selected={tab === t}
              aria-controls="tab-panel"
              onClick={() => goTo(t)}
            >
              {t === "chores" ? "Chores" : "Areas"}
            </button>
          ))}
        </div>
        <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === "chores" ? (
            <ChoresTab
              areas={areas}
              chores={chores}
              loaded={loaded}
              view={choreView}
              setView={setChoreView}
            />
          ) : (
            <AreasTab areas={areas} chores={chores} loaded={loaded} onShowChores={showAreaChores} />
          )}
        </div>
      </div>

      {open === "tell" && (
        <Sheet title="Tell Cody" onClose={close}>
          <TellCody areas={areas} />
        </Sheet>
      )}
      {open === "add-chore" && (
        <Sheet title="Add a chore" onClose={close}>
          <AddChore areas={areas} onAdded={close} />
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
  loaded,
  view,
  setView,
}: {
  areas: AreaWithHealth[];
  chores: Chore[];
  loaded: boolean;
  view: ChoreView;
  setView: (patch: Partial<ChoreView>) => void;
}) {
  const { me, users } = useSession();
  const lowBattery = useLowBattery();
  const areaName = (id: number | null) => areas.find((a) => a.id === id)?.name;
  const shown = viewChores(lowBatteryChores(chores, lowBattery.on), view, me.id, areaName);
  const filtered =
    lowBattery.on ||
    view.who !== DEFAULT_VIEW.who ||
    view.area !== DEFAULT_VIEW.area ||
    view.show !== DEFAULT_VIEW.show;

  function showEverything() {
    setView({ who: DEFAULT_VIEW.who, area: DEFAULT_VIEW.area, show: DEFAULT_VIEW.show });
    if (lowBattery.on) lowBattery.toggle();
  }

  return (
    <Card>
      <div className="chore-toolbar">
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
            onChange={(e) => setView({ area: parseArea(e.target.value) })}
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
            {(Object.keys(SORT_LABEL) as SortOrder[]).map((key) => (
              <option key={key} value={key}>
                {SORT_LABEL[key]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={`pill${lowBattery.on ? " on" : ""}`}
          aria-pressed={lowBattery.on}
          onClick={lowBattery.toggle}
          title="Show only low-energy chores. Turns off at midnight."
        >
          Low battery
        </button>
      </div>
      {loaded && shown.length === 0 ? (
        chores.length === 0 ? (
          <Empty>No chores yet. Add one, or tell Cody a few at once.</Empty>
        ) : (
          <Empty>
            Nothing matches these filters.{" "}
            {filtered && (
              <button type="button" className="ghost small" onClick={showEverything}>
                Show everything
              </button>
            )}
          </Empty>
        )
      ) : (
        <ul className="rows">
          {shown.map((chore) => (
            <ChoreRow key={chore.id} chore={chore} areaName={areaName(chore.areaId)} />
          ))}
        </ul>
      )}
    </Card>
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
  const choreCount = (areaId: number) => chores.filter((c) => c.areaId === areaId).length;
  const shown = viewAreas(areas, view, me.id, choreCount);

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
              count={choreCount(area.id)}
              onShowChores={onShowChores}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

/** One area: who owns it, how many chores it has, and how fresh it is. */
function AreaRow({
  area,
  count,
  onShowChores,
}: {
  area: AreaWithHealth;
  count: number;
  onShowChores: (areaId: number) => void;
}) {
  return (
    <li className="area-row">
      <div className="area-row-head">
        <div className="area-row-name">
          <strong>{area.name}</strong>
          {count > 0 ? (
            <button
              type="button"
              className="ghost small"
              onClick={() => onShowChores(area.id)}
              title={`Show the chores in ${area.name}`}
            >
              {count === 1 ? "1 chore" : `${count} chores`}
            </button>
          ) : (
            <span className="muted small">No chores yet</span>
          )}
        </div>
        <OwnerPicker area={area} />
      </div>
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

function parseArea(value: string): AreaFilter {
  if (value === "all" || value === "none") return value;
  return Number(value);
}

function OwnerPicker({ area }: { area: Area }) {
  const { users, userById } = useSession();
  const [error, setError] = useState<string | null>(null);

  async function change(ownerId: number | null) {
    setError(null);
    try {
      await send("PATCH", `/areas/${area.id}`, { ownerId });
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <span className="owner">
      <span className="muted small">Owner</span>
      <PersonPicker
        id={`owner-${area.id}`}
        label={`Owner of ${area.name}`}
        shown={userById(area.ownerId)}
        value={area.ownerId}
        users={users}
        emptyLabel="No owner"
        onChange={change}
      />
      {error && <span className="error small">{error}</span>}
    </span>
  );
}

function useSubmit() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action();
      notifyChanged();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { error, busy, submit };
}

function AddChore({ areas, onAdded }: { areas: Area[]; onAdded: () => void }) {
  const { users } = useSession();
  const [title, setTitle] = useState("");
  const [areaId, setAreaId] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [howOften, setHowOften] = useState<HowOftenValue>({ cadence: "daily", everyDays: null });
  const [flexible, setFlexible] = useState(false);
  const [minimum, setMinimum] = useState(false);
  const [energy, setEnergy] = useState<Energy>("medium");
  const [firstStep, setFirstStep] = useState("");
  const { error, busy, submit } = useSubmit();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ok = await submit(() =>
      send("POST", "/chores", {
        title,
        areaId: areaId === "" ? null : Number(areaId),
        assigneeId: assigneeId === "" ? null : Number(assigneeId),
        ...howOften,
        flexible: howOften.cadence !== "once" && flexible,
        minimum,
        energy,
        firstStep: firstStep.trim() || null,
      }),
    );
    if (ok) onAdded();
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>
        What
        <input
          id="chore-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Wipe the counters"
          required
          maxLength={200}
        />
      </label>
      <label>
        First step (optional)
        <input
          id="chore-first-step"
          value={firstStep}
          onChange={(e) => setFirstStep(e.target.value)}
          placeholder="Open the dishwasher"
          maxLength={100}
        />
      </label>
      <div className="row">
        <label>
          Area
          <select id="chore-area" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
            <option value="">No area</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor="chore-cadence">
          How often
          <HowOftenSelect id="chore-cadence" value={howOften} onChange={setHowOften} />
        </label>
        <label>
          Who
          <select id="chore-who" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            <option value="">Area owner</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Energy
          <select
            id="chore-energy"
            value={energy}
            onChange={(e) => setEnergy(e.target.value as Energy)}
          >
            {ENERGIES.map((level) => (
              <option key={level} value={level}>
                {ENERGY_LABEL[level]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="inline">
        <input
          id="chore-minimum"
          type="checkbox"
          checked={minimum}
          onChange={(e) => setMinimum(e.target.checked)}
        />
        Part of the minimum evening
      </label>
      {howOften.cadence !== "once" && (
        <label className="inline">
          <input
            id="chore-flexible"
            type="checkbox"
            checked={flexible}
            onChange={(e) => setFlexible(e.target.checked)}
          />
          Flexible: fine a little late, never overdue
        </label>
      )}
      <ErrorNote error={error} />
      <button type="submit" className="primary" disabled={busy}>
        Add chore
      </button>
    </form>
  );
}

function AddArea({ onAdded }: { onAdded: () => void }) {
  const { users, me } = useSession();
  const [name, setName] = useState("");
  const [ownerId, setOwnerId] = useState(String(me.id));
  const { error, busy, submit } = useSubmit();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ok = await submit(() =>
      send("POST", "/areas", { name, ownerId: ownerId === "" ? null : Number(ownerId) }),
    );
    if (ok) onAdded();
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>
        Name
        <input
          id="area-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Bathroom"
          required
          maxLength={200}
        />
      </label>
      <label>
        Owner
        <select id="area-owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
          <option value="">No owner</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </label>
      <ErrorNote error={error} />
      <button type="submit" className="primary" disabled={busy}>
        Add area
      </button>
    </form>
  );
}
