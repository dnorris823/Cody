import { Link } from "react-router";
import { countToCheck, type ToCheck } from "../../shared/made.ts";
import type { Handoff } from "../../shared/types.ts";
import { Icon } from "../components/Icon.tsx";
import { Stopwatch } from "../components/Stopwatch.tsx";
import { markDone } from "../components/WelcomeBack.tsx";
import { api } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useOpenSessions } from "../lib/sessions.ts";
import { tidyingNow } from "../lib/tidyingNow.ts";
import { useLoad } from "../lib/useLoad.ts";
import { OPENED } from "../pages/JustOnePage.tsx";
import { Face, Heading, TodaySheet } from "./parts.tsx";
import { Row, rowsOf } from "./Row.tsx";
import { useToday } from "./TodayContext.tsx";
import { dropProps } from "./useDrag.ts";

// What sits under tonight's list, one line each: what somebody asks you to take, what
// everyone else has, and what Cody made. And the strip over the bar for a running chore.

/** "Scoop the litter for Sam?" Taking it puts it on tonight's list when it is due. */
export function AskLines() {
  const { asks, busy, change, nameOf } = useToday();
  const answer = (h: Handoff, step: "accept" | "decline", text: string) =>
    void change({ method: "POST", path: `/handoffs/${h.id}/${step}`, text });
  return asks.map((h) => (
    <div key={h.id} className="today-ask">
      <Face id={h.fromId} small />
      <span>
        <b>{h.choreTitle}</b> for {nameOf(h.fromId)}?
      </span>
      <button
        type="button"
        className="today-link"
        disabled={busy}
        onClick={() => answer(h, "accept", `"${h.choreTitle}" is yours this time.`)}
      >
        Take it
      </button>
      <button
        type="button"
        className="today-link"
        disabled={busy}
        onClick={() => answer(h, "decline", `${nameOf(h.fromId)} knows you can't this time.`)}
      >
        No
      </button>
    </div>
  ));
}

/** Everyone else's evening: only the names, on a line for each person. */
export function OtherEvenings() {
  const { asks, evening, open, nameOf } = useToday();
  // What they asked you to take is in the line above, so it isn't said twice.
  const asked = new Set(asks.map((h) => h.choreId));
  return evening.others.map(({ userId, list }) => {
    const rows = rowsOf(
      evening.chores,
      list.filter((t) => !asked.has(t.choreId)),
    );
    if (rows.length === 0) return null;
    return (
      <button
        key={userId}
        type="button"
        className="today-theirs"
        onClick={() => open({ kind: "person", id: userId })}
      >
        <Face id={userId} />
        <span>
          <span className="sr-only">{nameOf(userId)} tonight: </span>
          {rows.every(({ item }) => item.done)
            ? `${nameOf(userId)} is done for tonight.`
            : rows.map(({ item, chore }, n) => (
                <span key={chore.id}>
                  {n > 0 && ", "}
                  <span className={item.done ? "word done" : "word"}>{chore.title}</span>
                </span>
              ))}
        </span>
      </button>
    );
  });
}

/** Everyone else's evening in rows, for a screen with room for it. */
export function OtherColumns() {
  const { asks, evening, nameOf } = useToday();
  const asked = new Set(asks.map((h) => h.choreId));
  return evening.others.map(({ userId, list }) => {
    const rows = rowsOf(
      evening.chores,
      list.filter((t) => !asked.has(t.choreId)),
    );
    return (
      <div key={userId} className="other-column" {...dropProps({ kind: "who", userId })}>
        <Heading>{nameOf(userId)} tonight</Heading>
        {rows.length === 0 ? (
          <p className="days-note">Nothing on {nameOf(userId)}'s list.</p>
        ) : (
          <ul className="rows">
            {rows.map(({ item, chore }) => (
              <Row key={chore.id} chore={chore} done={item.done} minutes={false} />
            ))}
          </ul>
        )}
      </div>
    );
  });
}

/** One other person's evening in rows. A tap on a name can do it for them. */
export function PersonSheet({ id, onClose }: { id: number; onClose: () => void }) {
  const { evening, nameOf } = useToday();
  const list = evening.others.find((o) => o.userId === id)?.list ?? [];
  return (
    <TodaySheet title={`${nameOf(id)} tonight`} onClose={onClose}>
      <ul className="rows">
        {rowsOf(evening.chores, list).map(({ item, chore }) => (
          <Row key={chore.id} chore={chore} done={item.done} minutes={false} />
        ))}
      </ul>
      <p className="muted small">Tap a name to do it for {nameOf(id)}.</p>
    </TodaySheet>
  );
}

/** What Cody made that nobody has looked over. Nothing when it is none. */
export function MadeLine() {
  const { data } = useLoad(() => api<ToCheck>("/check"));
  const count = data ? countToCheck(data) : 0;
  if (count === 0) return null;
  return (
    <div className="today-line">
      <span>
        Cody made <b>{count === 1 ? "1 thing" : `${count} things`}</b> that nobody has looked over.
      </span>
      <Link to="/check" className="today-link">
        Look
      </Link>
    </div>
  );
}

/** The chore you are on, or the one somebody else is on. It stays in view over the bar. */
export function RunningStrip() {
  const { me } = useSession();
  const { evening, busy, run, change, nameOf } = useToday();
  const { data: sessions } = useOpenSessions();
  const mine = sessions?.find((s) => s.userId === me.id);
  const [other] = tidyingNow(sessions ?? [], evening.chores, me.id);
  if (mine) {
    return (
      <div className="running">
        <Icon name="play" />
        <span>
          <b>{mine.choreTitle}</b>
          <small>
            <Stopwatch since={mine.startedAt} />
          </small>
        </span>
        <button
          type="button"
          className="today-link"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await markDone(mine.choreId);
              return null;
            })
          }
        >
          Done
        </button>
        <button
          type="button"
          className="today-link"
          disabled={busy}
          onClick={() => void change({ method: "POST", path: `/sessions/${mine.id}/stop` })}
        >
          Stop
        </button>
      </div>
    );
  }
  if (!other?.join) return null;
  return (
    <div className="running">
      <Face id={other.session.userId} small />
      <span>
        <b>{other.session.choreTitle}</b>
        <small>{nameOf(other.session.userId)} is on it now</small>
      </span>
      <Link
        className="today-link"
        to={other.join}
        state={other.join === "/one" ? OPENED : undefined}
      >
        Join
      </Link>
    </div>
  );
}
