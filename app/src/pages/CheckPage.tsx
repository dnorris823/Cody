// What Cody made that nobody has checked, by area (issue 109). Each thing can be
// kept, edited or removed with a tap, and a whole area can be kept at once. Every tap
// saves, so a person can stop at any point and either one can carry on.

import { useState } from "react";
import { Link } from "react-router";
import {
  type CheckRow,
  type CheckSection,
  checkSections,
  countToCheck,
  guessLine,
} from "../../shared/made.ts";
import { planDates, withTasks } from "../../shared/plans.ts";
import { addLines, changedFields, fieldsOf, type ResetFields } from "../../shared/reset.ts";
import { isTask } from "../../shared/tasks.ts";
import type { Area, Chore } from "../../shared/types.ts";
import { ChoreFields } from "../components/ChoreFields.tsx";
import { choreLink } from "../components/ChoreRow.tsx";
import { planLink } from "../components/Plans.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Card, Empty, ErrorNote, Page } from "../components/ui.tsx";
import { api } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useCheck } from "../lib/useCheck.ts";
import { useLoad } from "../lib/useLoad.ts";
import { Rest } from "../themes/Rest.tsx";

export function CheckPage() {
  const { users } = useSession();
  const check = useCheck();
  const { list, areas, busy, last } = check;
  const [editing, setEditing] = useState<Chore | null>(null);
  const sections = list ? checkSections(list, areas) : [];
  const count = list ? countToCheck(list) : 0;

  return (
    <Page
      title="Check what Cody made"
      intro="Keep what is right, and fix or remove the rest. Every tap saves, so stop whenever you like."
    >
      <ErrorNote error={check.error} />
      {/* It stays in view, because the row someone tapped is gone by then. */}
      <div className="check-last" role="status">
        {last && (
          <p>
            {last.text}{" "}
            {last.undoId !== null && (
              <button
                type="button"
                className="ghost small"
                disabled={busy}
                onClick={() => void check.undo()}
              >
                Undo
              </button>
            )}
          </p>
        )}
        {count > 0 && (
          <p className="muted small">{count === 1 ? "1 thing left" : `${count} things left`}</p>
        )}
      </div>
      {list && count === 0 && (
        <Card>
          <Rest />
          <Empty>
            Nothing to check. <Link to="/tell">Tell Cody</Link> more about the house whenever you
            like.
          </Empty>
        </Card>
      )}
      <div className="stack">
        {sections.map((section) => (
          <Section
            key={section.key}
            section={section}
            busy={busy}
            onKeep={(rows) =>
              void check.keep(
                rows.map(({ kind, id }) => ({ kind, id })),
                rows.length === 1 && rows[0]
                  ? `Kept ${nameOf(rows[0])}.`
                  : `Kept all ${rows.length} in ${section.title}.`,
              )
            }
            onRemove={(row) => void check.remove(row, `Removed ${nameOf(row)}.`)}
            onEdit={setEditing}
          />
        ))}
      </div>
      {editing && (
        <EditChore
          chore={editing}
          areas={areas}
          people={users}
          busy={busy}
          error={check.error}
          onClose={() => setEditing(null)}
          onSave={async (to) => {
            // Saved with nothing changed still means someone looked at it. Its name is saved apart.
            const fields = changedFields({ ...fieldsOf(editing), title: to.title }, to);
            const saved =
              Object.keys(fields).length === 0
                ? await check.keep([{ kind: "chore", id: editing.id }], `Kept ${to.title}.`)
                : await check.edit(`/chores/${editing.id}`, fields, `Changed ${to.title}.`);
            if (saved) setEditing(null);
          }}
        />
      )}
    </Page>
  );
}

function nameOf(row: CheckRow): string {
  switch (row.kind) {
    case "area":
      return `the ${row.area.name} area`;
    case "chore":
      return row.chore.title;
    case "plan":
      return row.plan.title;
    case "note":
      return row.note.title;
  }
}

function Section({
  section,
  busy,
  onKeep,
  onRemove,
  onEdit,
}: {
  section: CheckSection;
  busy: boolean;
  onKeep: (rows: CheckRow[]) => void;
  onRemove: (row: CheckRow) => void;
  onEdit: (chore: Chore) => void;
}) {
  const { rows, title } = section;
  return (
    <Card
      title={title}
      aside={
        rows.length > 1 ? (
          <button
            type="button"
            className="secondary small"
            disabled={busy}
            onClick={() => onKeep(rows)}
            aria-label={`Keep all ${rows.length} in ${title}`}
          >
            Keep all {rows.length}
          </button>
        ) : null
      }
    >
      <ul className="rows">
        {rows.map((row) => (
          <Row
            key={`${row.kind}-${row.id}`}
            row={row}
            busy={busy}
            onKeep={() => onKeep([row])}
            onRemove={() => onRemove(row)}
            onEdit={onEdit}
          />
        ))}
      </ul>
    </Card>
  );
}

function Row({
  row,
  busy,
  onKeep,
  onRemove,
  onEdit,
}: {
  row: CheckRow;
  busy: boolean;
  onKeep: () => void;
  onRemove: () => void;
  onEdit: (chore: Chore) => void;
}) {
  const { userById } = useSession();
  const name = nameOf(row);
  let title = name;
  let detail: string;
  let guess: string | null = null;
  let link: string;
  switch (row.kind) {
    case "area":
      title = "The area itself";
      detail = row.area.ownerId
        ? `${userById(row.area.ownerId)?.name ?? "Someone"} looks after it.`
        : "Nobody looks after it yet, so its chores have nobody.";
      link = `/chores/areas/${row.id}`;
      break;
    case "chore": {
      const { chore } = row;
      const who = userById(chore.effectiveAssigneeId)?.name ?? "Nobody yet";
      // Who really does it, and not "The area's owner". The heading names the area.
      const [, ...rest] = addLines(fieldsOf(chore), {
        person: (id) => userById(id)?.name,
        area: () => undefined,
      });
      detail = [who, isTask(chore) ? "once" : null, ...rest].filter(Boolean).join(", ");
      guess = guessLine(chore.made?.guessed ?? []);
      link = choreLink(chore.id);
      break;
    }
    case "plan":
      detail = `${planDates(row.plan)}${withTasks(row.plan.tasks)}`;
      link = planLink(row.id);
      break;
    case "note":
      detail = row.note.body;
      link = `/notes?note=${row.id}`;
      break;
  }
  return (
    <li className="check-row">
      <div className="check-what">
        <Link to={link} className="chore-title row-link">
          {title}
        </Link>
        <span>{detail}</span>
        {guess && <span className="muted small">{guess}</span>}
      </div>
      <div className="check-buttons">
        <button
          type="button"
          className="secondary small"
          disabled={busy}
          onClick={onKeep}
          aria-label={`Keep ${name}`}
        >
          Keep
        </button>
        {row.kind === "chore" ? (
          <button
            type="button"
            className="ghost small"
            disabled={busy}
            onClick={() => onEdit(row.chore)}
            aria-label={`Edit ${name}`}
          >
            Edit
          </button>
        ) : (
          <Link to={link} className="ghost small button-link" aria-label={`Edit ${name}`}>
            Edit
          </Link>
        )}
        <button
          type="button"
          className="ghost small"
          disabled={busy}
          onClick={onRemove}
          aria-label={`Remove ${name}`}
        >
          Remove
        </button>
      </div>
    </li>
  );
}

function EditChore({
  chore,
  areas,
  people,
  busy,
  error,
  onClose,
  onSave,
}: {
  chore: Chore;
  areas: Area[];
  people: Array<{ id: number; name: string }>;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (to: ResetFields) => void;
}) {
  const [value, setValue] = useState<ResetFields>(() => fieldsOf(chore));
  // A new name counts as a check, so the chore leaves the page's own list.
  const { data } = useLoad(() => api<Chore[]>("/chores"));
  const title = data?.find((c) => c.id === chore.id)?.title ?? chore.title;
  return (
    <Sheet title={title} rename={{ path: `/chores/${chore.id}`, field: "title" }} onClose={onClose}>
      <ChoreFields
        id="check-edit"
        value={value}
        named={false}
        onChange={setValue}
        areas={areas}
        people={people}
        doneLabel="Save"
        busy={busy}
        onDone={() => onSave({ ...value, title })}
      >
        <ErrorNote error={error} />
      </ChoreFields>
    </Sheet>
  );
}
