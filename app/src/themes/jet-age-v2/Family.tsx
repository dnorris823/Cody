// The crew on the desk: everyone's evening, side by side. Each person has a plane in their
// colour and the chores on their list, the same list the first page shows them. A tap shows
// only their routes on the globe. Nothing here counts or compares: no minutes, no totals.

import type { CSSProperties } from "react";
import type { Chore } from "../../../shared/types.ts";
import { ChoreName } from "../../components/ChoreName.tsx";
import { AskForHand, OpenHandoffs } from "../../components/Handoffs.tsx";
import { Page } from "../../components/ui.tsx";
import { todayHere } from "../../lib/points.ts";
import { useSession } from "../../lib/session.tsx";
import { Evening } from "../../today/Frame.tsx";
import { rowsOf } from "../../today/Row.tsx";
import { useToday } from "../../today/TodayContext.tsx";
import { setDesk, useDesk } from "./desk.ts";
import { Jet } from "./Instruments.tsx";
import { useHouse } from "./useHouse.ts";

export function Family() {
  return (
    <Page
      title="The crew"
      back={{ to: "/", label: "Today" }}
      intro="What everyone has on tonight."
      actions={<AskForHand />}
    >
      <OpenHandoffs />
      <Evening>
        <Crew />
      </Evening>
    </Page>
  );
}

function Crew() {
  const { me, users } = useSession();
  const { evening } = useToday();
  const listOf = (userId: number) =>
    userId === me.id ? evening.list : (evening.others.find((o) => o.userId === userId)?.list ?? []);
  const rows = (list: ReadonlyArray<{ choreId: number; done?: unknown }>) =>
    rowsOf(evening.chores, list).map(({ item, chore }) => ({ chore, done: Boolean(item.done) }));
  const anyone = rows(evening.anyone);
  return (
    <ul className="ja2-crew">
      {users.map((user) => (
        <Member key={user.id} userId={user.id} stops={rows(listOf(user.id))} />
      ))}
      {anyone.length > 0 && <Member userId={null} stops={anyone} />}
    </ul>
  );
}

const DAY = new Intl.DateTimeFormat("en-US", { weekday: "long" });

function Member({
  userId,
  stops,
}: {
  userId: number | null;
  stops: ReadonlyArray<{ chore: Chore; done: boolean }>;
}) {
  const { userById } = useSession();
  const { house, sessions, airport, colourOf } = useHouse();
  const { who } = useDesk();
  const user = userById(userId);
  const on = sessions.find((s) => s.userId === userId);
  const last = house?.week.filter((d) => d.userId === userId).at(-1);
  const busyWith = on && house?.chores.find((c) => c.id === on.choreId)?.title;
  const when = last && new Date(last.at);
  const line = busyWith
    ? `Now: ${busyWith}`
    : last && when
      ? `${todayHere(when) === todayHere() ? "Today" : DAY.format(when)}: ${last.title}`
      : stops.length === 0
        ? "Nothing tonight"
        : "";

  const head = (
    <>
      <Jet colour={user?.color ?? "var(--ja2-frame)"} />
      <span className="ja2-name">
        <b>{user?.name ?? "Whoever gets to it"}</b>
        <small>{line}</small>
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
      {stops.length > 0 && (
        <ul className="ja2-stops">
          {stops.map(({ chore, done }) => (
            <li
              key={chore.id}
              className={done ? "done" : undefined}
              style={{ "--at": colourOf(chore.areaId) } as CSSProperties}
            >
              <ChoreName id={chore.id}>
                <i aria-hidden="true">{airport(chore.id)?.code}</i>
                {chore.title}
              </ChoreName>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
