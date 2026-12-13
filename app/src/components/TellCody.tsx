// Tell Cody your chores, tasks and areas, and it files them (issue 109).
//
// The person types one line or a paragraph. Cody proposes new areas and
// chores, and the person fixes anything wrong before confirming. Nothing saves
// before that. Cody flags anything that looks like an existing chore or area
// and never adds it. A chore can go in an area proposed in the same batch.

import { type FormEvent, useState } from "react";
import { datesFor } from "../../shared/choreDates.ts";
import { countChoresAndTasks, isTask } from "../../shared/tasks.ts";
import type {
  Area,
  AreaProposal,
  Chore,
  ChoreProposal,
  TellCodyProposals,
} from "../../shared/types.ts";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { HowOftenSelect } from "./HowOften.tsx";
import { CodyButton, CodyLegend, ErrorNote } from "./ui.tsx";
import { TaskDateFields, WhenFields } from "./WhenFields.tsx";

type AreaRow = AreaProposal & { key: number; keep: boolean };
/** `newAreaKey` points at an area row, for a chore in an area added in this batch. */
type ChoreRow = Omit<ChoreProposal, "newArea"> & {
  key: number;
  keep: boolean;
  newAreaKey: number | null;
};

const NEW = "new:";

/** "1 area, 3 chores and 1 task", "2 chores", or "1 area". */
export function countText(areas: number, chores: ReadonlyArray<Pick<Chore, "cadence">>): string {
  const rest = chores.length > 0 || areas === 0 ? countChoresAndTasks(chores) : "";
  if (areas === 0) return rest;
  const first = areas === 1 ? "1 area" : `${areas} areas`;
  if (rest === "") return first;
  return `${first}${rest.includes(" and ") ? "," : " and"} ${rest}`;
}

export function TellCody({ areas }: { areas: Area[] }) {
  const { data: state } = useLoad(() => api<{ enabled: boolean }>("/chores/tell"));
  const [text, setText] = useState("");
  const [areaRows, setAreaRows] = useState<AreaRow[]>([]);
  const [rows, setRows] = useState<ChoreRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const off = state?.enabled === false;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setAdded(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function propose(event: FormEvent) {
    event.preventDefault();
    return run(async () => {
      const proposals = await send<TellCodyProposals>("POST", "/chores/tell", { text });
      const newAreas = proposals.areas.map((a, key) => ({
        ...a,
        key,
        keep: a.duplicateOf === null,
      }));
      setAreaRows(newAreas);
      setRows(
        proposals.chores.map(({ newArea, ...p }, key) => ({
          ...p,
          key,
          keep: p.duplicateOf === null,
          newAreaKey: newAreas.find((a) => a.name === newArea)?.key ?? null,
        })),
      );
    });
  }

  const keptAreas = areaRows.filter((a) => a.keep && a.duplicateOf === null);
  const chosen = (rows ?? []).filter((r) => r.keep && r.duplicateOf === null);
  /** The new area a chore goes in, if that area is still being added. */
  const newAreaOf = (row: ChoreRow) => keptAreas.find((a) => a.key === row.newAreaKey);

  function confirm(event: FormEvent) {
    event.preventDefault();
    return run(async () => {
      await send("POST", "/chores/tell/confirm", {
        areas: keptAreas.map(({ name, ownerId }) => ({ name, ownerId })),
        chores: chosen.map((row) => {
          const newArea = newAreaOf(row);
          return {
            title: row.title,
            areaId: newArea ? null : row.areaId,
            newArea: newArea?.name ?? null,
            assigneeId: row.assigneeId,
            cadence: row.cadence,
            everyDays: row.everyDays,
            weekday: row.weekday,
            startsOn: row.startsOn,
            endsOn: row.endsOn,
            seasonFrom: row.seasonFrom,
            seasonTo: row.seasonTo,
            dueOn: row.dueOn,
            flexible: !isTask(row) && row.flexible,
          };
        }),
      });
      notifyChanged();
      setAdded(`Added ${countText(keptAreas.length, chosen)}.`);
      setRows(null);
      setAreaRows([]);
      setText("");
    });
  }

  const changeChore = (key: number, patch: Partial<ChoreRow>) =>
    setRows((current) => (current ?? []).map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const changeArea = (key: number, patch: Partial<AreaRow>) =>
    setAreaRows((current) => current.map((a) => (a.key === key ? { ...a, ...patch } : a)));

  if (rows) {
    const nothing = rows.length === 0 && areaRows.length === 0;
    return (
      <form className="form" onSubmit={confirm}>
        {nothing && <p className="muted">Cody didn't find any chores, tasks or areas in that.</p>}
        {areaRows.length > 0 && (
          <>
            <h3 className="sheet-subhead">New areas</h3>
            <ul className="rows">
              {areaRows.map((row) => (
                <AreaProposalRow key={row.key} row={row} change={changeArea} />
              ))}
            </ul>
          </>
        )}
        {rows.length > 0 && (
          <>
            {areaRows.length > 0 && <h3 className="sheet-subhead">Chores and tasks</h3>}
            <ul className="rows">
              {rows.map((row) => (
                <ProposalRow
                  key={row.key}
                  row={row}
                  areas={areas}
                  newAreas={keptAreas}
                  inNewArea={newAreaOf(row) !== undefined}
                  change={changeChore}
                />
              ))}
            </ul>
          </>
        )}
        <ErrorNote error={error} />
        <div className="button-row">
          <button
            type="submit"
            className="primary"
            disabled={busy || keptAreas.length + chosen.length === 0}
          >
            Add {countText(keptAreas.length, chosen)}
          </button>
          <button
            type="button"
            className="ghost"
            disabled={busy}
            onClick={() => {
              setRows(null);
              setAreaRows([]);
            }}
          >
            Back
          </button>
        </div>
      </form>
    );
  }

  const proposeLabel = busy ? "Cody is reading…" : "Sort it out";
  return (
    <form className="form" onSubmit={propose}>
      {off && (
        <p className="muted">
          Tell Cody isn't set up on this server yet. It needs an Anthropic API key in its{" "}
          <code>.env</code>.
        </p>
      )}
      <label>
        <span className="sr-only">Chores, tasks or areas to add</span>
        <textarea
          id="tell-cody"
          className="tell-cody-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={4000}
          required
          disabled={off}
          placeholder="We need a garage area. Sweep it every week, and someone should clean the oven."
        />
      </label>
      <ErrorNote error={error} />
      {added !== null && (
        <p className="muted" role="status">
          {added}
        </p>
      )}
      <div className="button-row">
        <CodyButton type="submit" label={proposeLabel} disabled={busy || off}>
          {proposeLabel}
        </CodyButton>
      </div>
      <CodyLegend />
    </form>
  );
}

function AreaProposalRow({
  row,
  change,
}: {
  row: AreaRow;
  change: (key: number, patch: Partial<AreaRow>) => void;
}) {
  const { users } = useSession();
  const id = `area-proposal-${row.key}`;

  if (row.duplicateOf) {
    return (
      <li className="chore proposal">
        <input
          type="checkbox"
          className="proposal-keep"
          checked={false}
          disabled
          aria-label={`Add ${row.name}`}
        />
        <div className="chore-main">
          <span className="chore-title">{row.name}</span>
          <span className="muted small">
            "{row.duplicateOf.name}" is already an area, so Cody won't add it.
          </span>
        </div>
      </li>
    );
  }

  return (
    <li className="chore proposal">
      <input
        id={`${id}-keep`}
        type="checkbox"
        className="proposal-keep"
        checked={row.keep}
        onChange={(e) => change(row.key, { keep: e.target.checked })}
        aria-label={`Add ${row.name}`}
      />
      <div className="chore-main">
        <label>
          <span className="sr-only">Area name</span>
          <input
            id={`${id}-name`}
            value={row.name}
            onChange={(e) => change(row.key, { name: e.target.value })}
            required={row.keep}
            maxLength={200}
          />
        </label>
        <div className="row">
          <label>
            Owner
            <select
              id={`${id}-owner`}
              value={row.ownerId ?? ""}
              onChange={(e) =>
                change(row.key, { ownerId: e.target.value === "" ? null : Number(e.target.value) })
              }
            >
              <option value="">No owner</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </li>
  );
}

function ProposalRow({
  row,
  areas,
  newAreas,
  inNewArea,
  change,
}: {
  row: ChoreRow;
  areas: Area[];
  newAreas: AreaRow[];
  inNewArea: boolean;
  change: (key: number, patch: Partial<ChoreRow>) => void;
}) {
  const { users } = useSession();
  const id = `proposal-${row.key}`;

  if (row.duplicateOf) {
    return (
      <li className="chore proposal">
        <input
          type="checkbox"
          className="proposal-keep"
          checked={false}
          disabled
          aria-label={`Add ${row.title}`}
        />
        <div className="chore-main">
          <span className="chore-title">{row.title}</span>
          <span className="muted small">
            Looks like "{row.duplicateOf.title}", so Cody won't add it.
          </span>
        </div>
      </li>
    );
  }

  // A chore whose new area was unticked shows, and saves, with no area.
  const areaValue = inNewArea ? `${NEW}${row.newAreaKey}` : String(row.areaId ?? "");

  function pickArea(value: string) {
    if (value.startsWith(NEW)) {
      change(row.key, { areaId: null, newAreaKey: Number(value.slice(NEW.length)) });
    } else {
      change(row.key, { areaId: value === "" ? null : Number(value), newAreaKey: null });
    }
  }

  return (
    <li className="chore proposal">
      <input
        id={`${id}-keep`}
        type="checkbox"
        className="proposal-keep"
        checked={row.keep}
        onChange={(e) => change(row.key, { keep: e.target.checked })}
        aria-label={`Add ${row.title}`}
      />
      <div className="chore-main">
        <label>
          <span className="sr-only">What</span>
          <input
            id={`${id}-title`}
            value={row.title}
            onChange={(e) => change(row.key, { title: e.target.value })}
            required={row.keep}
            maxLength={200}
          />
        </label>
        <div className="row">
          <label>
            Area
            <select id={`${id}-area`} value={areaValue} onChange={(e) => pickArea(e.target.value)}>
              <option value="">No area</option>
              {newAreas.map((a) => (
                <option key={`new-${a.key}`} value={`${NEW}${a.key}`}>
                  {a.name} (new)
                </option>
              ))}
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor={`${id}-cadence`}>
            How often
            <HowOftenSelect
              id={`${id}-cadence`}
              value={row}
              onChange={(value) =>
                change(row.key, {
                  ...value,
                  // A chore and a task have different dates. Keep what fits both.
                  ...datesFor(value.cadence, row),
                  note: null,
                })
              }
            />
          </label>
          <label>
            Who
            <select
              id={`${id}-who`}
              value={row.assigneeId ?? ""}
              onChange={(e) =>
                change(row.key, {
                  assigneeId: e.target.value === "" ? null : Number(e.target.value),
                })
              }
            >
              <option value="">Area owner</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {isTask(row) ? (
          <TaskDateFields
            id={id}
            value={row}
            onChange={(dates) => change(row.key, { ...dates, note: null })}
          />
        ) : (
          <WhenFields
            id={id}
            value={row}
            required={row.keep}
            onChange={(dates) => change(row.key, { ...dates, note: null })}
          />
        )}
        {row.note && <span className="muted small">{row.note}</span>}
      </div>
    </li>
  );
}
