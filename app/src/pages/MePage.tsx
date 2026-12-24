import { Link } from "react-router";
import { isFinished } from "../../shared/tasks.ts";
import type { Area, Chore, DoneTotals, Points } from "../../shared/types.ts";
import { ChoreRow } from "../components/ChoreRow.tsx";
import { OwnedPerks } from "../components/OwnedPerks.tsx";
import { Card, Empty, ErrorNote, Page, Person, timeAgo } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { useSession, useShowsPoints } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";

export function MePage() {
  const { me } = useSession();
  const showPoints = useShowsPoints();
  const { data, error } = useLoad(async () => {
    const [areas, chores, totals, highFives] = await Promise.all([
      api<Area[]>("/areas"),
      api<Chore[]>("/chores"),
      api<DoneTotals>("/me/done"),
      api<{ thisWeek: number }>("/me/high-fives"),
    ]);
    return { areas, chores, totals, highFives };
  });
  const myAreas = data?.areas.filter((a) => a.ownerId === me.id) ?? [];
  const myChores =
    data?.chores.filter((c) => c.effectiveAssigneeId === me.id && !isFinished(c)) ?? [];

  return (
    <Page title="Me">
      <ErrorNote error={error} />
      {/* Two columns that stack on their own, so no card stretches to match the
          one beside it: who you are and what you do on the left, your points
          and perks on the right. One column on a phone, in that order. With points
          off there is nothing for the right, so it is one column everywhere. */}
      <div className={showPoints ? "me-layout" : undefined}>
        <div className="me-main">
          <Card title="Profile">
            <dl className="facts">
              <div>
                <dt>Name</dt>
                <dd>
                  <Person user={me} />
                </dd>
              </div>
              <div>
                <dt>Signs in as</dt>
                <dd>{me.tailscaleLogin ?? "Not linked"}</dd>
              </div>
              <div>
                <dt>Areas</dt>
                <dd>{myAreas.length ? myAreas.map((a) => a.name).join(", ") : "None"}</dd>
              </div>
            </dl>
          </Card>
          <Card title="My totals">
            {/* Totals that only go up. Never a streak or a missed count (see DECISIONS.md).
                High fives count since Monday, like "Done this week" on the summary page. */}
            <dl className="totals">
              <div>
                <dt>Done this month</dt>
                <dd>{data?.totals.thisMonth ?? "–"}</dd>
              </div>
              <div>
                <dt>Done all time</dt>
                <dd>{data?.totals.allTime ?? "–"}</dd>
              </div>
              <div>
                <dt>High fives this week</dt>
                <dd>{data?.highFives.thisWeek ?? "–"}</dd>
              </div>
            </dl>
          </Card>
          <Card title="All my chores and tasks">
            {data && myChores.length === 0 && <Empty>Nothing to do yet.</Empty>}
            <ul className="rows">
              {myChores.map((chore) => (
                <ChoreRow key={chore.id} chore={chore} compact />
              ))}
            </ul>
          </Card>
        </div>
        {showPoints && <MyPoints />}
      </div>
    </Page>
  );
}

/** What this person has earned, and the perks they own. */
function MyPoints() {
  const { me } = useSession();
  const { data, error } = useLoad(() => api<Points>("/points"));
  const balance = data?.balances.find((b) => b.userId === me.id)?.points ?? 0;
  return (
    <div className="me-side">
      <ErrorNote error={error} />
      <Card title="My points" aside={<Link to="/perks">Spend points</Link>}>
        <p className="balance">
          {balance} <small>points</small>
        </p>
        {data && data.recent.length === 0 && (
          <Empty>Mark a chore done to earn points. Tap the points on any chore to see why.</Empty>
        )}
        <ul className="feed">
          {data?.recent.map((entry) => (
            <li key={entry.id}>
              <strong>{entry.amount > 0 ? `+${entry.amount}` : entry.amount}</strong>
              <span>{entry.choreTitle ?? entry.perkTitle ?? entry.reason}</span>
              <time dateTime={entry.createdAt}>{timeAgo(entry.createdAt)}</time>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="My perks" aside={<Link to="/perks">Buy perks</Link>}>
        <OwnedPerks />
      </Card>
    </div>
  );
}
