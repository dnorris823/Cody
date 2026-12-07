// Spend points on family perks (issue 102).
//
// The store works on trust. Cody records the purchase and tells the family.
// People handle the perk. Anyone can add, edit or retire a perk, and every
// change, a purchase included, can be undone from the History page.

import { type FormEvent, useState } from "react";
import type { Perk, Points, Purchase } from "../../shared/types.ts";
import { Card, Empty, ErrorNote, Page } from "../components/ui.tsx";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";

const points = (n: number) => (n === 1 ? "1 point" : `${n} points`);

function useRun() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run<T>(action: () => Promise<T>): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      notifyChanged();
      return result;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { error, busy, run };
}

export function PerksPage() {
  const { me } = useSession();
  const { data, error } = useLoad(async () => {
    const [perks, mine] = await Promise.all([api<Perk[]>("/perks"), api<Points>("/points")]);
    return { perks, mine };
  });
  const [bought, setBought] = useState<Purchase | null>(null);
  const balance = data?.mine.balances.find((b) => b.userId === me.id)?.points ?? 0;

  return (
    <Page
      title="Perks"
      intro="Spend points on something the family agreed on. Cody records it and tells everyone. You handle the perk."
    >
      <ErrorNote error={error} />
      <div className="grid two">
        <div className="stack">
          <Card title="Your points">
            <p className="balance">
              {data ? balance : "–"} <small>points</small>
            </p>
            {bought && (
              <p className="bought" role="status">
                You bought "{bought.perkTitle}" for {points(bought.price)}. A mistake? Undo it on
                the History page.
              </p>
            )}
          </Card>
          <Card title="Perks">
            {data && data.perks.length === 0 && (
              <Empty>No perks yet. Add one the family agrees is worth earning.</Empty>
            )}
            <ul className="rows">
              {data?.perks.map((perk) => (
                <PerkRow key={perk.id} perk={perk} balance={balance} onBought={setBought} />
              ))}
            </ul>
          </Card>
        </div>
        <Card title="Add a perk">
          <AddPerk />
        </Card>
      </div>
    </Page>
  );
}

function PerkRow({
  perk,
  balance,
  onBought,
}: {
  perk: Perk;
  balance: number;
  onBought: (purchase: Purchase) => void;
}) {
  const { error, busy, run } = useRun();
  // The editor's draft. Null while the editor is closed.
  const [draft, setDraft] = useState<{ title: string; price: string } | null>(null);
  const short = perk.price - balance;

  async function buy() {
    if (!window.confirm(`Spend ${points(perk.price)} on "${perk.title}"?`)) return;
    const purchase = await run(() => send<Purchase>("POST", `/perks/${perk.id}/buy`));
    if (purchase) onBought(purchase);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const body = { title: draft.title, price: Number(draft.price) };
    // Keep the editor open on an error, such as the never-store guard, so the text isn't lost.
    if (await run(() => send("PATCH", `/perks/${perk.id}`, body))) setDraft(null);
  }

  function retire() {
    if (window.confirm(`Retire "${perk.title}"? Past purchases stay in history.`)) {
      void run(() => send("DELETE", `/perks/${perk.id}`));
    }
  }

  return (
    <li className="perk">
      {draft ? (
        <form className="perk-edit" onSubmit={save}>
          <input
            id={`perk-title-${perk.id}`}
            aria-label="Perk"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
            required
            maxLength={200}
            // biome-ignore lint/a11y/noAutofocus: the person just tapped to edit this perk
            autoFocus
          />
          <input
            id={`perk-price-${perk.id}`}
            aria-label="Price in points"
            type="number"
            inputMode="numeric"
            min={1}
            max={10000}
            step={1}
            value={draft.price}
            onChange={(e) => setDraft({ ...draft, price: e.target.value })}
            required
          />
          <button type="submit" className="primary" disabled={busy}>
            Save
          </button>
          <button type="button" className="ghost small" onClick={() => setDraft(null)}>
            Cancel
          </button>
        </form>
      ) : (
        <>
          <div className="perk-main">
            <span className="perk-title">{perk.title}</span>
            <span className="perk-price">{points(perk.price)}</span>
          </div>
          <div className="perk-side">
            <button
              type="button"
              className="pill on"
              onClick={buy}
              disabled={busy || short > 0}
              aria-label={`Buy "${perk.title}" for ${points(perk.price)}`}
              title={short > 0 ? `${points(short)} to go` : undefined}
            >
              {short > 0 ? `${short} to go` : "Buy"}
            </button>
            <button
              type="button"
              className="ghost small"
              onClick={() => setDraft({ title: perk.title, price: String(perk.price) })}
              disabled={busy}
            >
              Edit
            </button>
            <button type="button" className="ghost small" onClick={retire} disabled={busy}>
              Retire
            </button>
          </div>
        </>
      )}
      {error && <span className="error small">{error}</span>}
    </li>
  );
}

function AddPerk() {
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const { error, busy, run } = useRun();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ok = await run(() => send("POST", "/perks", { title, price: Number(price) }));
    if (ok) {
      setTitle("");
      setPrice("");
    }
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>
        What
        <input
          id="perk-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Pick the movie"
          required
          maxLength={200}
        />
      </label>
      <label>
        Price in points
        <input
          id="perk-price"
          type="number"
          inputMode="numeric"
          min={1}
          max={10000}
          step={1}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="20"
          required
        />
      </label>
      <ErrorNote error={error} />
      <button type="submit" className="primary" disabled={busy}>
        Add perk
      </button>
    </form>
  );
}
