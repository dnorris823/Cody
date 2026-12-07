// Past perks (issue 138): the library, with how often each perk was bought.
// A person can put any past offer on sale again by hand, without Cody.

import { useState } from "react";
import { type LibraryPerk, PERK_SPANS, type PerkSpan } from "../../shared/types.ts";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { SPAN_LABEL } from "./AskCodyForPerks.tsx";
import { Empty, ErrorNote } from "./ui.tsx";

const points = (n: number) => (n === 1 ? "1 point" : `${n} points`);
const bought = (n: number) =>
  n === 0 ? "Never bought" : n === 1 ? "Bought once" : `Bought ${n} times`;

function status(perk: LibraryPerk): string {
  if (perk.standing) return "Always on sale";
  if (perk.onSale) return "On sale now";
  if (!perk.lastOfferedOn) return "Not offered yet";
  const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `Last on sale ${day.format(new Date(`${perk.lastOfferedOn}T12:00:00Z`))}`;
}

export function PastPerks() {
  const { data, error } = useLoad(() => api<LibraryPerk[]>("/perks/library"));
  return (
    <>
      <ErrorNote error={error} />
      {data && data.length === 0 && <Empty>No perks yet. Add one, or ask Cody for a few.</Empty>}
      <ul className="rows">
        {data?.map((perk) => (
          <PastPerkRow key={perk.id} perk={perk} />
        ))}
      </ul>
    </>
  );
}

function PastPerkRow({ perk }: { perk: LibraryPerk }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function offer(span: PerkSpan) {
    setBusy(true);
    setError(null);
    try {
      await send("POST", `/perks/${perk.id}/offer`, { span });
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="perk">
      <div className="perk-main">
        <span className="perk-title">{perk.title}</span>
        <span className="perk-price">
          {points(perk.price)} · {bought(perk.timesBought)} · {status(perk)}
        </span>
      </div>
      {!perk.standing && (
        <fieldset className="perk-side offer-again" aria-label={`Offer "${perk.title}" again`}>
          <span className="muted small">Offer again</span>
          {PERK_SPANS.map((span) => (
            <button
              key={span}
              type="button"
              className="ghost small"
              onClick={() => offer(span)}
              disabled={busy}
            >
              {SPAN_LABEL[span]}
            </button>
          ))}
        </fieldset>
      )}
      {error && <span className="error small">{error}</span>}
    </li>
  );
}
