// Perks the signed-in person bought and hasn't used yet (issue 174). Using one
// tells the family it's time to honor it. A use can be undone from History.

import { useState } from "react";
import type { OwnedPerk } from "../../shared/types.ts";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { Empty, ErrorNote, timeAgo } from "./ui.tsx";

const points = (n: number) => (n === 1 ? "1 point" : `${n} points`);

export function OwnedPerks() {
  const { data, error } = useLoad(() => api<OwnedPerk[]>("/perks/owned"));
  return (
    <>
      <ErrorNote error={error} />
      {data && data.length === 0 && <Empty>Nothing to use. Perks you buy wait here.</Empty>}
      <ul className="rows">
        {data?.map((perk) => (
          <OwnedPerkRow key={perk.id} perk={perk} />
        ))}
      </ul>
    </>
  );
}

function OwnedPerkRow({ perk }: { perk: OwnedPerk }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function use() {
    if (!window.confirm(`Use "${perk.title}" now? Cody tells the family.`)) return;
    setBusy(true);
    setError(null);
    try {
      await send("POST", `/perks/owned/${perk.id}/use`);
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
          {points(perk.price)} · bought{" "}
          <time dateTime={perk.boughtAt}>{timeAgo(perk.boughtAt)}</time>
        </span>
      </div>
      <div className="perk-side">
        <button
          type="button"
          className="pill on"
          onClick={use}
          disabled={busy}
          aria-label={`Use "${perk.title}"`}
        >
          Use
        </button>
      </div>
      {error && <span className="error small">{error}</span>}
    </li>
  );
}
