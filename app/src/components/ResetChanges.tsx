// The last step of the Sunday reset: every change Cody proposes, in one list. Each
// has its own tick and a sheet to edit it. One button saves the ticked ones with
// the week's note, all or nothing.

import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import {
  ingredientLine,
  longDay,
  type MealsState,
  mealFacts,
  planDays,
} from "../../shared/meals.ts";
import { scanForNeverStore } from "../../shared/neverStore.ts";
import { planDates, withTasks } from "../../shared/plans.ts";
import {
  addLines,
  changedFields,
  changeLines,
  type ResetNames,
  type ResetSaved,
  resetDays,
  SUMMARY_MAX,
} from "../../shared/reset.ts";
import { isTask } from "../../shared/tasks.ts";
import type { Area } from "../../shared/types.ts";
import { api, send } from "../lib/api.ts";
import { planBody, reviewProblem } from "../lib/planReview.ts";
import { todayHere } from "../lib/points.ts";
import { type ResetRow, type ResetSession, withFields } from "../lib/resetSession.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { ChoreFields } from "./ChoreFields.tsx";
import { PlanReviewForm } from "./PlanDraft.tsx";
import { Sheet } from "./Sheet.tsx";
import { Card, Empty, ErrorNote } from "./ui.tsx";

const SECRET = "This looks like it has a password or a number Cody never stores.";

/** What stops one row from being saved, or null. The server checks it all again. */
function rowProblem(row: ResetRow): string | null {
  if (!row.keep) return null;
  if (row.review) return reviewProblem(row.review, todayHere())?.message ?? null;
  const { change } = row;
  if (change.kind !== "add" && change.kind !== "change") return null;
  if (change.to.title.trim() === "") return "Give this a name, or untick it.";
  return scanForNeverStore(change.to.title).length > 0 ? SECRET : null;
}

/** A change as POST /reset/finish takes it. */
function approved({ change, review }: ResetRow) {
  switch (change.kind) {
    case "add":
      return { kind: change.kind, to: change.to, planId: change.planId };
    case "change":
      return { kind: change.kind, choreId: change.choreId, from: change.from, to: change.to };
    case "round": {
      const { kind, choreId, fromId, toId } = change;
      return { kind, choreId, fromId, toId };
    }
    case "drop":
      return { kind: change.kind, choreId: change.choreId };
    case "dinner": {
      const { kind, day, mealId, meal } = change;
      return { kind, day, mealId, ...(mealId === null ? { meal } : {}) };
    }
    case "plan":
      return { kind: change.kind, plan: review && planBody(review, todayHere()) };
  }
}

/** An edit that puts a chore back as it was leaves nothing to save. */
const changesNothing = ({ change }: ResetRow) =>
  change.kind === "change" && Object.keys(changedFields(change.from, change.to)).length === 0;

export function ResetChanges({
  session,
  change,
  onSaved,
  onBack,
  onStartOver,
}: {
  session: ResetSession;
  change: (patch: Partial<ResetSession>) => void;
  onSaved: (saved: ResetSaved) => void;
  onBack: () => void;
  onStartOver: () => void;
}) {
  const { users, userById } = useSession();
  const { data: areas } = useLoad(() => api<Area[]>("/areas"));
  const { error, busy, submit } = useSubmit();
  const [editing, setEditing] = useState<number | null>(null);
  const [problem, setProblem] = useState<{ key: number | null; message: string } | null>(null);
  const page = useRef<HTMLFormElement>(null);
  const { rows, summary } = session;

  useEffect(() => {
    if (problem) page.current?.querySelector(".error")?.scrollIntoView({ block: "center" });
  }, [problem]);

  const setRow = (key: number, next: (row: ResetRow) => ResetRow) => {
    setProblem(null);
    change({ rows: rows.map((r) => (r.key === key ? next(r) : r)) });
  };
  const names: ResetNames = {
    person: (id) => userById(id)?.name,
    area: (id) => areas?.find((a) => a.id === id)?.name,
  };
  const kept = rows.filter((r) => r.keep && !changesNothing(r));
  /** Two dinners somebody put on one evening. */
  const twice = kept.find(
    ({ key, change: c }) =>
      c.kind === "dinner" &&
      kept.some((r) => r.key < key && r.change.kind === "dinner" && r.change.day === c.day),
  );
  const open = rows.find((r) => r.key === editing);

  async function save(event: FormEvent) {
    event.preventDefault();
    for (const row of kept) {
      const message = rowProblem(row);
      if (message) {
        setProblem({ key: row.key, message });
        return;
      }
    }
    if (twice) {
      setProblem({ key: twice.key, message: "Another dinner has this evening. Untick one." });
      return;
    }
    if (scanForNeverStore(summary).length > 0) {
      setProblem({ key: null, message: SECRET });
      return;
    }
    let saved: ResetSaved | null = null;
    await submit(async () => {
      saved = await send<ResetSaved>("POST", "/reset/finish", {
        session: session.session,
        summary,
        changes: kept.map(approved),
      });
    });
    if (saved) onSaved(saved);
  }

  const count = kept.length === 1 ? "1 change" : `${kept.length} changes`;
  const label =
    kept.length === 0
      ? "Save the note"
      : summary.trim() === ""
        ? `Save ${count}`
        : `Save ${count} and the note`;
  return (
    <form className="page" ref={page} onSubmit={save} noValidate>
      <Card title="What will change">
        {rows.length === 0 && (
          <Empty>No changes came out of that. You can still keep the note.</Empty>
        )}
        <ul className="rows">
          {rows.map((row) => (
            <ChangeRow
              key={row.key}
              row={row}
              names={names}
              problem={problem?.key === row.key ? problem.message : null}
              onKeep={(keep) => setRow(row.key, (r) => ({ ...r, keep }))}
              onEdit={() => setEditing(row.key)}
            />
          ))}
        </ul>
      </Card>
      <Card title="The week's note">
        <label className="reset-said">
          <span className="muted">
            This stays in Notes. The changes you save are added under it.
          </span>
          <textarea
            id="reset-summary"
            className="plain-text"
            value={summary}
            onChange={(e) => {
              setProblem(null);
              change({ summary: e.target.value });
            }}
            rows={6}
            maxLength={SUMMARY_MAX}
          />
        </label>
        <ErrorNote error={problem?.key === null ? problem.message : null} />
      </Card>
      <ErrorNote error={error} />
      <div className="button-row">
        <button
          type="submit"
          className="primary"
          disabled={busy || (kept.length === 0 && summary.trim() === "")}
        >
          {label}
        </button>
        <button type="button" className="ghost" onClick={onBack} disabled={busy}>
          Back to talking
        </button>
        <button type="button" className="ghost" onClick={onStartOver} disabled={busy}>
          Start over
        </button>
      </div>
      {open && (
        <EditSheet
          row={open}
          areas={areas ?? []}
          people={users}
          onClose={() => setEditing(null)}
          onChange={(next) => setRow(open.key, next)}
        />
      )}
    </form>
  );
}

const KIND = {
  add: (task: boolean) => (task ? "New task" : "New chore"),
  change: () => "Change",
  round: () => "This time only",
  drop: (task: boolean) => (task ? "Drop the task" : "Drop the chore"),
  plan: () => "New plan",
  dinner: () => "Dinner",
};

function FromTo({ from, to }: { from: string; to: string }) {
  return (
    <>
      <span className="sr-only">from </span>
      <del>{from}</del>
      <span className="sr-only"> to </span>
      <ins>{to}</ins>
    </>
  );
}

/** One change: a tick, what it is, what goes from and to, and Edit. */
function ChangeRow({
  row,
  names,
  problem,
  onKeep,
  onEdit,
}: {
  row: ResetRow;
  names: ResetNames;
  problem: string | null;
  onKeep: (keep: boolean) => void;
  onEdit: () => void;
}) {
  const { change, review } = row;
  let title: string;
  let kind: string;
  let detail: ReactNode = null;
  let note: string | null = null;
  switch (change.kind) {
    case "add":
      title = change.to.title;
      kind = KIND.add(isTask(change.to));
      detail = <span>{addLines(change.to, names).join(", ")}</span>;
      note = [
        change.looksLike && `"${change.looksLike}" is on the list already.`,
        change.planId !== null && "Goes in a plan you have.",
        change.note,
      ]
        .filter(Boolean)
        .join(" ");
      break;
    case "change": {
      title = change.from.title;
      kind = KIND.change();
      const lines = changeLines(change.from, change.to, names);
      detail =
        lines.length === 0 ? (
          <span>Stays as it is.</span>
        ) : (
          lines.map((l) => (
            <span key={l.label}>
              {l.label}: <FromTo from={l.from} to={l.to} />
            </span>
          ))
        );
      note = change.note;
      break;
    }
    case "round":
      title = change.title;
      kind = KIND.round();
      detail = (
        <span>
          Who:{" "}
          <FromTo
            from={names.person(change.fromId) ?? "Nobody"}
            to={names.person(change.toId) ?? "Someone"}
          />
        </span>
      );
      note = change.note;
      break;
    case "drop":
      title = change.title;
      kind = KIND.drop(change.task);
      note = change.note;
      break;
    case "dinner":
      title = change.meal.name;
      kind = KIND.dinner();
      detail = (
        <span>
          {[longDay(change.day), mealFacts(change.meal)].filter(Boolean).join(", ")}
          {change.mealId === null && ". New for you."}
        </span>
      );
      note = [change.why && `${change.why}.`, change.meal.careful].filter(Boolean).join(" ");
      break;
    case "plan": {
      title = review?.title ?? change.draft.title;
      kind = KIND.plan();
      const tasks = review?.tasks.filter((t) => t.keep) ?? [];
      const days = review && {
        eventOn: review.eventOn,
        endsOn: review.endsOn || review.eventOn,
      };
      detail = (
        <>
          <span>
            {days && planDates(days)}
            {withTasks(tasks.length)}
          </span>
          <span className="muted small">{tasks.map((t) => t.title).join(", ")}</span>
        </>
      );
      note = change.draft.note;
      break;
    }
  }
  return (
    <li className={`draft-row reset-row${row.keep ? "" : " dropped"}`}>
      <input
        id={`reset-keep-${row.key}`}
        type="checkbox"
        className="proposal-keep"
        checked={row.keep}
        onChange={(e) => onKeep(e.target.checked)}
        aria-label={`${kind}: ${title}`}
      />
      <div className="reset-change">
        <span className="tag">{kind}</span>
        <span className="chore-title">{title}</span>
        {detail}
        {note && <span className="muted small">{note}</span>}
        <ErrorNote error={problem} />
      </div>
      {change.kind !== "drop" && (
        <button type="button" className="ghost small" onClick={onEdit} aria-label={`Edit ${title}`}>
          Edit
        </button>
      )}
    </li>
  );
}

/** The sheet for one change. It keeps every edit at once, so closing it loses nothing. */
function EditSheet({
  row,
  areas,
  people,
  onClose,
  onChange,
}: {
  row: ResetRow;
  areas: Area[];
  people: Array<{ id: number; name: string }>;
  onClose: () => void;
  onChange: (next: (row: ResetRow) => ResetRow) => void;
}) {
  const { change, review } = row;
  if (change.kind === "drop") return null;
  if (review) {
    return (
      <Sheet title="New plan" onClose={onClose}>
        <PlanReviewForm
          review={review}
          setReview={(edit) => onChange((r) => (r.review ? { ...r, review: edit(r.review) } : r))}
          onKeep={onClose}
        />
      </Sheet>
    );
  }
  const who = people.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));
  if (change.kind === "round") {
    return (
      <Sheet title={change.title} onClose={onClose}>
        <div className="form">
          <label>
            Who does it this time
            <select
              id="reset-round-who"
              value={change.toId}
              onChange={(e) =>
                onChange((r) => ({ ...r, change: { ...change, toId: Number(e.target.value) } }))
              }
            >
              {who}
            </select>
          </label>
          <p className="muted small">After this it goes back to whoever usually does it.</p>
          <button type="button" className="primary" onClick={onClose}>
            Done
          </button>
        </div>
      </Sheet>
    );
  }
  if (change.kind === "dinner") {
    return (
      <Sheet title="Dinner" onClose={onClose}>
        <DinnerEdit change={change} onChange={onChange} onClose={onClose} />
      </Sheet>
    );
  }
  if (change.kind === "plan") return null;
  return (
    <Sheet title={KIND[change.kind](isTask(change.to))} onClose={onClose}>
      <ChoreFields
        id="reset-edit"
        value={change.to}
        onChange={(to) => onChange((r) => withFields(r, to))}
        areas={areas}
        people={people}
        doneLabel="Done"
        onDone={onClose}
      />
    </Sheet>
  );
}

/** Another evening, or another of their dinners. */
function DinnerEdit({
  change,
  onChange,
  onClose,
}: {
  change: Extract<ResetRow["change"], { kind: "dinner" }>;
  onChange: (next: (row: ResetRow) => ResetRow) => void;
  onClose: () => void;
}) {
  const { data } = useLoad(() => api<MealsState>("/meals"));
  const meals = data?.meals ?? [];
  const { from, days } = resetDays(todayHere());
  const set = (patch: Partial<typeof change>) =>
    onChange((r) => ({ ...r, change: { ...change, ...patch } }));
  return (
    <div className="form">
      <label>
        Dinner
        <select
          id="reset-dinner"
          value={change.mealId ?? "new"}
          onChange={(e) => {
            const meal = meals.find((m) => m.id === Number(e.target.value));
            if (meal) set({ mealId: meal.id, meal, why: "" });
          }}
        >
          {(change.mealId === null || !meals.some((m) => m.id === change.mealId)) && (
            <option value={change.mealId ?? "new"}>{change.meal.name}</option>
          )}
          {meals.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Evening
        <select
          id="reset-dinner-day"
          value={change.day}
          onChange={(e) => set({ day: e.target.value, why: "" })}
        >
          {planDays(from, days).map((day) => (
            <option key={day} value={day}>
              {longDay(day)}
            </option>
          ))}
        </select>
      </label>
      {change.meal.ingredients.length > 0 && (
        <p className="muted small">{change.meal.ingredients.map(ingredientLine).join(", ")}</p>
      )}
      <button type="button" className="primary" onClick={onClose}>
        Done
      </button>
    </div>
  );
}
