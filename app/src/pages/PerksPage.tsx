// Spend points on family perks (issue 102).
//
// The store works on trust. Cody records the purchase and tells the family.
// People handle the perk. Anyone can add, edit or retire a perk, and every
// change, a purchase included, can be undone from the History page.
//
// A bought perk is owned until its owner uses it (issue 174). Using it tells
// the family it's time to honor it.
//
// Offers (issue 138) are on sale only for a day, a week or a month. Cody can
// propose a set, and Past perks puts an old one on sale again by hand.

import { type FormEvent, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import {
  EFFORT_POINTS,
  ON_TIME_POINTS,
  POINTS_CAP,
  RESCUE_MAX,
  SIZE_MAX,
  SIZE_MAX_TYPED,
  SIZE_STEP_MINUTES,
  TAG_POINTS_MAX,
  TOGETHER_POINTS,
  WELCOME_BACK_POINTS,
} from "../../shared/points.ts";
import type { Perk, Points, Purchase } from "../../shared/types.ts";
import { AskCodyForPerks } from "../components/AskCodyForPerks.tsx";
import { OwnedPerks } from "../components/OwnedPerks.tsx";
import { PastPerks } from "../components/PastPerks.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { useTags } from "../components/Tags.tsx";
import { Card, Empty, ErrorNote, Page } from "../components/ui.tsx";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { SmallPrint } from "../themes/SmallPrint.tsx";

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

type Open = "ask" | "add" | "past" | null;

export function PerksPage() {
  const { me } = useSession();
  const { data, error } = useLoad(async () => {
    const [perks, mine] = await Promise.all([api<Perk[]>("/perks"), api<Points>("/points")]);
    return { perks, mine };
  });
  const [bought, setBought] = useState<Purchase | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const balance = data?.mine.balances.find((b) => b.userId === me.id)?.points ?? 0;
  const close = () => setOpen(null);

  return (
    <Page
      title="Perks"
      intro="Spend points on something the family agreed on. The perk is yours until you use it. Cody tells everyone when you do."
      actions={
        <div className="chores-actions">
          <button type="button" className="secondary" onClick={() => setOpen("past")}>
            Past perks
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => setOpen("ask")}
            aria-label="Ask Cody for perks"
          >
            Ask Cody
          </button>
          <button type="button" className="secondary" onClick={() => setOpen("add")}>
            Add a perk
          </button>
        </div>
      }
    >
      <ErrorNote error={error} />
      <div className="stack">
        <Card title="Your points">
          <p className="balance">
            {data ? balance : "–"} <small>points</small>
          </p>
          {bought && (
            <p className="bought" role="status">
              You bought "{bought.perkTitle}" for {points(bought.price)}. It waits under Your perks
              until you use it. A mistake? Undo it on the History page.
            </p>
          )}
        </Card>
        <Card title="Your perks">
          <OwnedPerks />
        </Card>
        <Card title="Perks">
          {data && data.perks.length === 0 && <SmallPrint name="perks" />}
          {data && data.perks.length === 0 && (
            <Empty>No perks on sale. Add one, or ask Cody for a few.</Empty>
          )}
          <ul className="rows">
            {data?.perks.map((perk) => (
              <PerkRow key={perk.id} perk={perk} balance={balance} onBought={setBought} />
            ))}
          </ul>
        </Card>
        <HowPointsWork />
      </div>

      {open === "ask" && (
        <Sheet title="Ask Cody for perks" onClose={close}>
          <AskCodyForPerks />
        </Sheet>
      )}
      {open === "add" && (
        <Sheet title="Add a perk" onClose={close}>
          <AddPerk onAdded={close} />
        </Sheet>
      )}
      {open === "past" && (
        <Sheet title="Past perks" onClose={close}>
          <PastPerks />
        </Sheet>
      )}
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
            <span className="perk-title">
              {perk.title}
              {perk.ends && <span className="tag offer">{perk.ends}</span>}
            </span>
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

/**
 * The rules in plain words. A chore's receipt links here. The numbers come
 * from shared/points.ts, the same place the server reads them.
 */
function HowPointsWork() {
  const { hash } = useLocation();
  const section = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (hash === "#how-points") section.current?.scrollIntoView({ block: "start" });
  }, [hash]);
  const { data: tags } = useTags();
  const paying = (tags ?? []).filter((t) => t.points > 0);
  const rows: Array<[string, string, string]> = [
    [
      "Effort",
      `Low ${EFFORT_POINTS.low}, medium ${EFFORT_POINTS.medium}, high ${EFFORT_POINTS.high}`,
      "Everyone",
    ],
    [
      "Size",
      `+1 for every ${SIZE_STEP_MINUTES} minutes it usually takes, up to +${SIZE_MAX}. A typed guess counts for +${SIZE_MAX_TYPED} at most, until Cody learns the real time.`,
      "Everyone",
    ],
    [
      "On time",
      `+${ON_TIME_POINTS} when done on or before the day it falls due`,
      "The person it belongs to",
    ],
    [
      "Rescue",
      `+1 for each day it waited past due, up to +${RESCUE_MAX}`,
      "Anyone except the person it belongs to",
    ],
    [
      "Together",
      `+${TOGETHER_POINTS} when done in a joined session`,
      "Each person who finishes a chore in it",
    ],
    [
      "Tags",
      `${paying.length > 0 ? `${paying.map((t) => `${t.name} +${t.points}`).join(", ")}. ` : ""}All the tags on a chore add at most +${TAG_POINTS_MAX}`,
      "Everyone",
    ],
    [
      "Welcome back",
      `+${WELCOME_BACK_POINTS} on your first chore after 3 or more quiet days`,
      "The person doing it",
    ],
  ];
  return (
    <div id="how-points" ref={section}>
      <Card title="How points work">
        <p className="muted">
          Tap the points on any chore to see its receipt. The lines add up, to at most {POINTS_CAP}.
        </p>
        <table className="how-points">
          <thead>
            <tr>
              <th scope="col">Line</th>
              <th scope="col">Points</th>
              <th scope="col">Who gets it</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([line, amount, who]) => (
              <tr key={line}>
                <th scope="row">{line}</th>
                <td>{amount}</td>
                <td>{who}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">
          A chore pays once each time it comes round: once a day, once a week from Monday to Sunday,
          once every few days, or once for a task. Leaving your own chore never earns you more. A
          chore nobody owns pays the rescue to anyone. To change what each tag adds, tap Change the
          tags on the List page. Points already earned stay.
        </p>
      </Card>
    </div>
  );
}

/** A standing perk, on sale until someone retires it. */
function AddPerk({ onAdded }: { onAdded: () => void }) {
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const { error, busy, run } = useRun();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ok = await run(() => send("POST", "/perks", { title, price: Number(price) }));
    if (ok) onAdded();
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
