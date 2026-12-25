// One chore on a screen of its own, so nobody has to choose from a list
// before they start. It goes through tonight's list in Cody's order, and then what can
// wait. "Your time tonight" opens it, and so does Start on a chore's notification.

import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { formatDuration } from "../../shared/bestTime.ts";
import { diceButton, rollDice, rollsAfter } from "../../shared/choreDice.ts";
import { estimateLabel } from "../../shared/estimate.ts";
import type { ChorePicker } from "../../shared/pickChore.ts";
import type { Chore, Tonight } from "../../shared/types.ts";
import { Icon } from "../components/Icon.tsx";
import { PointsChip } from "../components/PointsChip.tsx";
import { Stopwatch } from "../components/Stopwatch.tsx";
import { TagChip } from "../components/Tags.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { markDone } from "../components/WelcomeBack.tsx";
import { WhenTags } from "../components/WhenFields.tsx";
import { api, notifyChanged } from "../lib/api.ts";
import { lowBatteryChores, useLowBattery } from "../lib/lowBattery.ts";
import { useSession } from "../lib/session.tsx";
import { useMyBests, useOpenSessions } from "../lib/sessions.ts";
import { useLoad } from "../lib/useLoad.ts";
import { Rest } from "../themes/Rest.tsx";
import { SmallPrint } from "../themes/SmallPrint.tsx";
import { useStage } from "../themes/stage.ts";

/** How long "Done" shows before "One more?". */
const PAUSE_MS = 1200;
/** A new best stays up longer, so there is time to read it. */
const NEW_BEST_PAUSE_MS = 3000;
/** How long the kind line shows before the view closes. */
const GOODBYE_MS = 2500;
/** How long the dice roll before they show the chore. */
const ROLL_MS = 600;

type Phase = "chore" | "pause" | "more" | "enough";

export const OPENED = { openedJustOne: true };

/** A link that opens the view. Closing it then steps back to where it opened. */
export function JustOneLink() {
  return (
    <Link className="primary just-one" to="/one" state={OPENED}>
      Just one
    </Link>
  );
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function kindLine(count: number): string {
  if (count === 1) return "One chore done. That counts.";
  return `${count} chores done. That's plenty for now.`;
}

/** The first one that nobody skipped. They come in Cody's order already. */
const pick: ChorePicker = (left, skip) => left.find((c) => !skip.has(c.id)) ?? null;

export function JustOnePage() {
  const { me } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const { data, error: loadError } = useLoad(async () => {
    const [evening, chores] = await Promise.all([
      api<Tonight>("/tonight"),
      api<Chore[]>("/chores"),
    ]);
    return { evening, chores };
  });
  const lowBattery = useLowBattery();
  const { data: sessions } = useOpenSessions();
  const { data: bests } = useMyBests();

  const [phase, setPhase] = useState<Phase>("chore");
  // Start on a chore notification opens /one?chore=12, so that chore comes first.
  const [namedId] = useState<number | null>(
    () => Number(new URLSearchParams(location.search).get("chore")) || null,
  );
  const [currentId, setCurrentId] = useState<number | null>(namedId);
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
  const [doneIds, setDoneIds] = useState<ReadonlySet<number>>(new Set());
  const [lastDone, setLastDone] = useState<Chore | null>(null);
  const [newBestMs, setNewBestMs] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  // Dice rolls for the chore on screen. Back to 0 once a chore is done.
  const [rolls, setRolls] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tonight's list, then what can wait. A chore just marked done stays out even before the
  // reload lands. One that a notification opened comes first, wherever it is.
  const inOrder = [
    ...(data?.evening.list.filter((t) => t.done === null) ?? []),
    ...(data?.evening.rest ?? []),
  ].map((t) => t.choreId);
  const named = data?.chores.find(
    (c) => c.id === namedId && c.due && c.effectiveAssigneeId === me.id,
  );
  const queue = [...new Set([...(named ? [named.id] : []), ...inOrder])].flatMap(
    (id) => data?.chores.find((c) => c.id === id) ?? [],
  );
  const left = lowBatteryChores(queue, lowBattery.on).filter((c) => !doneIds.has(c.id));
  // Keep showing the same chore while it is still due. Once every chore has
  // been skipped, start again from the top.
  const current =
    left.find((c) => c.id === currentId) ?? pick(left, skipped) ?? pick(left, new Set());

  useEffect(() => {
    if (current && current.id !== currentId) setCurrentId(current.id);
  }, [current, currentId]);
  const onStage = phase === "pause" ? lastDone : current;
  useStage(onStage?.areaId ?? null, onStage?.id ?? null);

  const close = () => {
    // Opened from a button: step back, so the back button and close agree.
    // Opened from a link or a reload: there is nothing to step back to.
    if ((location.state as typeof OPENED | null)?.openedJustOne) navigate(-1);
    else navigate("/", { replace: true });
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Escape in the points receipt closes the receipt, not the page.
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (phase === "pause") {
      const pause = newBestMs === null ? PAUSE_MS : NEW_BEST_PAUSE_MS;
      const timer = setTimeout(() => setPhase("more"), pause);
      return () => clearTimeout(timer);
    }
    if (phase === "enough") {
      const timer = setTimeout(() => closeRef.current(), GOODBYE_MS);
      return () => clearTimeout(timer);
    }
  }, [phase, newBestMs]);

  useEffect(() => {
    if (!rolling) return;
    const timer = setTimeout(() => setRolling(false), ROLL_MS);
    return () => clearTimeout(timer);
  }, [rolling]);

  async function done(chore: Chore) {
    setBusy(true);
    setError(null);
    try {
      const result = await markDone(chore.id);
      setDoneIds((ids) => new Set(ids).add(chore.id));
      setLastDone(chore);
      setNewBestMs(result.newBestMs);
      setCurrentId(null);
      setRolls((r) => rollsAfter(r, "done"));
      setPhase("pause");
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function notThisOne(chore: Chore) {
    let next = new Set(skipped).add(chore.id);
    // Every chore skipped: go round again, starting with any but this one.
    if (pick(left, next) === null) next = new Set([chore.id]);
    setSkipped(next);
    setError(null);
    setCurrentId(pick(left, next)?.id ?? null);
  }

  function roll(chore: Chore) {
    // The first roll may land on the chore already showing. A reroll never does.
    const skip = new Set(rolls === 0 ? [] : [chore.id]);
    const picked = rollDice(Math.random, Date.now())(left, skip);
    if (picked === null) return;
    setRolls((r) => rollsAfter(r, "roll"));
    setError(null);
    setCurrentId(picked.id);
    if (!prefersReducedMotion()) setRolling(true);
  }

  let body: ReactNode;
  let actions: ReactNode = null;
  const closeButton = (
    <button type="button" className="quiet" onClick={close}>
      Close
    </button>
  );

  if (data === undefined) {
    body = loadError ? null : <p className="muted">Finding one…</p>;
  } else if (phase === "pause" && lastDone) {
    body = (
      <div className="one-card" key="pause">
        <SmallPrint name="one" />
        <p className="one-done">
          <Icon name="chores" size={28} /> Done
        </p>
        <h1 className="one-title">{lastDone.title}</h1>
        {newBestMs !== null && <p className="one-best">New best: {formatDuration(newBestMs)}</p>}
      </div>
    );
  } else if (phase === "enough") {
    body = (
      <div className="one-card" key="enough">
        <h1 className="one-title">{kindLine(doneIds.size)}</h1>
      </div>
    );
  } else if (current === null) {
    body = (
      <div className="one-card" key="empty">
        <Rest />
        <h1 className="one-title">
          {doneIds.size > 0
            ? "That was the last one on your list."
            : lowBattery.on
              ? "Nothing low-energy on your list."
              : "Nothing on your list."}
        </h1>
        <p className="muted">{doneIds.size > 0 ? kindLine(doneIds.size) : "Enjoy the couch."}</p>
      </div>
    );
    actions = closeButton;
  } else if (phase === "more") {
    body = (
      <div className="one-card" key="more">
        <h1 className="one-title">One more?</h1>
      </div>
    );
    actions = (
      <>
        <button type="button" className="primary" onClick={() => setPhase("chore")}>
          Yes
        </button>
        <button type="button" className="quiet" onClick={() => setPhase("enough")}>
          That's enough
        </button>
      </>
    );
  } else {
    const running = sessions?.find((s) => s.userId === me.id && s.choreId === current.id);
    const best = bests?.find((b) => b.choreId === current.id);
    const estimate = estimateLabel(current);
    body = (
      <div className="one-card" key={current.id}>
        <SmallPrint name="one" />
        <p className="one-tags">
          {current.tags.map((tag) => (
            <TagChip key={tag.id} tag={tag} />
          ))}
          <WhenTags chore={current} />
          <PointsChip chore={current} />
        </p>
        <h1 className="one-title">{current.title}</h1>
        {current.firstStep && <p className="one-step">Start with: {current.firstStep}</p>}
        {estimate && <p className="one-estimate">{estimate}</p>}
        {running && (
          <p className="one-timer">
            <Stopwatch since={running.startedAt} />
          </p>
        )}
        {best && <p className="muted">Best: {formatDuration(best.durationMs)}</p>}
      </div>
    );
    if (rolling) {
      body = (
        <div className="one-card one-rolling" key="rolling">
          <span className="one-die">
            <Icon name="dice" size={72} />
          </span>
          <p className="muted">Rolling…</p>
        </div>
      );
    }
    const dice = diceButton(rolls);
    actions = (
      <>
        <button
          type="button"
          className="primary"
          onClick={() => done(current)}
          disabled={busy || rolling}
        >
          Done
        </button>
        {/* The dice limit only the dice. "Not this one" always works. */}
        <button
          type="button"
          className="quiet"
          onClick={() => notThisOne(current)}
          disabled={busy || rolling || left.length < 2}
        >
          Not this one
        </button>
        <button
          type="button"
          className="quiet one-dice"
          onClick={() => roll(current)}
          disabled={busy || rolling || !dice.canRoll || left.length < 2}
        >
          <Icon name="dice" /> {dice.label}
        </button>
      </>
    );
  }

  return (
    <section className="one" aria-label="Just one chore">
      <div className="one-top">
        {phase === "chore" && (
          <button
            type="button"
            className={`pill${lowBattery.on ? " on" : ""}`}
            aria-pressed={lowBattery.on}
            onClick={lowBattery.toggle}
            title="Show only low-energy chores. It turns off at midnight."
          >
            Only easy ones
          </button>
        )}
        <button type="button" className="ghost" onClick={close} aria-label="Close">
          <Icon name="close" />
        </button>
      </div>
      <div className="one-body" aria-live="polite">
        <ErrorNote error={loadError ?? error} />
        {body}
      </div>
      <div className="one-actions">{actions}</div>
    </section>
  );
}
