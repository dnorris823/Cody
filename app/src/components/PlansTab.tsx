// The Plans tab on the Chores page (issue 201): every open plan, soonest first.

import { useState } from "react";
import { Link } from "react-router";
import { daysLeftLabel, PLAN_KIND_LABEL, planDates } from "../../shared/plans.ts";
import type { Plan } from "../../shared/types.ts";
import { todayHere } from "../lib/points.ts";
import { Icon } from "./Icon.tsx";
import { PlanProgress, planLink } from "./Plans.tsx";
import { Card, Empty } from "./ui.tsx";

const SHOW = { open: "Open", closed: "Closed", all: "All" } as const;
type Show = keyof typeof SHOW;

export function PlansTab({ plans, loaded }: { plans: readonly Plan[]; loaded: boolean }) {
  // Not kept between visits, so the tab always opens on what is coming up.
  const [show, setShow] = useState<Show>("open");
  const shown = plans.filter((p) => show === "all" || (p.closedAt === null) === (show === "open"));
  const today = todayHere();

  return (
    <Card>
      <div className="chore-toolbar">
        <label>
          Show
          <select id="plans-show" value={show} onChange={(e) => setShow(e.target.value as Show)}>
            {(Object.keys(SHOW) as Show[]).map((key) => (
              <option key={key} value={key}>
                {SHOW[key]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {loaded && shown.length === 0 ? (
        <Empty>
          {show === "closed"
            ? "No closed plans."
            : "Nothing planned. Make a plan for a trip, a birthday or a visit."}
        </Empty>
      ) : (
        <ul className="rows area-list">
          {shown.map((plan) => (
            <li key={plan.id} className="area-row">
              <div className="area-row-head">
                <Link to={planLink(plan.id)} className="row-link">
                  <strong>{plan.title}</strong>
                  <Icon name="forward" size={16} />
                </Link>
                <span className="tag">
                  {plan.closedAt === null ? daysLeftLabel(plan, today) : "Closed"}
                </span>
              </div>
              <span className="muted small area-row-about">
                {PLAN_KIND_LABEL[plan.kind]}, {planDates(plan)}
              </span>
              {plan.tasks === 0 ? (
                <span className="muted small">No tasks yet</span>
              ) : (
                <PlanProgress plan={plan} />
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
