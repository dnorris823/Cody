// Ask Cody for perks (issue 138).
//
// The person picks a window and may type an idea. Cody proposes a set that
// mixes perks from the library with new ones. The person unticks, renames or
// reprices any of them, then confirms. Nothing saves before that.

import { type FormEvent, useState } from "react";
import type { PerkProposal, PerkProposals, PerkSpan } from "../../shared/types.ts";
import { api, notifyChanged, send } from "../lib/api.ts";
import { openChat, useCodyButtons } from "../lib/openChat.ts";
import { useLoad } from "../lib/useLoad.ts";
import { TalkLink } from "./TalkLink.tsx";
import { CodyButton, CodyLegend, ErrorNote } from "./ui.tsx";

export const SPAN_LABEL: Record<PerkSpan, string> = {
  day: "Today",
  week: "This week",
  month: "This month",
};

type Row = Omit<PerkProposal, "price"> & { key: number; keep: boolean; price: number | string };

const perksText = (n: number) => (n === 1 ? "1 perk" : `${n} perks`);

export function AskCodyForPerks({ onLeave }: { onLeave: () => void }) {
  const where = useCodyButtons();
  const { data: state } = useLoad(() => api<{ enabled: boolean }>("/perks/suggest"));
  const [span, setSpan] = useState<PerkSpan>("week");
  const [ideas, setIdeas] = useState("");
  const [proposals, setProposals] = useState<{ ends: string; rows: Row[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const off = state?.enabled === false;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function suggest(event: FormEvent) {
    event.preventDefault();
    if (where === "chat") {
      onLeave();
      const wish = ideas.trim() ? ` ${ideas.trim()}` : "";
      openChat({ text: `Suggest perks for ${SPAN_LABEL[span].toLowerCase()}.${wish}`, send: true });
      return;
    }
    return run(async () => {
      const result = await send<PerkProposals>("POST", "/perks/suggest", { span, ideas });
      setProposals({
        ends: result.ends,
        rows: result.perks.map((p, key) => ({ ...p, key, keep: true })),
      });
    });
  }

  const chosen = proposals?.rows.filter((r) => r.keep) ?? [];

  function confirm(event: FormEvent) {
    event.preventDefault();
    return run(async () => {
      const result = await send<{ perks: unknown[]; ends: string }>("POST", "/perks/offers", {
        span,
        fromCody: true,
        items: chosen.map((row) => ({
          perkId: row.reuseOf?.id ?? null,
          title: row.title,
          price: Number(row.price),
        })),
      });
      notifyChanged();
      setSaved(`Put ${perksText(result.perks.length)} on sale. ${result.ends}.`);
      setProposals(null);
      setIdeas("");
    });
  }

  const change = (key: number, patch: Partial<Row>) =>
    setProposals((current) =>
      current
        ? { ...current, rows: current.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) }
        : current,
    );

  if (proposals) {
    return (
      <form className="form" onSubmit={confirm}>
        {proposals.rows.length === 0 ? (
          <p className="muted">Cody didn't come up with any perks. Go back and try an idea.</p>
        ) : (
          <p className="muted small">
            On sale {SPAN_LABEL[span].toLowerCase()}. {proposals.ends}.
          </p>
        )}
        <ul className="rows">
          {proposals.rows.map((row) => (
            <ProposalRow key={row.key} row={row} change={change} />
          ))}
        </ul>
        <ErrorNote error={error} />
        <div className="button-row">
          <button type="submit" className="primary" disabled={busy || chosen.length === 0}>
            Put {perksText(chosen.length)} on sale
          </button>
          <button
            type="button"
            className="ghost"
            disabled={busy}
            onClick={() => setProposals(null)}
          >
            Back
          </button>
        </div>
        <TalkLink
          text={`About these perks, ${proposals.rows.map((r) => r.title).join(", ")}: `}
          onOpen={onLeave}
        />
      </form>
    );
  }

  const suggestLabel = busy ? "Cody is thinking…" : "Suggest";
  return (
    <form className="form" onSubmit={suggest}>
      {off && (
        <p className="muted">
          Asking Cody isn't set up on this server yet. It needs an Anthropic API key in its{" "}
          <code>.env</code>.
        </p>
      )}
      <div className="field">
        <span id="perk-span-label">For</span>
        <fieldset className="segmented" aria-labelledby="perk-span-label">
          {(["day", "week", "month"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={span === s} onClick={() => setSpan(s)}>
              {SPAN_LABEL[s]}
            </button>
          ))}
        </fieldset>
      </div>
      <label>
        Ideas (optional)
        <textarea
          id="perk-ideas"
          className="tell-cody-text"
          value={ideas}
          onChange={(e) => setIdeas(e.target.value)}
          rows={2}
          maxLength={1000}
          disabled={off}
          placeholder="Something outdoors, or cheap ones, it's a tight month"
        />
      </label>
      <ErrorNote error={error} />
      {saved !== null && (
        <p className="muted" role="status">
          {saved}
        </p>
      )}
      <div className="button-row">
        <CodyButton type="submit" label={suggestLabel} disabled={busy || off}>
          {suggestLabel}
        </CodyButton>
      </div>
      <CodyLegend />
    </form>
  );
}

function ProposalRow({
  row,
  change,
}: {
  row: Row;
  change: (key: number, patch: Partial<Row>) => void;
}) {
  const id = `perk-proposal-${row.key}`;
  return (
    <li className="perk proposal">
      <input
        id={`${id}-keep`}
        type="checkbox"
        className="proposal-keep"
        checked={row.keep}
        onChange={(e) => change(row.key, { keep: e.target.checked })}
        aria-label={`Put ${row.title} on sale`}
      />
      <div className="perk-edit">
        <input
          id={`${id}-title`}
          aria-label="Perk"
          value={row.title}
          onChange={(e) => change(row.key, { title: e.target.value })}
          required={row.keep}
          maxLength={200}
        />
        <input
          id={`${id}-price`}
          aria-label="Price in points"
          type="number"
          inputMode="numeric"
          min={1}
          max={10000}
          step={1}
          value={row.price}
          onChange={(e) => change(row.key, { price: e.target.value })}
          required={row.keep}
        />
        <span className={row.reuseOf ? "tag" : "tag new"}>{row.reuseOf ? "Reused" : "New"}</span>
      </div>
    </li>
  );
}
