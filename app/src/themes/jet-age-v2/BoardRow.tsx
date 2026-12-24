// One chore on the departures board, wherever the app lists one. Closed, it is a
// code, the title and one line about it, with a lighted button to mark it done.
// A tap opens everything the app's own row shows, and Start.

import {
  type CSSProperties,
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Link } from "react-router";
import { formatDuration } from "../../../shared/bestTime.ts";
import { estimateLabel, minutesLabel } from "../../../shared/estimate.ts";
import { dueByLabel, isTask } from "../../../shared/tasks.ts";
import type { WeekDone } from "../../../shared/types.ts";
import { waitingLabel } from "../../../shared/waits.ts";
import { choreLink, LastDone } from "../../components/ChoreRow.tsx";
import { handoffTag } from "../../components/Handoffs.tsx";
import { FRESHNESS_LABEL, freshnessTag, howOftenLabel } from "../../components/HowOften.tsx";
import { MadeTag } from "../../components/Made.tsx";
import { PointsChip } from "../../components/PointsChip.tsx";
import { Stopwatch } from "../../components/Stopwatch.tsx";
import { TagChip } from "../../components/Tags.tsx";
import { timeAgo } from "../../components/ui.tsx";
import { WaitTags } from "../../components/WaitTags.tsx";
import { clearNotice } from "../../components/WelcomeBack.tsx";
import { WhenTags } from "../../components/WhenFields.tsx";
import { notifyChanged, send } from "../../lib/api.ts";
import { stateClass } from "../../lib/late.ts";
import { todayHere } from "../../lib/points.ts";
import { useSession, useShowsPoints } from "../../lib/session.tsx";
import { useChoreRow } from "../../lib/useChoreRow.ts";
import type { ChoreRowProps } from "../parts.ts";
import { setDesk, useDesk } from "./desk.ts";
import { Code, Flap } from "./Flap.tsx";
import { useHouse } from "./useHouse.ts";

/** A row's place on its board, such as "tonight-2", and how long it waits to turn. */
export const PlaceContext = createContext<{ slot: string; after: number } | null>(null);

/** The lighted push-button. White glass until the chore is done, then green. */
function Lens() {
  return (
    <svg viewBox="0 0 38 38" aria-hidden="true">
      <circle className="bezel" cx="19" cy="19" r="17.5" />
      <circle className="glass" cx="19" cy="19" r="13" />
      <path className="shine" d="M10.5 16a9.5 9.5 0 0 1 6-6" />
      <path className="tick" d="M13.2 19.6 17.3 23.5 25 15.4" />
    </svg>
  );
}

// The board's cards are all as wide as each other, so one width does for every row.
let cardWidth = 300;

/**
 * The title and the line under it. A long title is set smaller, and a longer one
 * runs on to the lower half of the card, so it is only ever cut on a card that
 * two lines can't hold. An open row shows it in full.
 */
function CardWords({ title, meta, short }: { title: string; meta: ReactNode; short: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(cardWidth);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const now = el.clientWidth;
      if (now > 0) cardWidth = now;
      setWidth(cardWidth);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  const size = width / (title.length * 0.425);
  let first = title;
  let rest = "";
  if (size < 16) {
    const words = title.split(" ");
    first = words.shift() ?? "";
    while (words.length > 0 && `${first} ${words[0]}`.length * 7.2 < width) {
      first += ` ${words.shift()}`;
    }
    rest = words.join(" ");
  }
  return (
    <span className="ja2-words" ref={ref}>
      <b style={{ fontSize: `${rest ? 18 : Math.min(21, size).toFixed(1)}px` }}>{first}</b>
      <small>
        {rest ? (
          <>
            <b>{rest}</b> {short}
          </>
        ) : (
          meta
        )}
      </small>
    </span>
  );
}

export function BoardRow({ chore, compact = false, areaName, action }: ChoreRowProps) {
  const { me, userById } = useSession();
  const showsPoints = useShowsPoints();
  const { airport, colourOf } = useHouse();
  const { open } = useDesk();
  const place = useContext(PlaceContext);
  const { busy, error, justDone, mine, others, best, done, start, stop } = useChoreRow(chore);
  // The light comes on the moment it is pressed. The list catches up after.
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (error) setPressed(false);
  }, [error]);

  const today = todayHere();
  const state = stateClass(chore, today);
  const doneToday =
    !chore.due && chore.lastDoneAt !== null && todayHere(new Date(chore.lastDoneAt)) === today;
  const lit = pressed || justDone || doneToday;
  const isOpen = open === chore.id;
  const at = airport(chore.id);
  const tone = colourOf(chore.areaId);
  const slot = place?.slot ?? `chore-${chore.id}`;
  const after = place?.after ?? 0;

  const who = userById(chore.effectiveAssigneeId);
  const estimate = estimateLabel(chore);
  const often = isTask(chore) ? "Task" : `${howOftenLabel(chore)}${chore.flexible ? " or so" : ""}`;
  const handoff = handoffTag(chore, me.id, userById);
  const fresh = freshnessTag(chore);
  const stepsDone = chore.steps.filter((s) => s.done).length;
  const points = chore.points.now;
  const names = others.map((s) => userById(s.userId)?.name ?? "Someone").join(" and ");

  // The one line on the card: what matters most about it now.
  const busyLine = mine ? (
    <span className="on">
      You're on it, <Stopwatch since={mine.startedAt} />
    </span>
  ) : names ? (
    <span className="on">{names} on it now</span>
  ) : null;
  const waits = waitingLabel(chore);
  const facts = [
    compact ? areaName : who?.id === me.id ? "You" : (who?.name ?? "Nobody yet"),
    dueByLabel(chore, today)?.replace(/^D/, "d") ?? often.toLowerCase(),
    chore.plan?.title,
    chore.tags.find((t) => t.builtin)?.name.toLowerCase(),
  ].filter(Boolean);
  const line =
    lit && !chore.due
      ? `Done ${chore.lastDoneAt ? timeAgo(chore.lastDoneAt) : ""}`
      : (handoff ?? waits ?? facts.join(", ").replace(/^[a-z]/, (c) => c.toUpperCase()));
  const says = `${chore.title}|${line}|${mine ? "me" : names}|${lit}`;

  return (
    <li
      id={`chore-${chore.id}`}
      className={`ja2-row ${state}${lit ? " lit" : ""}${chore.due || lit ? "" : " idle"}${isOpen ? " open" : ""}`}
      style={{ "--at": tone } as CSSProperties}
      data-chore={chore.id}
    >
      <div className="ja2-line">
        <Code
          code={at?.code ?? "   "}
          slot={slot}
          tone={`${tone}${lit}${chore.due}`}
          after={after}
        />
        <button
          type="button"
          className="ja2-what"
          aria-expanded={isOpen}
          onClick={() => setDesk({ open: isOpen ? null : chore.id })}
        >
          <Flap slot={slot} says={says} after={after}>
            <CardWords
              title={chore.title}
              meta={busyLine ?? line}
              short={busyLine ?? often.toLowerCase()}
            />
          </Flap>
        </button>
        <span className="ja2-cost" aria-hidden="true">
          {chore.estimateMinutes !== null && <span>{minutesLabel(chore.estimateMinutes)}</span>}
          {showsPoints && points > 0 && chore.due && (
            <span>{`${points} ${points === 1 ? "point" : "points"}`}</span>
          )}
        </span>
        <button
          type="button"
          className="ja2-lens"
          disabled={busy}
          aria-label={`Mark "${chore.title}" done`}
          title="Mark done"
          onClick={() => {
            setPressed(true);
            done().finally(() => setPressed(false));
          }}
        >
          <Lens />
        </button>
      </div>
      {error && (
        <p className="ja2-problem" role="alert">
          {error}
        </p>
      )}
      {action && !isOpen && <div className="ja2-action">{action}</div>}
      {isOpen && (
        <div className="ja2-more">
          <p>
            <Link to={choreLink(chore.id)}>{chore.title}</Link>
          </p>
          {chore.firstStep && <p>Start with: {chore.firstStep}</p>}
          <p className="ja2-tags">
            {areaName && <span className="tag area">{areaName}</span>}
            {chore.plan && <span className="tag">{chore.plan.title}</span>}
            {who && <span className="tag">{who.name}</span>}
            {handoff && <span className="tag minimum">{handoff}</span>}
            <span className="tag">{often}</span>
            <WhenTags chore={chore} />
            <WaitTags chore={chore} />
            {fresh && <span className={`tag ${fresh}`}>{FRESHNESS_LABEL[fresh]}</span>}
            {estimate && <span className="tag">{estimate}</span>}
            {chore.steps.length > 0 && (
              <span className="tag">
                {stepsDone}/{chore.steps.length} steps
              </span>
            )}
            {chore.energy === "low" && <span className="tag">Low energy</span>}
            {chore.tags.map((tag) => (
              <TagChip key={tag.id} tag={tag} />
            ))}
            <PointsChip chore={chore} />
            <MadeTag item={chore} />
            {best && <span className="tag">Best: {formatDuration(best.durationMs)}</span>}
            <span className="tag">
              <LastDone chore={chore} />
            </span>
          </p>
          <div className="ja2-keys">
            {(!action || mine) && (
              <button
                type="button"
                className="primary"
                onClick={mine ? stop : start}
                disabled={busy}
                title={mine ? "Stop without finishing" : "Start now, and ask the others to join"}
              >
                {mine ? "Stop" : names ? "Join in" : "Start"}
              </button>
            )}
            {action}
            <Link
              to={choreLink(chore.id)}
              className="secondary"
              aria-label={`Details for "${chore.title}"`}
            >
              Details
            </Link>
          </div>
        </div>
      )}
    </li>
  );
}

/** A chore I finished today, at the bottom of tonight's board. Its button takes it back. */
export function LandedRow({ done }: { done: WeekDone }) {
  const { airport, colourOf } = useHouse();
  const place = useContext(PlaceContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const slot = place?.slot ?? `landed-${done.id}`;
  const after = place?.after ?? 0;
  const tone = colourOf(done.areaId);
  const at = new Date(done.at).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

  async function undo() {
    if (done.undoId === null) return;
    setBusy(true);
    setError(null);
    try {
      await send("POST", `/history/${done.undoId}/undo`);
      clearNotice();
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <li
      className="ja2-row landed lit"
      style={{ "--at": tone } as CSSProperties}
      data-chore={done.choreId}
    >
      <div className="ja2-line">
        <Code
          code={airport(done.choreId)?.code ?? "   "}
          slot={slot}
          tone={`${tone}landed`}
          after={after}
        />
        <Link to={choreLink(done.choreId)} className="ja2-what">
          <Flap slot={slot} says={`${done.title}|${done.id}`} after={after}>
            <CardWords title={done.title} meta={`Done at ${at}`} short={at} />
          </Flap>
        </Link>
        <span className="ja2-cost" />
        {done.undoId === null ? (
          <span className="ja2-lens">
            <Lens />
          </span>
        ) : (
          <button
            type="button"
            className="ja2-lens"
            onClick={undo}
            disabled={busy}
            aria-label={`Undo "${done.title}"`}
            title="Pressed by mistake? This puts it back on the list."
          >
            <Lens />
          </button>
        )}
      </div>
      {error && (
        <p className="ja2-problem" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}

/** A list of rows with fixed places, so a new list turns the cards and moves nothing. */
export function Places<T>({
  name,
  items,
  children,
}: {
  name: string;
  items: readonly T[];
  children: (item: T) => ReactNode;
}) {
  return (
    <ul className="rows">
      {items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a place on the board, which stays when its chore changes
        <PlaceContext key={i} value={{ slot: `${name}-${i}`, after: Math.min(i, 14) * 45 }}>
          {children(item)}
        </PlaceContext>
      ))}
    </ul>
  );
}
