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
  type AreaFilter,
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

type Open = "tell" | "add" | "areas" | null;

export function ChoresPage() {
  const { me, users } = useSession();
  const [view, setView] = useChoreView();
  const [open, setOpen] = useState<Open>(null);
  // Set by the push someone else's start sends: /chores?join=<session>.
  const [params, setParams] = useSearchParams();
  const joinId = Number(params.get("join")) || null;
  const lowBattery = useLowBattery();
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

  const areas = data?.areas ?? [];
  const areaName = (id: number | null) => areas.find((a) => a.id === id)?.name;
  const all = data?.chores ?? [];
  const shown = viewChores(lowBatteryChores(all, lowBattery.on), view, me.id, areaName);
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
    <Page
      title="Chores"
      intro="Each area has an owner. Its chores go to the owner unless you pin one to someone else."
      actions={
        <div className="chores-actions">
          <JustOneLink />
          <button type="button" className="secondary" onClick={() => setOpen("tell")}>
            Tell Cody
          </button>
          <button type="button" className="secondary" onClick={() => setOpen("add")}>
            Add a chore
          </button>
          <button type="button" className="secondary" onClick={() => setOpen("areas")}>
            Areas
          </button>
        </div>
      }
    >
      <ErrorNote error={error} />
      {joinId !== null && data && (
        <JoinCard
          sessionId={joinId}
          chores={data.chores}
          onClose={() => setParams({}, { replace: true })}
        />
      )}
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
        {data && shown.length === 0 ? (
          all.length === 0 ? (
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

      {open === "tell" && (
        <Sheet title="Tell Cody" onClose={() => setOpen(null)}>
          <TellCody areas={areas} />
        </Sheet>
      )}
      {open === "add" && (
        <Sheet title="Add a chore" onClose={() => setOpen(null)}>
          <AddChore areas={areas} onAdded={() => setOpen(null)} />
        </Sheet>
      )}
      {open === "areas" && (
        <Sheet title="Areas" onClose={() => setOpen(null)}>
          <AreaList areas={areas} />
          <h3 className="sheet-subhead">Add an area</h3>
          <AddArea />
        </Sheet>
      )}
    </Page>
  );
}

function parseWho(value: string): WhoFilter {
  if (value === "everyone" || value === "mine" || value === "nobody") return value;
  return Number(value);
}

function parseArea(value: string): AreaFilter {
  if (value === "all" || value === "none") return value;
  return Number(value);
}

/** Each area with who owns it and how fresh it is. */
function AreaList({ areas }: { areas: AreaWithHealth[] }) {
  if (areas.length === 0) return <Empty>No areas yet.</Empty>;
  return (
    <ul className="rows area-list">
      {areas.map((area) => (
        <li key={area.id} className="area-row">
          <div className="area-row-head">
            <strong>{area.name}</strong>
            <OwnerPicker area={area} />
          </div>
          <HealthMeter area={area} compact />
        </li>
      ))}
    </ul>
  );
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

function AddArea() {
  const { users, me } = useSession();
  const [name, setName] = useState("");
  const [ownerId, setOwnerId] = useState(String(me.id));
  const { error, busy, submit } = useSubmit();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ok = await submit(() =>
      send("POST", "/areas", { name, ownerId: ownerId === "" ? null : Number(ownerId) }),
    );
    if (ok) setName("");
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
