import { Link } from "react-router";
import type { AreaWithHealth, Summary } from "../../shared/types.ts";
import { ChoreRow } from "../components/ChoreRow.tsx";
import { AsksForMe } from "../components/Handoffs.tsx";
import { HouseHealth } from "../components/HealthMeter.tsx";
import { HighFiveButton } from "../components/HighFive.tsx";
import { TidyingNow } from "../components/TidyingNow.tsx";
import { TimerCard } from "../components/TimerCard.tsx";
import { Card, Empty, ErrorNote, Page, Person, timeAgo } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { useLook } from "../themes/LookProvider.tsx";
import { JustOneLink } from "./JustOnePage.tsx";

function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function SummaryPage() {
  const { me, users, userById } = useSession();
  const { touches } = useLook();
  const hour = new Date().getHours();
  const hello = touches.greeting?.(hour) ?? greeting(hour);
  const { data, error } = useLoad(() => api<Summary>("/summary"));
  const { data: areas } = useLoad(() => api<AreaWithHealth[]>("/areas"));
  const areaName = (id: number | null) => areas?.find((a) => a.id === id)?.name;
  const wins = new Map(data?.doneThisWeek.map((w) => [w.userId, w.count]));
  const most = Math.max(1, ...wins.values());
  const points = new Map(data?.points.map((p) => [p.userId, p.points]));
  const richest = Math.max(1, ...points.values());

  return (
    <Page title={`${hello}, ${me.name}`}>
      <ErrorNote error={error} />
      <TimerCard />
      <AsksForMe />
      {data && <TidyingNow chores={data.dueForMe} />}
      <div className="grid two">
        <Card
          title="Yours tonight"
          aside={
            data && data.minimum.total > 0 ? (
              <span className="tag minimum">
                Minimum {data.minimum.done} of {data.minimum.total}
              </span>
            ) : null
          }
        >
          {data && data.minimum.total > 0 && data.minimum.done === data.minimum.total && (
            <p className="win">Minimum done. The rest can wait.</p>
          )}
          {data && data.dueForMe.length === 0 && (
            <Empty>Nothing on your list. Enjoy the couch.</Empty>
          )}
          <ul className="rows">
            {data?.dueForMe.map((chore) => (
              <ChoreRow key={chore.id} chore={chore} compact areaName={areaName(chore.areaId)} />
            ))}
          </ul>
          {data && data.dueForMe.length > 0 && <JustOneLink />}
        </Card>

        <Card title="Done this week">
          <ul className="wins">
            {users.map((user) => {
              const count = wins.get(user.id) ?? 0;
              return (
                <li key={user.id}>
                  <Person user={user} />
                  <span className="bar">
                    <span style={{ width: `${(count / most) * 100}%`, background: user.color }} />
                  </span>
                  <strong>{count}</strong>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card title="Points">
          <ul className="wins points">
            {users.map((user) => {
              const balance = points.get(user.id) ?? 0;
              return (
                <li key={user.id}>
                  <Person user={user} />
                  <span className="bar">
                    <span
                      style={{
                        width: `${(Math.max(0, balance) / richest) * 100}%`,
                        background: user.color,
                      }}
                    />
                  </span>
                  <strong>{balance}</strong>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <HouseHealth areas={areas} />

      <Card title="Recently" aside={<Link to="/history">All history</Link>}>
        {data && data.recent.length === 0 && <Empty>Nothing has happened yet.</Empty>}
        <ul className="feed">
          {data?.recent.map((entry) => (
            <li key={entry.id}>
              {entry.via === "system" ? (
                <span className="person sm muted">Setup</span>
              ) : (
                <Person user={userById(entry.actorId)} size="sm" />
              )}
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
