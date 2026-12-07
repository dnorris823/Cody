// Tell Cody your chores, and it files them (issue 109).
//
// The person types one line or a paragraph. Cody proposes chores, and the
// person fixes anything wrong before confirming. Nothing saves before that.
// Cody flags anything that looks like an existing chore and never adds it.

import { type FormEvent, useState } from "react";
import type { Area, Cadence, ChoreProposal } from "../../shared/types.ts";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { ErrorNote } from "./ui.tsx";

type Row = ChoreProposal & { key: number; keep: boolean };

export function TellCody({ areas }: { areas: Area[] }) {
  const { data: state } = useLoad(() => api<{ enabled: boolean }>("/chores/tell"));
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<number | null>(null);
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
      const { proposals } = await send<{ proposals: ChoreProposal[] }>("POST", "/chores/tell", {
        text,
      });
      setRows(proposals.map((p, key) => ({ ...p, key, keep: p.duplicateOf === null })));
    });
  }

  const chosen = (rows ?? []).filter((r) => r.keep && r.duplicateOf === null);

  function confirm(event: FormEvent) {
    event.preventDefault();
    return run(async () => {
      await send("POST", "/chores/tell/confirm", {
        chores: chosen.map(({ title, areaId, assigneeId, cadence }) => ({
          title,
          areaId,
          assigneeId,
          cadence,
        })),
      });
      notifyChanged();
      setAdded(chosen.length);
      setRows(null);
      setText("");
    });
  }

  const change = (key: number, patch: Partial<Row>) =>
    setRows((current) => (current ?? []).map((r) => (r.key === key ? { ...r, ...patch } : r)));

  if (rows) {
    return (
      <form className="form" onSubmit={confirm}>
        {rows.length === 0 ? (
          <p className="muted">Cody didn't find any chores in that.</p>
        ) : (
          <ul className="rows">
            {rows.map((row) => (
              <ProposalRow key={row.key} row={row} areas={areas} change={change} />
            ))}
          </ul>
        )}
        <ErrorNote error={error} />
        <div className="button-row">
          <button type="submit" className="primary" disabled={busy || chosen.length === 0}>
            {chosen.length === 1 ? "Add 1 chore" : `Add ${chosen.length} chores`}
          </button>
          <button type="button" className="ghost" disabled={busy} onClick={() => setRows(null)}>
            Back
          </button>
        </div>
      </form>
    );
  }

  return (
    <form className="form" onSubmit={propose}>
      {off && (
        <p className="muted">
          Tell Cody isn't set up on this server yet. It needs an Anthropic API key in its{" "}
          <code>.env</code>.
        </p>
      )}
      <label>
        <span className="sr-only">Chores to add</span>
        <textarea
          id="tell-cody"
          className="tell-cody-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={4000}
          required
          disabled={off}
          placeholder="The oven needs cleaning, and Sam should mow the lawn every week."
        />
      </label>
      <ErrorNote error={error} />
      {added !== null && (
        <p className="muted" role="status">
          {added === 1 ? "Added 1 chore." : `Added ${added} chores.`}
        </p>
      )}
      <div className="button-row">
        <button type="submit" className="primary" disabled={busy || off}>
          {busy ? "Cody is reading…" : "Sort it out"}
        </button>
      </div>
    </form>
  );
}

function ProposalRow({
  row,
  areas,
  change,
}: {
  row: Row;
  areas: Area[];
  change: (key: number, patch: Partial<Row>) => void;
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
            <select
              id={`${id}-area`}
              value={row.areaId ?? ""}
              onChange={(e) =>
                change(row.key, { areaId: e.target.value === "" ? null : Number(e.target.value) })
              }
            >
              <option value="">No area</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            How often
            <select
              id={`${id}-cadence`}
              value={row.cadence}
              onChange={(e) => change(row.key, { cadence: e.target.value as Cadence })}
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="once">Once</option>
            </select>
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
      </div>
    </li>
  );
}
