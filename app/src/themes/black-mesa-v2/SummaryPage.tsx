import { Link } from "react-router";
import type { AreaWithHealth, Summary } from "../../../shared/types.ts";
import { BriefCards } from "../../components/BriefCards.tsx";
import { ChoreRow } from "../../components/ChoreRow.tsx";
import { GettingStarted } from "../../components/GettingStarted.tsx";
import { AsksForMe } from "../../components/Handoffs.tsx";
import { HouseHealth } from "../../components/HealthMeter.tsx";
import { HighFiveButton } from "../../components/HighFive.tsx";
import { PlanOffers } from "../../components/PlanOffers.tsx";
import { PlanCards } from "../../components/Plans.tsx";
import { TimerCard } from "../../components/TimerCard.tsx";
import { ToCheckCard } from "../../components/ToCheckCard.tsx";
import { UpForGrabs } from "../../components/UpForGrabs.tsx";
import { Card, ChangedBy, Empty, ErrorNote, timeAgo } from "../../components/ui.tsx";
import { PausedLine } from "../../house/Pause.tsx";
import { api } from "../../lib/api.ts";
import { resetStore } from "../../lib/resetSession.ts";
import { useSession } from "../../lib/session.tsx";
import { hasStarted } from "../../lib/talkSession.ts";
import { useLoad } from "../../lib/useLoad.ts";
import { DinnerLine } from "../../meals/Tonight.tsx";
import { useDinners } from "../../meals/useDinners.ts";
import { JustOneLink } from "../../pages/JustOnePage.tsx";
import { Evening } from "../../today/Frame.tsx";
import { OtherEvenings } from "../../today/Lines.tsx";
import { rowsOf } from "../../today/Row.tsx";
import { useToday } from "../../today/TodayContext.tsx";
import { TimeButton, TonightRest } from "../../today/TonightList.tsx";

// The first page, under the mountain. The list is the evening Cody fitted to your time, the
// same one every theme shows. The greeting is on the sky, so the list starts at once.

export function SummaryPage() {
  return (
    <div className="page bm-summary">
      <Evening>
        <Tonight />
      </Evening>
    </div>
  );
}

function Tonight() {
  const { me } = useSession();
  const { evening } = useToday();
  const dinners = useDinners();
  const { data, error } = useLoad(() => api<Summary>("/summary"));
  const { data: areas } = useLoad(() => api<AreaWithHealth[]>("/areas"));
  const areaName = (id: number | null) => areas?.find((a) => a.id === id)?.name;
  const mine = rowsOf(evening.chores, evening.list);

  return (
    <>
      <ErrorNote error={error} />
      <TimerCard place="top" />
      <div className="today-own">
        <PausedLine today={evening.date} />
        <DinnerLine dinners={dinners} />
      </div>
      <AsksForMe />
      <Card title="Yours tonight" aside={<TimeButton />}>
        {mine.length === 0 && <Empty>Nothing on your list. Enjoy the couch.</Empty>}
        <ul className="rows bm-run">
          {mine.map(({ chore }) => (
            <ChoreRow key={chore.id} chore={chore} compact areaName={areaName(chore.areaId)} />
          ))}
        </ul>
        <div className="today-own">
          <TonightRest />
          <OtherEvenings />
        </div>
        <div className="button-row">
          {mine.some(({ item }) => !item.done) && <JustOneLink />}
          <Link to="/reset" className="secondary reset-link">
            {hasStarted(resetStore.read(me.id)) ? "Back to the reset" : "Plan the week"}
          </Link>
        </div>
      </Card>
      <GettingStarted />
      <ToCheckCard />
      <UpForGrabs tasks={data?.upForGrabs ?? []} areas={areas ?? []} />
      <div className="bm-plans">
        <PlanCards cards={data?.plans ?? []} />
      </div>
      <PlanOffers />
      <BriefCards />
      <TimerCard place="below" />
      <HouseHealth areas={areas} />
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
