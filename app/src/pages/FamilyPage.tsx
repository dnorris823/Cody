// The family's chores side by side: what is on each plate tonight (issue
// 178), and how the week splits (issue 176). It never ranks people, and it
// never shows how late a chore is (see DECISIONS.md). Calendar events stay
// out, because Cody can't tell whose event is whose.

import { Link } from "react-router";
import { minutesLabel } from "../../shared/estimate.ts";
import {
  GUESS_MINUTES,
  type Plate,
  type Share,
  type Split,
  split,
  tonight,
  weeklyLabel,
  wholePercents,
} from "../../shared/load.ts";
import { countChoresAndTasks, upForGrabs } from "../../shared/tasks.ts";
import type { Area, Chore } from "../../shared/types.ts";
import { OwnerPicker } from "../components/ChoreForms.tsx";
import { AskForHand, OpenHandoffs } from "../components/Handoffs.tsx";
import { UpForGrabs } from "../components/UpForGrabs.tsx";
import { Card, Empty, ErrorNote, Page, Person } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function FamilyPage() {
  const { users } = useSession();
  const { data, error } = useLoad(async () => {
    const [areas, chores] = await Promise.all([api<Area[]>("/areas"), api<Chore[]>("/chores")]);
    return { areas, chores };
  });
  const result = data
    ? split(
        data.chores,
        data.areas,
        users.map((u) => u.id),
      )
    : null;

  return (
    <Page
      title="Family"
      intro="What's on each plate tonight, how the week splits, and who owns each area."
      actions={<AskForHand />}
    >
      <ErrorNote error={error} />
      <OpenHandoffs />
      {data && result && (
        <>
          <Card title="Tonight">
            <ul className="plates">
              {tonight(
                data.chores,
                users.map((u) => u.id),
                (iso) => todayHere(new Date(iso)) === todayHere(),
              ).map((plate) => (
                <PlateRow key={plate.userId ?? "anyone"} plate={plate} />
              ))}
            </ul>
          </Card>
          <UpForGrabs tasks={upForGrabs(data.chores)} areas={data.areas} />
          <SplitCards areas={data.areas} result={result} />
        </>
      )}
    </Page>
  );
}

/** How the week splits, and who owns each area. A theme's own Family page shows these too. */
export function SplitCards({ areas, result }: { areas: Area[]; result: Split }) {
  return (
    <>
      <Card title="The split">
        {result.totalMinutes === 0 ? (
          <Empty>No repeating chores yet, so there is nothing to split.</Empty>
        ) : (
          <SplitBar shares={result.shares} />
        )}
        {result.guessed > 0 && (
          <p className="muted small split-note">
            {plural(result.guessed, "chore")} {result.guessed === 1 ? "has" : "have"} no time yet,
            so {result.guessed === 1 ? "it counts" : "each counts"} as {GUESS_MINUTES} min. Time a
            chore once and the split gets sharper.
          </p>
        )}
      </Card>
      <Card title="Areas" aside={<Link to="/chores?tab=areas">All areas</Link>}>
        {areas.length === 0 && <Empty>No areas yet. Add them on the Chores page.</Empty>}
        <ul className="rows area-loads">
          {[...areas]
            .map((area) => ({
              area,
              load: result.areas.find((a) => a.areaId === area.id),
            }))
            .sort((a, b) => (b.load?.minutes ?? 0) - (a.load?.minutes ?? 0))
            .map(({ area, load }) => (
              <li key={area.id} className="area-load">
                <div className="area-load-main">
                  <Link to={`/chores/areas/${area.id}`} className="area-load-name">
                    {area.name}
                  </Link>
                  <span className="muted small">
                    {load && load.chores > 0
                      ? `${plural(load.chores, "chore")}, ${weeklyLabel(load.minutes)}`
                      : "No repeating chores"}
                  </span>
                </div>
                <OwnerPicker area={area} />
              </li>
            ))}
        </ul>
      </Card>
    </>
  );
}

/** One bar in each person's colour, and the minutes behind each share. */
function SplitBar({ shares }: { shares: Share[] }) {
  const { userById } = useSession();
  // Labels add up to 100. The bar keeps the exact widths.
  const whole = wholePercents(shares.map((s) => s.share));
  const name = (s: Share) => (s.userId === null ? "Nobody" : userById(s.userId)?.name);
  return (
    <>
      <div
        className="split-bar"
        role="img"
        aria-label={shares.map((s, i) => `${name(s)} ${whole[i]}%`).join(", ")}
      >
        {shares
          .filter((s) => s.share > 0)
          .map((s) => (
            <span
              key={s.userId ?? "nobody"}
              className={s.userId === null ? "nobody" : undefined}
              style={{
                width: `${s.share * 100}%`,
                ...(s.userId === null ? {} : { background: userById(s.userId)?.color }),
              }}
            />
          ))}
      </div>
      <ul className="split-legend">
        {shares.map((s, i) => (
          <li key={s.userId ?? "nobody"} className="split-row">
            {s.userId === null ? (
              <span className="person sm muted">Nobody</span>
            ) : (
              <Person user={userById(s.userId)} size="sm" />
            )}
            <span className="muted small">
              {s.chores === 0 ? "No repeating chores" : weeklyLabel(s.minutes)}
            </span>
            <strong>{whole[i]}%</strong>
          </li>
        ))}
      </ul>
    </>
  );
}

/** One person's evening: what's left, roughly how long, and what they already did. */
function PlateRow({ plate }: { plate: Plate }) {
  const { userById } = useSession();
  const left =
    plate.due.length === 0
      ? "Nothing left tonight"
      : `${countChoresAndTasks(plate.due)}, about ${minutesLabel(plate.minutes)}`;
  return (
    <li className="plate">
      <div className="plate-head">
        {plate.userId === null ? (
          <span className="person sm muted">Anyone</span>
        ) : (
          <Person user={userById(plate.userId)} size="sm" />
        )}
        <span className="muted small">{left}</span>
        {plate.doneToday > 0 && <span className="tag fresh">{plate.doneToday} done today</span>}
      </div>
      {plate.due.length > 0 && (
        <ul className="plate-chores">
          {plate.due.map((c) => (
            <li key={c.id}>
              <Link to={`/chores/${c.id}`}>{c.title}</Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
