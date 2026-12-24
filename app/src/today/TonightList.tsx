import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Icon } from "../components/Icon.tsx";
import { JUST_DONE_MS, onChoreDone } from "../themes/justDone.tsx";
import { Rest } from "../themes/Rest.tsx";
import { Heading } from "./parts.tsx";
import { Row, rowsOf } from "./Row.tsx";
import { useToday } from "./TodayContext.tsx";
import { lasts } from "./words.ts";

/** True for the moment after a chore is ticked, so the last one shows before the picture. */
function useMoment(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onChoreDone(() => {
      clearTimeout(timer);
      setOn(true);
      timer = setTimeout(() => setOn(false), JUST_DONE_MS);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, []);
  return on;
}

/**
 * What fits your time tonight, what anyone can do, and what can wait. `restApart` leaves out
 * what can wait, for a page that shows it in its own column.
 */
export function TonightList({ restApart = false }: { restApart?: boolean }) {
  const { evening } = useToday();
  const { list, chores } = evening;
  const moment = useMoment();
  const [showDone, setShowDone] = useState(false);
  const over = list.every((t) => t.done !== null) && !moment;

  const mine = rowsOf(chores, list);
  return (
    <>
      <Heading aside={<TimeButton />}>{over ? "That's tonight" : "Yours tonight"}</Heading>
      {over && (
        <div className="today-over">
          <Rest />
          {mine.length === 0 ? (
            <p>Nothing on your list tonight.</p>
          ) : (
            <button
              type="button"
              className="today-fold"
              aria-expanded={showDone}
              onClick={() => setShowDone(!showDone)}
            >
              <span>{mine.length === 1 ? "Done." : `All ${mine.length} done.`}</span>
              <Icon name="down" />
            </button>
          )}
        </div>
      )}
      {(!over || showDone) && (
        <ul className="rows">
          {mine.map(({ item, chore }) => (
            <Row key={chore.id} chore={chore} why={item.why} done={item.done !== null} />
          ))}
        </ul>
      )}
      <TonightRest apart={restApart} />
    </>
  );
}

/** Your time tonight. It opens the sheet that changes it and says why these chores. */
export function TimeButton() {
  const { evening, open } = useToday();
  const { minutes } = evening;
  return (
    <button
      type="button"
      className="today-time"
      onClick={() => open({ kind: "time" })}
      aria-label={`${lasts(minutes)} tonight. Change your time, or see why these`}
    >
      {lasts(minutes)}
    </button>
  );
}

/** Under your list: what goes to whoever gets to it, and what can wait. */
export function TonightRest({ apart = false }: { apart?: boolean }) {
  const { chores, rest, anyone } = useToday().evening;
  return (
    <>
      {anyone.length > 0 && (
        <>
          <h3>Whoever gets to it</h3>
          <ul className="rows">
            {rowsOf(chores, anyone).map(({ chore }) => (
              <Row key={chore.id} chore={chore} action={<AddTonight id={chore.id} take />} />
            ))}
          </ul>
        </>
      )}
      {rest.length > 0 && !apart && <CanWait />}
    </>
  );
}

/** Puts a chore on tonight's list. `take` is for one that is nobody's yet. */
export function AddTonight({ id, take = false }: { id: number; take?: boolean }) {
  const { evening, busy, change } = useToday();
  const title = evening.chores.find((c) => c.id === id)?.title ?? "It";
  return (
    <button
      type="button"
      className="today-link"
      disabled={busy}
      onClick={() =>
        void change({
          method: "PUT",
          path: `/tonight/chores/${id}`,
          text: `"${title}" is on tonight's list.`,
        })
      }
      aria-label={take ? `I'll take "${title}"` : `Add "${title}" to tonight`}
    >
      {!take && <Icon name="up" size={18} />}
      {take ? "I'll take it" : "Tonight"}
    </button>
  );
}

function CanWait() {
  const [shown, setShown] = useState(false);
  return (
    <>
      <button
        type="button"
        className="today-fold"
        aria-expanded={shown}
        onClick={() => setShown(!shown)}
      >
        <span>The rest can wait</span>
        <i className="rule" aria-hidden="true" />
        <Icon name="down" />
      </button>
      {shown && <RestRows />}
    </>
  );
}

/** On a computer, somebody who lives alone sees what can wait where the others would be. */
export function RestColumn() {
  const { rest } = useToday().evening;
  if (rest.length === 0) return null;
  return (
    <div className="other-column">
      <Heading>The rest can wait</Heading>
      <RestRows />
    </div>
  );
}

/** A full house has dozens waiting. The first few are enough here. */
const REST_SHOWN = 8;

export function RestRows() {
  const { chores, rest } = useToday().evening;
  return (
    <>
      <ul className="rows quiet">
        {rowsOf(chores, rest.slice(0, REST_SHOWN)).map(({ item, chore }) => (
          <Row
            key={chore.id}
            chore={chore}
            why={item.why}
            rest
            action={<AddTonight id={chore.id} />}
          />
        ))}
      </ul>
      {rest.length > REST_SHOWN && (
        <Link className="today-link rest-more" to="/list?view=waiting">
          The others are on the List
        </Link>
      )}
    </>
  );
}
