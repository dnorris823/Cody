import type { Area, Chore, DoneTotals } from "../../shared/types.ts";
import { ChoreRow } from "../components/ChoreRow.tsx";
import { Card, Empty, ErrorNote, Page, Person } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";

export function MePage() {
  const { me } = useSession();
  const { data, error } = useLoad(async () => {
    const [areas, chores, totals] = await Promise.all([
      api<Area[]>("/areas"),
      api<Chore[]>("/chores"),
      api<DoneTotals>("/me/done"),
    ]);
    return { areas, chores, totals };
  });
  const myAreas = data?.areas.filter((a) => a.ownerId === me.id) ?? [];
  const myChores = data?.chores.filter((c) => c.effectiveAssigneeId === me.id) ?? [];

  return (
    <Page title="Me">
      <ErrorNote error={error} />
      <div className="grid two">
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
        <Card title="Chores done">
          {/* Totals that only go up. Never a streak or a missed count (see DECISIONS.md). */}
          <dl className="totals">
            <div>
              <dt>This month</dt>
              <dd>{data?.totals.thisMonth ?? "–"}</dd>
            </div>
            <div>
              <dt>All time</dt>
              <dd>{data?.totals.allTime ?? "–"}</dd>
            </div>
          </dl>
        </Card>
        <Card title="All my chores">
          {data && myChores.length === 0 && <Empty>No chores yet.</Empty>}
          <ul className="rows">
            {myChores.map((chore) => (
              <ChoreRow key={chore.id} chore={chore} compact />
            ))}
          </ul>
        </Card>
      </div>
    </Page>
  );
}
