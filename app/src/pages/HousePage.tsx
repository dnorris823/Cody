// The house: who looks after what, the plans, and a link to everything else
// (docs/redesign/README.md). Pages with nav: "house" in registry.tsx are listed here.

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import type { AreaWithHealth, Chore, Plan, Points } from "../../shared/types.ts";
import { AddArea } from "../components/ChoreForms.tsx";
import { Icon } from "../components/Icon.tsx";
import { NewPlan, usePlanDrafting } from "../components/PlanDraft.tsx";
import { planLink } from "../components/Plans.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { TemplatesSheet } from "../components/Templates.tsx";
import { TimerCard } from "../components/TimerCard.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { Areas } from "../house/Areas.tsx";
import "../house/house.css";
import { GoingAway } from "../house/Pause.tsx";
import { api } from "../lib/api.ts";
import { useSession, useShowsPoints } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { usePages } from "../lib/usePages.ts";
import { PlanLine } from "../today/Coming.tsx";
import { Frame } from "../today/Frame.tsx";
import { Heading } from "../today/parts.tsx";
import { useToday } from "../today/TodayContext.tsx";

interface HouseData {
  areas: AreaWithHealth[];
  chores: Chore[];
  plans: Plan[];
}

export function HousePage() {
  const { data, error } = useLoad<HouseData>(async () => {
    const [areas, chores, plans] = await Promise.all([
      api<AreaWithHealth[]>("/areas"),
      api<Chore[]>("/chores"),
      api<Plan[]>("/plans"),
    ]);
    return { areas, chores, plans };
  });
  return (
    <Frame name="house">
      <h1 className="sr-only">House</h1>
      <ErrorNote error={error} />
      {data && <House data={data} />}
    </Frame>
  );
}

function House({ data: { areas, chores, plans } }: { data: HouseData }) {
  const { me } = useSession();
  const { evening } = useToday();
  const navigate = useNavigate();
  const drafting = usePlanDrafting();
  const { hash } = useLocation();
  const [sheet, setSheet] = useState<"area" | "plan" | "templates" | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const close = () => setSheet(null);
  const closed = plans.filter((p) => p.closedAt !== null);
  const shown = [...plans.filter((p) => p.closedAt === null), ...(showClosed ? closed : [])];
  // An old link to the Plans tab.
  useEffect(() => {
    if (hash === "#plans") document.getElementById("plans")?.scrollIntoView();
  }, [hash]);

  return (
    <>
      <div className="house-columns">
        <section>
          <Areas areas={areas} chores={chores} onAdd={() => setSheet("area")} />
        </section>
        <section>
          <div id="plans">
            <Heading
              aside={
                <button type="button" className="today-link" onClick={() => setSheet("plan")}>
                  <Icon name="plus" size={18} />
                  New plan
                </button>
              }
            >
              Plans
            </Heading>
            {shown.length === 0 && (
              <p className="house-note">
                Make one for a trip, a birthday or a visit, with everything to do before it.
              </p>
            )}
            {shown.map((plan) => (
              <PlanLine key={plan.id} plan={plan} to={planLink(plan.id)} />
            ))}
            <div className="house-row">
              <button type="button" className="today-link" onClick={() => setSheet("templates")}>
                Templates
              </button>
              {closed.length > 0 && (
                <button
                  type="button"
                  className="today-link"
                  aria-expanded={showClosed}
                  onClick={() => setShowClosed(!showClosed)}
                >
                  {showClosed ? "Hide the closed ones" : "Closed plans"}
                </button>
              )}
            </div>
          </div>
          <Heading>Going away</Heading>
          <GoingAway today={evening.date} />
          <div className="house-card">
            <TimerCard place="top" />
            <TimerCard place="below" />
          </div>
          <Heading>Everything else</Heading>
          <Links />
          <p className="house-note">
            Signed in as <b>{me.name}</b>
          </p>
        </section>
      </div>
      {sheet === "area" && (
        <Sheet title="Add an area" onClose={close} side>
          <AddArea onAdded={close} />
        </Sheet>
      )}
      {sheet === "templates" && <TemplatesSheet onClose={close} />}
      {sheet === "plan" && (
        <Sheet title="New plan" onClose={close}>
          <NewPlan drafting={drafting} onSaved={(plan) => navigate(planLink(plan.id))} />
        </Sheet>
      )}
    </>
  );
}

/** Every page that isn't in the bar. */
function Links() {
  const { me } = useSession();
  const showPoints = useShowsPoints();
  const { data: points } = useLoad(async () => (showPoints ? api<Points>("/points") : null), {
    key: String(showPoints),
  });
  const balance = points?.balances.find((b) => b.userId === me.id)?.points;
  return (
    <ul className="house-links">
      {usePages()
        .filter((p) => p.nav === "house")
        .map((p) => (
          <li key={p.path}>
            <Link to={p.path}>
              <Icon name={p.icon} />
              <span>
                <b>{p.title}</b>
                <small>
                  {p.path === "/perks" && balance !== undefined
                    ? `You have ${balance} ${balance === 1 ? "point" : "points"} to spend`
                    : p.description}
                </small>
              </span>
            </Link>
          </li>
        ))}
    </ul>
  );
}
