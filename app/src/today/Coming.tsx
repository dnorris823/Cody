import { Link } from "react-router";
import { dueByLabel } from "../../shared/tasks.ts";
import type { Chore, PlanCard } from "../../shared/types.ts";
import { PlanCards, planLink } from "../components/Plans.tsx";
import { Row } from "./Row.tsx";
import { useToday } from "./TodayContext.tsx";
import { shortParts } from "./words.ts";

// Under the days: the plans, and the tasks nobody has yet.

/** One line for each plan. One that is over gets its card, which asks what to do with the rest. */
export function PlanLines({ plans }: { plans: readonly PlanCard[] }) {
  return (
    <>
      <PlanCards cards={plans.filter((p) => p.over)} />
      {plans
        .filter((p) => !p.over)
        .map(({ plan, ready, more }) => {
          const { date } = shortParts(plan.eventOn);
          const month = new Date(`${plan.eventOn}T12:00:00Z`).toLocaleDateString("en-US", {
            month: "short",
            timeZone: "UTC",
          });
          const now = ready.length + more;
          return (
            <Link key={plan.id} to={planLink(plan.id)} className="plan-line">
              <span className="day-name">
                <b>{month}</b>
                <small>{date}</small>
              </span>
              <span>
                <b>{plan.title}</b>
                <small>
                  {plan.tasks === 0
                    ? "No tasks yet"
                    : `${plan.done} of ${plan.tasks} done${now > 0 ? `, ${now} for you now` : ""}`}
                </small>
              </span>
              <span className="plan-bar" aria-hidden="true">
                <i style={{ transform: `scaleX(${plan.tasks ? plan.done / plan.tasks : 0})` }} />
              </span>
            </Link>
          );
        })}
    </>
  );
}

/** Tasks nobody owns that somebody could take. What is due tonight is in the top half. */
export function NobodyHas({ tasks }: { tasks: readonly Chore[] }) {
  const { evening, busy, change } = useToday();
  const tonight = new Set(
    [...evening.anyone, ...evening.list, ...evening.others.flatMap((o) => o.list)].map(
      (t) => t.choreId,
    ),
  );
  const free = tasks.filter((t) => !tonight.has(t.id));
  if (free.length === 0) return null;
  return (
    <section className="nobody-has">
      <h3>Nobody has these yet</h3>
      <ul className="rows">
        {free.map((task) => {
          const due = dueByLabel(task, evening.date);
          return (
            <Row
              key={task.id}
              chore={task}
              minutes={false}
              action={
                <>
                  {due && <span>{due.replace(/^Due /, "by ")}</span>}
                  <button
                    type="button"
                    className="today-link"
                    disabled={busy}
                    aria-label={`I'll take "${task.title}"`}
                    onClick={() =>
                      void change({
                        method: "POST",
                        path: `/chores/${task.id}/take`,
                        text: `"${task.title}" is yours.`,
                      })
                    }
                  >
                    I'll take it
                  </button>
                </>
              }
            />
          );
        })}
      </ul>
    </section>
  );
}
