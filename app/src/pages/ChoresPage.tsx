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
import { TellCody } from "../components/TellCody.tsx";
import { Card, Empty, ErrorNote, Page } from "../components/ui.tsx";
import { api, notifyChanged, send } from "../lib/api.ts";
import { lowBatteryChores, useLowBattery } from "../lib/lowBattery.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { JustOneLink } from "./JustOnePage.tsx";

type Filter = "mine" | "everyone";

export function ChoresPage() {
  const { me } = useSession();
  const [filter, setFilter] = useState<Filter>("everyone");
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

  const visible = lowBatteryChores(data?.chores ?? [], lowBattery.on).filter(
    (c) => filter === "everyone" || c.effectiveAssigneeId === me.id,
  );
  const groups: Array<{ area: AreaWithHealth | null; chores: Chore[] }> = [
    ...(data?.areas ?? []).map((area) => ({
      area,
      chores: visible.filter((c) => c.areaId === area.id),
    })),
    { area: null, chores: visible.filter((c) => c.areaId === null) },
  ].filter((g) => g.area !== null || g.chores.length > 0);

  return (
    <Page
      title="Chores"
      intro="Each area has an owner. Its chores go to the owner unless you pin one to someone else."
      actions={
        <div className="chores-actions">
          <JustOneLink />
          <button
            type="button"
            className={`pill${lowBattery.on ? " on" : ""}`}
            aria-pressed={lowBattery.on}
            onClick={lowBattery.toggle}
            title="Show only low-energy chores. Turns off at midnight."
          >
            Low battery
          </button>
          <fieldset className="segmented">
            <legend className="sr-only">Show chores for</legend>
            {(["everyone", "mine"] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {f === "mine" ? "Mine" : "Everyone"}
              </button>
            ))}
          </fieldset>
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
      <div className="stack">
        <Card title="Tell Cody">
          <TellCody areas={data?.areas ?? []} />
        </Card>
        {groups.map(({ area, chores }) => (
          <Card
            key={area?.id ?? "none"}
            title={area?.name ?? "No area"}
            aside={area && <OwnerPicker area={area} />}
          >
            {area && <HealthMeter area={area} />}
            {chores.length === 0 ? (
              <Empty>{emptyText(filter, lowBattery.on)}</Empty>
            ) : (
              <ul className="rows">
                {chores.map((chore) => (
                  <ChoreRow key={chore.id} chore={chore} />
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>

      <div className="grid two">
        <Card title="Add a chore">
          <AddChore areas={data?.areas ?? []} />
        </Card>
        <Card title="Add an area">
          <AddArea />
        </Card>
      </div>
    </Page>
  );
}

function emptyText(filter: Filter, lowBattery: boolean): string {
  if (lowBattery) {
    return filter === "mine"
      ? "Nothing of yours with low energy here."
      : "No low-energy chores here.";
  }
  return filter === "mine" ? "Nothing of yours here." : "No chores in this area yet.";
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

function AddChore({ areas }: { areas: Area[] }) {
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
    if (ok) {
      setTitle("");
      setFirstStep("");
    }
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
