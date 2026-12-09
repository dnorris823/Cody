// How the chore work splits across the family (issue 176). The page answers
// one question: is the work split fairly? It never ranks people, and it never
// counts what someone hasn't done yet (see DECISIONS.md).

import { Link } from "react-router";
import { GUESS_MINUTES, type Share, split, weeklyLabel, wholePercents } from "../../shared/load.ts";
import type { Area, Chore } from "../../shared/types.ts";
import { OwnerPicker } from "../components/ChoreForms.tsx";
import { AskForHand, OpenHandoffs } from "../components/Handoffs.tsx";
import { Card, Empty, ErrorNote, Page, Person } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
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
      intro="How the week's chores split, who owns each area, and who is covering for whom."
      actions={<AskForHand />}
    >
      <ErrorNote error={error} />
      <OpenHandoffs />
      {data && result && (
        <>
          <Card title="The split">
            {result.totalMinutes === 0 ? (
              <Empty>No repeating chores yet, so there is nothing to split.</Empty>
            ) : (
              <SplitBar shares={result.shares} />
            )}
            {result.guessed > 0 && (
              <p className="muted small split-note">
                {plural(result.guessed, "chore")} {result.guessed === 1 ? "has" : "have"} no time
                yet, so {result.guessed === 1 ? "it counts" : "each counts"} as {GUESS_MINUTES} min.
                Time a chore once and the split gets sharper.
              </p>
            )}
          </Card>
          <Card title="Areas" aside={<Link to="/chores?tab=areas">All areas</Link>}>
            {data.areas.length === 0 && <Empty>No areas yet. Add them on the Chores page.</Empty>}
            <ul className="rows area-loads">
              {[...data.areas]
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
      )}
    </Page>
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
