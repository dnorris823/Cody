// Plans on screen (issue 201): the Summary card, a task's row inside a plan,
// and the progress bar.

import { useState } from "react";
import { Link } from "react-router";
import { daysLeftLabel, isLeftover, offsetLabel, overLabel } from "../../shared/plans.ts";
import { dueByLabel, isFinished, isUnowned } from "../../shared/tasks.ts";
import type { Chore, Plan, PlanCard } from "../../shared/types.ts";
import { notifyChanged } from "../lib/api.ts";
import { isLate, stateClass } from "../lib/late.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { DoneMark, useJustDone } from "../themes/justDone.tsx";
import { CheckButton, choreLink, LastDone } from "./ChoreRow.tsx";
import { ClosePlan } from "./ClosePlan.tsx";
import { Icon } from "./Icon.tsx";
import { TakeButton } from "./UpForGrabs.tsx";
import { Card, Empty } from "./ui.tsx";
import { WaitTags } from "./WaitTags.tsx";
import { markDone } from "./WelcomeBack.tsx";

/** The path to a plan's page. */
export const planLink = (id: number) => `/plans/${id}`;

/** "6 of 14 done" with a bar. Nothing for a plan with no tasks. */
export function PlanProgress({ plan }: { plan: Pick<Plan, "title" | "tasks" | "done"> }) {
  if (plan.tasks === 0) return null;
  return (
    <div className="plan-progress">
      <progress className="sr-only" max={plan.tasks} value={plan.done}>
        {plan.title}
      </progress>
      <span className="bar" aria-hidden="true">
        <span style={{ width: `${(plan.done / plan.tasks) * 100}%` }} />
      </span>
      <span className="muted small">
        {plan.done} of {plan.tasks} done
      </span>
    </div>
  );
}

/**
 * One task inside its plan: done, the name, the day and who has it. The rest is
 * on the task's own page, which the name opens. `counted` adds how far the day
 * is from the event.
 */
export function PlanTaskRow({ chore, counted = false }: { chore: Chore; counted?: boolean }) {
  const { userById } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const justDone = useJustDone(chore.id);
  const today = todayHere();
  const finished = isFinished(chore);
  const who = userById(chore.effectiveAssigneeId);
  const offset = chore.plan?.dueOffset ?? null;

  async function done() {
    setBusy(true);
    setError(null);
    try {
      await markDone(chore.id);
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li
      id={`chore-${chore.id}`}
      className={`chore ${stateClass(chore, today)}${justDone ? " just-done" : ""}`}
    >
      <CheckButton chore={chore} busy={busy || finished} onDone={done} />
      <DoneMark show={justDone} />
      <div className="chore-main">
        <Link to={choreLink(chore.id)} className="chore-title row-link">
          {chore.title}
        </Link>
        <span className="chore-meta">
          {finished ? (
            <LastDone chore={chore} />
          ) : (
            <>
              {isLate(chore, today) && <span className="tag">Late</span>}
              <span>
                {dueByLabel(chore, today)}
                {counted && offset !== null && `, ${offsetLabel(offset).toLowerCase()}`}
              </span>
              {who && <span className="tag">{who.name}</span>}
              <WaitTags chore={chore} />
            </>
          )}
        </span>
        {error && <span className="error small">{error}</span>}
      </div>
      <Link
        to={choreLink(chore.id)}
        className="ghost icon-button row-more"
        aria-label={`Details for "${chore.title}"`}
        title="Details"
      >
        <Icon name="forward" size={18} />
      </Link>
      {chore.due && isUnowned(chore) && (
        <div className="chore-side">
          <TakeButton task={chore} />
        </div>
      )}
    </li>
  );
}

/** "The trip is over. 3 tasks are left.", with the button that settles it. */
export function PlanOver({ plan, onSettle }: { plan: Plan; onSettle: () => void }) {
  return (
    <>
      <p>{overLabel(plan)}</p>
      <div className="button-row">
        <button
          type="button"
          className="primary"
          aria-label={`Close the plan ${plan.title}`}
          onClick={onSettle}
        >
          Close the plan
        </button>
      </div>
    </>
  );
}

/** One card per open plan, for Summary. `planCard` decides which show and what is on them. */
export function PlanCards({ cards }: { cards: readonly PlanCard[] }) {
  // Held here and not in the card, which goes as soon as the last task is ticked off.
  const [closing, setClosing] = useState<Plan | null>(null);
  return (
    <>
      {cards.map((card) => (
        <OneCard key={card.plan.id} card={card} onSettle={() => setClosing(card.plan)} />
      ))}
      {closing && <ClosePlan plan={closing} onClose={() => setClosing(null)} />}
    </>
  );
}

function OneCard({ card, onSettle }: { card: PlanCard; onSettle: () => void }) {
  const { plan, over, ready, more } = card;
  const today = todayHere();
  return (
    <Card
      title={
        <Link to={planLink(plan.id)} className="row-link">
          {plan.title}
        </Link>
      }
      aside={<span className="tag">{daysLeftLabel(plan, today)}</span>}
    >
      {over ? <PlanOver plan={plan} onSettle={onSettle} /> : <PlanProgress plan={plan} />}
      {ready.length === 0 ? (
        !over && (
          <Empty>
            {plan.tasks === 0
              ? "No tasks yet."
              : plan.done === plan.tasks
                ? "Everything is done."
                : "Nothing for you to do right now."}
          </Empty>
        )
      ) : (
        <ul className="rows">
          {ready.map((chore) => (
            <PlanTaskRow key={chore.id} chore={chore} />
          ))}
        </ul>
      )}
      {more > 0 && (
        <p className="small plan-more">
          <Link to={planLink(plan.id)}>{more} more ready</Link>
        </p>
      )}
    </Card>
  );
}
