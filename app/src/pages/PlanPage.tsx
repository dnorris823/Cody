// One plan's page, at /plans/:id (issue 201): the day, how far along it is, and
// every task in date order.

import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  byPlanOrder,
  daysLeftLabel,
  isOver,
  PLAN_KIND_LABEL,
  planDates,
  removePlanQuestion,
} from "../../shared/plans.ts";
import type { Chore, Plan } from "../../shared/types.ts";
import { ClosePlan } from "../components/ClosePlan.tsx";
import { MadeNote } from "../components/Made.tsx";
import { AddPlanTask, PlanForm } from "../components/PlanForms.tsx";
import { MovedEvent } from "../components/PlanOffers.tsx";
import { PlanOver, PlanProgress, PlanTaskRow } from "../components/Plans.tsx";
import { RecentChanges } from "../components/RecentChanges.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { SaveTemplate } from "../components/Templates.tsx";
import { Card, Empty, ErrorNote, Page } from "../components/ui.tsx";
import { GoingAway } from "../house/Pause.tsx";
import { api, send } from "../lib/api.ts";
import { todayHere } from "../lib/points.ts";
import { useShowsPoints } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";

const BACK = { to: "/plans", label: "Plans" };

export function PlanPage() {
  const planId = Number(useParams().id);
  const { data, error } = useLoad(
    async () => {
      const [plans, chores] = await Promise.all([api<Plan[]>("/plans"), api<Chore[]>("/chores")]);
      return {
        plan: plans.find((p) => p.id === planId) ?? null,
        tasks: chores.filter((c) => c.plan?.id === planId).sort(byPlanOrder),
      };
    },
    { key: String(planId) },
  );

  if (!data?.plan) {
    return (
      <Page title="Plan" back={BACK}>
        <ErrorNote error={error} />
        {data && <Empty>This plan isn't here. Someone may have removed it.</Empty>}
      </Page>
    );
  }
  return <PlanDetails plan={data.plan} tasks={data.tasks} />;
}

function PlanDetails({ plan, tasks }: { plan: Plan; tasks: Chore[] }) {
  const navigate = useNavigate();
  const showPoints = useShowsPoints();
  const [open, setOpen] = useState<"add" | "change" | "template" | "close" | null>(null);
  const [kept, setKept] = useState<string | null>(null);
  const { error, busy, submit } = useSubmit();
  const close = () => setOpen(null);
  const closed = plan.closedAt !== null;
  const over = !closed && isOver(plan, todayHere());

  async function remove() {
    if (!window.confirm(removePlanQuestion(plan, showPoints))) return;
    if (await submit(() => send("DELETE", `/plans/${plan.id}`))) navigate(BACK.to);
  }

  return (
    <Page
      title={plan.title}
      // A closed plan can't change.
      rename={closed ? undefined : { path: `/plans/${plan.id}`, field: "title" }}
      intro={`${PLAN_KIND_LABEL[plan.kind]}, ${planDates(plan)}`}
      back={BACK}
      actions={
        !closed && (
          <div className="chores-actions">
            <button type="button" className="secondary" onClick={() => setOpen("add")}>
              Add a task
            </button>
            <button type="button" className="secondary" onClick={() => setOpen("change")}>
              Change the plan
            </button>
          </div>
        )
      }
    >
      <div className="page-split">
        <div className="stack">
          <MovedEvent plan={plan} />
          <Card title={closed ? "Closed" : daysLeftLabel(plan, todayHere())}>
            {closed && (
              <p className="muted small">
                To open it again, undo it on the <Link to="/history">History</Link> page.
              </p>
            )}
            {over && <PlanOver plan={plan} onSettle={() => setOpen("close")} />}
            <PlanProgress plan={plan} />
            {tasks.length === 0 ? (
              <Empty>
                {closed ? "No tasks." : "No tasks yet. Add the first thing that has to happen."}
              </Empty>
            ) : (
              <ul className="rows">
                {tasks.map((task) => (
                  <PlanTaskRow key={task.id} chore={task} counted />
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="stack">
          {plan.kind === "trip" && !closed && !over && (
            <Card title="While you're away">
              <GoingAway today={todayHere()} trip={plan} />
            </Card>
          )}
          <MadeNote kind="plan" item={plan} />
          <RecentChanges entity="plan" id={plan.id} />
          <ErrorNote error={error} />
          {kept && (
            <p className="muted small" role="status">
              {kept}
            </p>
          )}
          <div className="button-row">
            {tasks.length > 0 && (
              <button type="button" className="secondary" onClick={() => setOpen("template")}>
                Save as a template
              </button>
            )}
            <button type="button" className="secondary danger" onClick={remove} disabled={busy}>
              Remove this plan
            </button>
          </div>
        </div>
      </div>

      {open === "add" && (
        <Sheet title={`Add a task to ${plan.title}`} onClose={close}>
          <AddPlanTask plan={plan} />
        </Sheet>
      )}
      {open === "close" && <ClosePlan plan={plan} onClose={close} />}
      {open === "template" && (
        <Sheet title="Save as a template" onClose={close}>
          <SaveTemplate
            plan={plan}
            onSaved={(message) => {
              setKept(message);
              close();
            }}
          />
        </Sheet>
      )}
      {open === "change" && (
        <Sheet title="Change the plan" onClose={close}>
          <PlanForm plan={plan} onSaved={close} />
        </Sheet>
      )}
    </Page>
  );
}
