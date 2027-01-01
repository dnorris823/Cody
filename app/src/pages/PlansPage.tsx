// The plans that are coming up, with what each one needs next. Going away is here too,
// because a trip is a plan.

import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { byPlanOrder, daysLeftLabel, isOver, overLabel } from "../../shared/plans.ts";
import { dueByLabel, isFinished } from "../../shared/tasks.ts";
import type { Chore, Plan } from "../../shared/types.ts";
import { Icon } from "../components/Icon.tsx";
import { PageHead, useRoomy } from "../components/PageFrame.tsx";
import { NewPlan, usePlanDrafting } from "../components/PlanDraft.tsx";
import { PlanProgress, planLink } from "../components/Plans.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { TemplatesSheet } from "../components/Templates.tsx";
import { ErrorNote } from "../components/ui.tsx";
import "../house/house.css";
import { GoingAway } from "../house/Pause.tsx";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { SmallPrint } from "../themes/SmallPrint.tsx";
import { PlanLine } from "../today/Coming.tsx";
import { Frame } from "../today/Frame.tsx";
import { Face, Heading } from "../today/parts.tsx";
import { useToday } from "../today/TodayContext.tsx";

interface PlansData {
  plans: Plan[];
  chores: Chore[];
}

export function PlansPage() {
  const { data, error } = useLoad<PlansData>(async () => {
    const [plans, chores] = await Promise.all([api<Plan[]>("/plans"), api<Chore[]>("/chores")]);
    return { plans, chores };
  });
  const navigate = useNavigate();
  const drafting = usePlanDrafting();
  const [sheet, setSheet] = useState<"plan" | "templates" | null>(null);
  const close = () => setSheet(null);
  return (
    <Frame name="plans">
      <PageHead
        title="Plans"
        actions={
          <>
            <button type="button" className="secondary" onClick={() => setSheet("templates")}>
              Templates
            </button>
            <button type="button" className="secondary" onClick={() => setSheet("plan")}>
              <Icon name="plus" size={18} />
              New plan
            </button>
          </>
        }
      />
      <div className="page-body">
        <ErrorNote error={error} />
        {data && <Plans {...data} />}
      </div>
      {sheet === "templates" && <TemplatesSheet onClose={close} />}
      {sheet === "plan" && (
        <Sheet title="New plan" onClose={close}>
          <NewPlan
            drafting={drafting}
            onLeave={close}
            onSaved={(plan) => navigate(planLink(plan.id))}
          />
        </Sheet>
      )}
    </Frame>
  );
}

function Plans({ plans, chores }: PlansData) {
  const roomy = useRoomy();
  const { evening } = useToday();
  const [showClosed, setShowClosed] = useState(false);
  const open = plans.filter((p) => p.closedAt === null);
  const closed = plans.filter((p) => p.closedAt !== null);
  return (
    <div className="page-split">
      <section>
        {open.length === 0 && (
          <>
            <p className="house-note">
              Make a plan for a trip, a birthday or a visit, with everything to do before it.
            </p>
            <SmallPrint name="plans" />
          </>
        )}
        {roomy ? (
          <div className="plan-cards">
            {open.map((plan) => (
              <PlanSheet key={plan.id} plan={plan} chores={chores} />
            ))}
          </div>
        ) : (
          open.map((plan) => <PlanLine key={plan.id} plan={plan} to={planLink(plan.id)} />)
        )}
      </section>
      <section>
        <Heading>Going away</Heading>
        <GoingAway today={evening.date} />
        {closed.length > 0 && (
          <>
            <button
              type="button"
              className="today-fold"
              aria-expanded={showClosed}
              onClick={() => setShowClosed(!showClosed)}
            >
              <span>Closed plans</span>
              <i className="rule" aria-hidden="true" />
              <Icon name="down" />
            </button>
            {showClosed &&
              closed.map((plan) => <PlanLine key={plan.id} plan={plan} to={planLink(plan.id)} />)}
          </>
        )}
      </section>
    </div>
  );
}

/** How many of a plan's tasks show here. The rest are on its own page. */
const TASKS_SHOWN = 5;

/** A plan on a wide page, with the tasks that come next. A click on one opens its card. */
function PlanSheet({ plan, chores }: { plan: Plan; chores: readonly Chore[] }) {
  const { evening, open } = useToday();
  const today = evening.date;
  const left = chores.filter((c) => c.plan?.id === plan.id && !isFinished(c)).sort(byPlanOrder);
  const more = left.length - TASKS_SHOWN;
  return (
    <section className="card plan-sheet">
      <div className="plan-sheet-head">
        <Link to={planLink(plan.id)} className="row-link">
          <b>{plan.title}</b>
        </Link>
        <span className="muted">{isOver(plan, today) ? "" : daysLeftLabel(plan, today)}</span>
      </div>
      {isOver(plan, today) && <p>{overLabel(plan)}</p>}
      <PlanProgress plan={plan} />
      <ul className="next-up">
        {left.slice(0, TASKS_SHOWN).map((task) => (
          <li key={task.id}>
            <button type="button" onClick={() => open({ kind: "chore", id: task.id })}>
              <Face id={task.effectiveAssigneeId} small />
              <span>{task.title}</span>
              <small>{dueByLabel(task, today)}</small>
            </button>
          </li>
        ))}
      </ul>
      <Link to={planLink(plan.id)} className="today-link">
        {more > 0 ? `${more} more on the plan` : "Open the plan"}
      </Link>
    </section>
  );
}
