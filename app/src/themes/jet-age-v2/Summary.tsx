// Summary on the desk. Your list is the departures board, and it comes first.
// Every other part of the page is the app's own.

import { Link } from "react-router";
import { BriefCards } from "../../components/BriefCards.tsx";
import { GettingStarted } from "../../components/GettingStarted.tsx";
import { AsksForMe } from "../../components/Handoffs.tsx";
import { HighFiveButton } from "../../components/HighFive.tsx";
import { Icon } from "../../components/Icon.tsx";
import { PlanOffers } from "../../components/PlanOffers.tsx";
import { PlanCards } from "../../components/Plans.tsx";
import { TidyingNow } from "../../components/TidyingNow.tsx";
import { TimerCard } from "../../components/TimerCard.tsx";
import { ToCheckCard } from "../../components/ToCheckCard.tsx";
import { UpForGrabs } from "../../components/UpForGrabs.tsx";
import { Card, ChangedBy, Empty, ErrorNote, Page, Person, timeAgo } from "../../components/ui.tsx";
import { todayHere } from "../../lib/points.ts";
import { resetStore } from "../../lib/resetSession.ts";
import { useSession } from "../../lib/session.tsx";
import { hasStarted } from "../../lib/talkSession.ts";
import { JustOneLink } from "../../pages/JustOnePage.tsx";
import { BoardRow, LandedRow, Places } from "./BoardRow.tsx";
import { Dials } from "./Instruments.tsx";
import { useHouse } from "./useHouse.ts";

function hello(hour: number): string {
  if (hour < 12) return "Good morning";
  return hour < 17 ? "Good afternoon" : "Good evening";
}

export function Summary() {
  const { me, users } = useSession();
  const { house, error, colourOf } = useHouse();
  const areas = house?.areas ?? [];
  const data = house?.summary;
  const due = data?.dueForMe ?? [];
  const today = todayHere();
  const landed = (house?.week ?? []).filter(
    (d) => d.userId === me.id && todayHere(new Date(d.at)) === today,
  );
  const wins = new Map(data?.doneThisWeek.map((w) => [w.userId, w.count]));
  const most = Math.max(1, ...wins.values());
  const minimumDone = data && data.minimum.total > 0 && data.minimum.done === data.minimum.total;

  return (
    <Page title={`${hello(new Date().getHours())}, ${me.name}`}>
      <ErrorNote error={error} />
      <TimerCard place="top" />
      <AsksForMe />
      <section className="card ja2-board" aria-labelledby="ja2-tonight">
        <div className="card-head">
          <h2 id="ja2-tonight">Yours tonight</h2>
          {data && landed.length > 0 && (
            <span className="ja2-count">
              {landed.length} of {landed.length + due.length} done
            </span>
          )}
        </div>
        {minimumDone && due.length > 0 && <p className="win">Minimum done. The rest can wait.</p>}
        {data && due.length === 0 && <Empty>Nothing on your list. Enjoy the couch.</Empty>}
        <Places
          name="tonight"
          items={[
            ...due.map((chore) => ({ chore, done: null })),
            ...landed.map((done) => ({ chore: null, done })),
          ]}
        >
          {({ chore, done }) =>
            chore ? (
              <BoardRow
                key={chore.id}
                chore={chore}
                compact
                areaName={areas.find((a) => a.id === chore.areaId)?.name}
              />
            ) : (
              <LandedRow key={`landed-${done.id}`} done={done} />
            )
          }
        </Places>
      </section>
      <div className="ja2-keys ja2-under-board">
        {due.length > 0 && <JustOneLink />}
        <Link to="/reset" className="secondary reset-link">
          <Icon name="talk" size={18} />
          {hasStarted(resetStore.read(me.id)) ? "Back to the reset" : "Plan the week"}
        </Link>
      </div>

      <GettingStarted />
      <ToCheckCard />
      <BriefCards />
      <TidyingNow chores={due} />
      <UpForGrabs tasks={data?.upForGrabs ?? []} areas={areas} />
      <PlanOffers />
      <PlanCards cards={data?.plans ?? []} />
      <TimerCard place="below" />

      {areas.some((a) => a.health !== null) && (
        <section className="ja2-house" aria-labelledby="ja2-house">
          <h2 id="ja2-house">How the house is doing</h2>
          <Dials areas={areas} colourOf={colourOf} />
        </section>
      )}

      <Card title="Done this week">
        <ul className="wins">
          {users.map((user) => {
            const n = wins.get(user.id) ?? 0;
            return (
              <li key={user.id}>
                <Person user={user} />
                <span className="bar">
                  <span style={{ width: `${(n / most) * 100}%`, background: user.color }} />
                </span>
                <strong>{n}</strong>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title="Recently" aside={<Link to="/history">All history</Link>}>
        {data && data.recent.length === 0 && <Empty>Nothing has happened yet.</Empty>}
        <ul className="feed">
          {data?.recent.map((entry) => (
            <li key={entry.id}>
              <ChangedBy entry={entry} />
              <span>
                {entry.summary}
                <HighFiveButton highFives={entry.highFives} />
              </span>
              <time dateTime={entry.at}>{timeAgo(entry.at)}</time>
            </li>
          ))}
        </ul>
      </Card>
    </Page>
  );
}
