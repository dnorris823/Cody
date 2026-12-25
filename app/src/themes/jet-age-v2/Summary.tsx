// The first page on the desk. Your list is the departures board, and it comes first. It is
// the evening Cody fitted to your time, the same one every theme shows.
// Every other part of the page is the app's own.

import { Link } from "react-router";
import { isMinimum } from "../../../shared/tags.ts";
import { BriefCards } from "../../components/BriefCards.tsx";
import { GettingStarted } from "../../components/GettingStarted.tsx";
import { AsksForMe } from "../../components/Handoffs.tsx";
import { HighFiveButton } from "../../components/HighFive.tsx";
import { Icon } from "../../components/Icon.tsx";
import { PlanOffers } from "../../components/PlanOffers.tsx";
import { PlanCards } from "../../components/Plans.tsx";
import { TimerCard } from "../../components/TimerCard.tsx";
import { ToCheckCard } from "../../components/ToCheckCard.tsx";
import { UpForGrabs } from "../../components/UpForGrabs.tsx";
import { Card, ChangedBy, Empty, ErrorNote, Page, timeAgo } from "../../components/ui.tsx";
import { PausedLine } from "../../house/Pause.tsx";
import { todayHere } from "../../lib/points.ts";
import { resetStore } from "../../lib/resetSession.ts";
import { useSession } from "../../lib/session.tsx";
import { hasStarted } from "../../lib/talkSession.ts";
import { DinnerLine } from "../../meals/Tonight.tsx";
import { useDinners } from "../../meals/useDinners.ts";
import { JustOneLink } from "../../pages/JustOnePage.tsx";
import { Evening } from "../../today/Frame.tsx";
import { OtherEvenings } from "../../today/Lines.tsx";
import { rowsOf } from "../../today/Row.tsx";
import { useToday } from "../../today/TodayContext.tsx";
import { TimeButton, TonightRest } from "../../today/TonightList.tsx";
import { BoardRow, LandedRow, Places } from "./BoardRow.tsx";
import { Dials } from "./Instruments.tsx";
import { useHouse } from "./useHouse.ts";

function hello(hour: number): string {
  if (hour < 12) return "Good morning";
  return hour < 17 ? "Good afternoon" : "Good evening";
}

export function Summary() {
  const { me } = useSession();
  return (
    <Page title={`${hello(new Date().getHours())}, ${me.name}`}>
      <Evening>
        <Tonight />
      </Evening>
    </Page>
  );
}

function Tonight() {
  const { me, users } = useSession();
  const { evening } = useToday();
  const dinners = useDinners();
  const { house, error, colourOf } = useHouse();
  const areas = house?.areas ?? [];
  const data = house?.summary;
  const list = rowsOf(evening.chores, evening.list);
  const due = list.filter(({ item }) => !item.done).map(({ chore }) => chore);
  const today = todayHere();
  const landed = (house?.week ?? []).filter(
    (d) => d.userId === me.id && todayHere(new Date(d.at)) === today,
  );
  const minimum = list.filter(({ chore }) => isMinimum(chore));
  const minimumDone = minimum.length > 0 && minimum.every(({ item }) => item.done);

  return (
    <>
      <ErrorNote error={error} />
      <TimerCard place="top" />
      <div className="today-own">
        <PausedLine today={evening.date} />
        <DinnerLine dinners={dinners} />
      </div>
      <AsksForMe />
      <section className="card ja2-board" aria-labelledby="ja2-tonight">
        <div className="card-head">
          <h2 id="ja2-tonight">Yours tonight</h2>
          <TimeButton />
        </div>
        {minimumDone && due.length > 0 && <p className="win">Minimum done. The rest can wait.</p>}
        {due.length === 0 && <Empty>Nothing on your list. Enjoy the couch.</Empty>}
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
        <div className="today-own">
          <TonightRest />
          <OtherEvenings />
        </div>
      </section>
      <div className="ja2-keys ja2-under-board">
        {due.length > 0 && <JustOneLink />}
        {users.length > 1 && (
          <Link to="/family" className="secondary reset-link">
            The crew
          </Link>
        )}
        <Link to="/reset" className="secondary reset-link">
          <Icon name="talk" size={18} />
          {hasStarted(resetStore.read(me.id)) ? "Back to the reset" : "Plan the week"}
        </Link>
      </div>

      <GettingStarted />
      <ToCheckCard />
      <BriefCards />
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
    </>
  );
}
