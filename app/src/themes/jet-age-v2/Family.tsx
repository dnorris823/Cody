// Family on the desk: a crew list. Each person has a plane in their colour, what
// is on their plate tonight, and the minutes it takes. A tap shows only their
// routes on the globe. It never ranks anyone, and people stay in the family's
// own order.

import type { CSSProperties } from "react";
import { Link } from "react-router";
import { GUESS_MINUTES, type Plate, split, tonight } from "../../../shared/load.ts";
import { countChoresAndTasks, upForGrabs } from "../../../shared/tasks.ts";
import { AskForHand, OpenHandoffs } from "../../components/Handoffs.tsx";
import { UpForGrabs } from "../../components/UpForGrabs.tsx";
import { ErrorNote, Page } from "../../components/ui.tsx";
import { todayHere } from "../../lib/points.ts";
import { useSession } from "../../lib/session.tsx";
import { SplitCards } from "../../pages/FamilyPage.tsx";
import { setDesk, useDesk } from "./desk.ts";
import { Flap } from "./Flap.tsx";
import { Jet } from "./Instruments.tsx";
import { useHouse } from "./useHouse.ts";

export function Family() {
  const { users } = useSession();
  const { house, error } = useHouse();
  const ids = users.map((u) => u.id);
  const plates = house
    ? tonight(house.chores, ids, (iso) => todayHere(new Date(iso)) === todayHere())
    : [];
  return (
    <Page
      title="Family"
      intro="What's on each plate tonight, how the week splits, and who owns each area."
      actions={<AskForHand />}
    >
      <ErrorNote error={error} />
      <OpenHandoffs />
      <section aria-labelledby="ja2-crew">
        <h2 id="ja2-crew" className="sr-only">
          Tonight
        </h2>
        <ul className="ja2-crew">
          {plates.map((plate) => (
            <Member key={plate.userId ?? "anyone"} plate={plate} />
          ))}
        </ul>
      </section>
      {house && (
        <>
          <UpForGrabs tasks={upForGrabs(house.chores)} areas={house.areas} />
          <SplitCards areas={house.areas} result={split(house.chores, house.areas, ids)} />
        </>
      )}
    </Page>
  );
}

const DAY = new Intl.DateTimeFormat("en-US", { weekday: "long" });

function Member({ plate }: { plate: Plate }) {
  const { userById } = useSession();
  const { house, sessions, airport, colourOf } = useHouse();
  const { who } = useDesk();
  const { userId, due } = plate;
  const user = userId === null ? null : userById(userId);
  const on = sessions.find((s) => s.userId === userId);
  const last = house?.week.filter((d) => d.userId === userId).at(-1);
  const busyWith = on && house?.chores.find((c) => c.id === on.choreId)?.title;
  const when = last && new Date(last.at);
  const line = busyWith
    ? `Now: ${busyWith}`
    : last && when
      ? `${todayHere(when) === todayHere() ? "Today" : DAY.format(when)}: ${last.title}`
      : due.length === 0
        ? "Nothing left tonight"
        : countChoresAndTasks(due);
  const minutes = String(plate.minutes).padStart(2, " ");
  const about = `about ${plate.minutes} minutes left tonight${plate.guessed > 0 ? `, counting ${GUESS_MINUTES} for each chore with no time yet` : ""}`;

  const head = (
    <>
      <Jet colour={user?.color ?? "var(--ja2-frame)"} />
      <span className="ja2-name">
        <b>{user?.name ?? "Anyone"}</b>
        <small>{user ? line : "Nobody has these yet"}</small>
      </span>
      <span className="ja2-minutes" title={about.replace(/^a/, "A")}>
        <span aria-hidden="true">
          {[...minutes].map((digit, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: each digit has a fixed place
            <Flap key={i} slot={`crew-${userId}-${i}`} says={digit} after={i * 40}>
              {digit}
            </Flap>
          ))}
        </span>
        <small aria-hidden="true">min left</small>
        <span className="sr-only">, {about}</span>
      </span>
    </>
  );
  return (
    <li className="ja2-member">
      {user ? (
        <button
          type="button"
          className="ja2-head"
          aria-pressed={who === user.id}
          title={`Show only ${user.name}'s week on the globe`}
          onClick={() => setDesk({ who: who === user.id ? null : user.id })}
        >
          {head}
        </button>
      ) : (
        <div className="ja2-head">{head}</div>
      )}
      {(due.length > 0 || plate.doneToday > 0) && (
        <ul className="ja2-stops">
          {due.map((c) => (
            <li key={c.id}>
              <Link to={`/chores/${c.id}`} style={{ "--at": colourOf(c.areaId) } as CSSProperties}>
                <i aria-hidden="true">{airport(c.id)?.code}</i>
                {c.title}
              </Link>
            </li>
          ))}
          {plate.doneToday > 0 && (
            <li className="ja2-landed-today">
              <span className="tag fresh">{plate.doneToday} done today</span>
            </li>
          )}
        </ul>
      )}
    </li>
  );
}
