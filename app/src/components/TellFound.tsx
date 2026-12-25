// The last step of Tell Cody: a short look at what Cody would save, counted by area,
// and one button that saves all of it. Checking each thing comes later, on its own
// page, so nothing here can be edited.

import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { planDates, withTasks } from "../../shared/plans.ts";
import { addLines, type ResetNames } from "../../shared/reset.ts";
import { isTask } from "../../shared/tasks.ts";
import {
  type TellFound as Found,
  groupCount,
  type TellKnown,
  type TellSaved,
  tellCount,
  tellGroups,
} from "../../shared/tell.ts";
import type { Area } from "../../shared/types.ts";
import { api, send } from "../lib/api.ts";
import { todayHere } from "../lib/points.ts";
import { useSession } from "../lib/session.tsx";
import { type TellSession, tellBody } from "../lib/tellSession.ts";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { Card, Empty, ErrorNote } from "./ui.tsx";

/** Up to this many things, the lists start open. */
const SHORT = 10;

export function TellFound({
  session,
  found,
  onSaved,
  onBack,
  onStartOver,
}: {
  session: TellSession;
  found: Found;
  onSaved: (saved: TellSaved) => void;
  onBack: () => void;
  onStartOver: () => void;
}) {
  const { userById } = useSession();
  const { data: areas } = useLoad(() => api<Area[]>("/areas"));
  const { error, busy, submit } = useSubmit();
  const tasks = found.chores.filter(isTask).length;
  const groceries = found.groceries ?? [];
  const counts = {
    areas: found.areas.length,
    chores: found.chores.length - tasks,
    tasks,
    plans: found.plans.length,
    notes: found.notes.length,
    groceries: groceries.length,
  };
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  // Read once: the lists stay as someone left them.
  const [open] = useState(total <= SHORT);
  const names: ResetNames = {
    person: (id) => userById(id)?.name,
    area: () => undefined,
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    let saved: TellSaved | null = null;
    await submit(async () => {
      saved = await send<TellSaved>("POST", "/tell/finish", tellBody(session, found, todayHere()));
    });
    if (saved) onSaved(saved);
  }

  return (
    <form className="page" onSubmit={save}>
      <Card title={total === 0 ? "Nothing new" : `Cody found ${tellCount(counts)}`}>
        {total === 0 ? (
          <Empty>
            {found.known.length > 0
              ? "All of it is in Cody already."
              : "No chores, tasks or anything else came out of that."}
          </Empty>
        ) : (
          <p className="muted">
            Save it all now. You can fix or remove each thing later, and undo all of it at once.
          </p>
        )}
        <ul className="rows tell-groups">
          {tellGroups(found, areas ?? []).map((group) => (
            <li key={group.title}>
              <details open={open}>
                <summary>
                  <span className="chore-title">{group.title}</span>{" "}
                  {group.isNew && <span className="tag">New area</span>}{" "}
                  <span className="muted">
                    {group.chores.length === 0 ? "nothing in it yet" : groupCount(group)}
                  </span>
                </summary>
                <ul>
                  {group.chores.map((c) => (
                    <li key={c.title}>
                      {c.title}
                      <span className="muted small">
                        {addLines(c, names).join(", ")}
                        {c.note ? `. ${c.note}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
          {found.plans.map((plan) => (
            <li key={`plan-${plan.title}`}>
              <details open={open}>
                <summary>
                  <span className="chore-title">{plan.title}</span>{" "}
                  <span className="tag">New plan</span>{" "}
                  <span className="muted">
                    {plan.eventOn &&
                      planDates({ eventOn: plan.eventOn, endsOn: plan.endsOn ?? plan.eventOn })}
                    {withTasks(plan.tasks.length)}
                  </span>
                </summary>
                <ul>
                  {plan.tasks.map((t) => (
                    <li key={t.title}>{t.title}</li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
          {groceries.length > 0 && (
            <li>
              <details open={open}>
                <summary>
                  <span className="chore-title">On the grocery list</span>{" "}
                  <span className="muted">{groceries.length}</span>
                </summary>
                <ul>
                  {groceries.map((g) => (
                    <li key={g.name}>
                      {g.name}
                      {g.amount && <span className="muted small">{g.amount}</span>}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          )}
          {found.notes.length > 0 && (
            <li>
              <details open={open}>
                <summary>
                  <span className="chore-title">Notes</span>{" "}
                  <span className="muted">{found.notes.length}</span>
                </summary>
                <ul>
                  {found.notes.map((n) => (
                    <li key={n.title}>
                      {n.title}
                      <span className="muted small">{n.body}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          )}
        </ul>
        <ErrorNote error={error} />
        <div className="button-row">
          {total > 0 && (
            <button type="submit" className="primary" disabled={busy}>
              Save it all
            </button>
          )}
          <button type="button" className="ghost" onClick={onBack} disabled={busy}>
            Back to talking
          </button>
          <button type="button" className="ghost" onClick={onStartOver} disabled={busy}>
            Start over
          </button>
        </div>
      </Card>
      <Known known={found.known} />
      {found.leftOut.length > 0 && (
        <Card title="Cody couldn't use this">
          <p className="muted">Go back and say it another way, or add it by hand.</p>
          <ul className="reset-heard">
            {found.leftOut.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Card>
      )}
    </form>
  );
}

const LINK: Record<TellKnown["kind"], (id: number) => string> = {
  area: (id) => `/chores/areas/${id}`,
  chore: (id) => `/chores/${id}`,
  plan: (id) => `/plans/${id}`,
  note: (id) => `/notes?note=${id}`,
};

/** What was in Cody already. What differs comes first, because someone may want to act on it. */
function Known({ known }: { known: TellKnown[] }) {
  if (known.length === 0) return null;
  const differ = known.filter((k) => k.differs !== null);
  const same = known.filter((k) => k.differs === null);
  return (
    <Card title="In Cody already">
      <p className="muted">Cody makes no second copy, and changes nothing here by itself.</p>
      <ul className="reset-heard">
        {[...differ, ...same].map((k) => (
          <li key={`${k.kind}-${k.id}`}>
            <Link to={LINK[k.kind](k.id)}>{k.title}</Link>
            {k.differs && <span className="muted small"> {k.differs}</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
