import type { Area, Chore, Summary } from "../../shared/types.ts";
import { TidyingNow } from "../components/TidyingNow.tsx";
import { Card, ErrorNote, Page, Person } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";

export function FamilyPage() {
  const { users } = useSession();
  const { data, error } = useLoad(async () => {
    const [areas, chores, summary] = await Promise.all([
      api<Area[]>("/areas"),
      api<Chore[]>("/chores"),
      api<Summary>("/summary"),
    ]);
    return { areas, chores, summary };
  });

  return (
    <Page title="Family" intro="Who owns what, and what's on each plate.">
      <ErrorNote error={error} />
      {data && <TidyingNow chores={data.chores} />}
      <div className="grid two">
        {users.map((user) => {
          const areas = data?.areas.filter((a) => a.ownerId === user.id) ?? [];
          const due = data?.chores.filter((c) => c.due && c.effectiveAssigneeId === user.id) ?? [];
          const wins = data?.summary.doneThisWeek.find((w) => w.userId === user.id)?.count ?? 0;
          return (
            <Card key={user.id} title={<Person user={user} />}>
              <dl className="facts">
                <div>
                  <dt>Areas</dt>
                  <dd>{areas.length ? areas.map((a) => a.name).join(", ") : "None"}</dd>
                </div>
                <div>
                  <dt>Due now</dt>
                  <dd>{due.length}</dd>
                </div>
                <div>
                  <dt>Done this week</dt>
                  <dd>{wins}</dd>
                </div>
              </dl>
            </Card>
          );
        })}
      </div>
    </Page>
  );
}
