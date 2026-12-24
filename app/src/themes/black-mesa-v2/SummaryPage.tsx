import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { AreaWithHealth, Chore, Summary } from "../../../shared/types.ts";
import { BriefCards } from "../../components/BriefCards.tsx";
import { ChoreRow } from "../../components/ChoreRow.tsx";
import { GettingStarted } from "../../components/GettingStarted.tsx";
import { AsksForMe } from "../../components/Handoffs.tsx";
import { HouseHealth } from "../../components/HealthMeter.tsx";
import { HighFiveButton } from "../../components/HighFive.tsx";
import { PlanOffers } from "../../components/PlanOffers.tsx";
import { PlanCards } from "../../components/Plans.tsx";
import { TidyingNow } from "../../components/TidyingNow.tsx";
import { TimerCard } from "../../components/TimerCard.tsx";
import { ToCheckCard } from "../../components/ToCheckCard.tsx";
import { UpForGrabs } from "../../components/UpForGrabs.tsx";
import { Card, ChangedBy, Empty, ErrorNote, timeAgo } from "../../components/ui.tsx";
import { api } from "../../lib/api.ts";
import { resetStore } from "../../lib/resetSession.ts";
import { useSession } from "../../lib/session.tsx";
import { hasStarted } from "../../lib/talkSession.ts";
import { useLoad } from "../../lib/useLoad.ts";
import { JustOneLink } from "../../pages/JustOnePage.tsx";
import { onChoreDone } from "../justDone.tsx";

// Summary, under the mountain. It has everything the app's own Summary has. The
// greeting is on the sky, so the list starts at once.

/**
 * The list, with what was just done kept in its place. The server drops a chore
 * the moment it is done, which would take the switch away mid-throw, and the
 * undo with it. A chore that comes back, or another visit, clears it.
 */
function useKept(due: Chore[] | undefined, me: number): Chore[] | undefined {
  const [kept, setKept] = useState<ReadonlyMap<number, Chore>>(new Map());
  const order = useRef<number[]>([]);
  const seen = useRef(new Map<number, Chore>());
  for (const chore of due ?? []) {
    seen.current.set(chore.id, chore);
    if (!order.current.includes(chore.id)) order.current.push(chore.id);
  }
  useEffect(
    () =>
      onChoreDone((id) => {
        const chore = seen.current.get(id);
        if (!chore) return;
        const done = { ...chore, due: false, lastDoneAt: new Date().toISOString(), lastDoneBy: me };
        setKept((now) => new Map(now).set(id, done));
      }),
    [me],
  );
  useEffect(() => {
    if (!due) return;
    // Undone, so it is due again and the server's copy is the true one.
    setKept((now) => {
      const next = new Map([...now].filter(([id]) => !due.some((c) => c.id === id)));
      return next.size === now.size ? now : next;
    });
  }, [due]);
  if (!due) return undefined;
  const live = new Map(due.map((c) => [c.id, c]));
  return order.current.flatMap((id) => kept.get(id) ?? live.get(id) ?? []);
}

export function SummaryPage() {
  const { me, users } = useSession();
  const { data, error } = useLoad(() => api<Summary>("/summary"));
  const { data: areas } = useLoad(() => api<AreaWithHealth[]>("/areas"));
  const areaName = (id: number | null) => areas?.find((a) => a.id === id)?.name;
  const list = useKept(data?.dueForMe, me.id);
  const wins = new Map(data?.doneThisWeek.map((w) => [w.userId, w.count]));
  const evening = new Date().getHours() >= 17;

  return (
    <div className="page bm-summary">
      <ErrorNote error={error} />
      <TimerCard place="top" />
      <AsksForMe />
      <Card
        title={evening ? "Yours tonight" : "Yours today"}
        aside={
          data && data.minimum.total > 0 ? (
            <span className="bm-count">
              Minimum {data.minimum.done} of {data.minimum.total}
            </span>
          ) : null
        }
      >
        {list?.length === 0 && <Empty>Nothing on your list. Enjoy the couch.</Empty>}
        <ul className="rows bm-run">
          {list?.map((chore) => (
            <ChoreRow key={chore.id} chore={chore} compact areaName={areaName(chore.areaId)} />
          ))}
        </ul>
        <div className="button-row">
          {data && data.dueForMe.length > 0 && <JustOneLink />}
          <Link to="/reset" className="secondary reset-link">
            {hasStarted(resetStore.read(me.id)) ? "Back to the reset" : "Plan the week"}
          </Link>
        </div>
      </Card>
      <GettingStarted />
      <ToCheckCard />
      {data && <TidyingNow chores={data.dueForMe} />}
      <UpForGrabs tasks={data?.upForGrabs ?? []} areas={areas ?? []} />
      <div className="bm-plans">
        <PlanCards cards={data?.plans ?? []} />
      </div>
      <PlanOffers />
      <BriefCards />
      <Card title="Done this week">
        <ul className="bm-tally">
          {users.map((user) => {
            const count = wins.get(user.id) ?? 0;
            return (
              <li key={user.id}>
                <span>{user.name}</span>
                {/* One fuse for each chore. */}
                <span aria-hidden="true">
                  {Array.from({ length: Math.min(count, 40) }, (_, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: the fuses never reorder
                    <i key={i} style={{ background: user.color }} />
                  ))}
                </span>
                <strong>{count}</strong>
              </li>
            );
          })}
        </ul>
      </Card>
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
    </div>
  );
}
