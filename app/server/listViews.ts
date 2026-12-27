// The views people save on the list. Writes follow the same rule as repo.ts: guard,
// change, record, in one transaction.

import type { ListFilters, ListView } from "../shared/listView.ts";
import { guardWrite } from "../shared/neverStore.ts";
import { type Db, transaction } from "./db.ts";
import { type Actor, NotFoundError, recordChange } from "./repo.ts";

type Row = Record<string, unknown>;

export interface ListViewInput {
  name: string;
  filters: Partial<ListFilters>;
  /** For everyone, or only for the person who saves it. */
  forAll: boolean;
}

const toView = (row: Row): ListView => ({
  id: row.id as number,
  userId: row.user_id as number | null,
  name: row.name as string,
  filters: JSON.parse(row.filters as string),
});

/** This person's own views and the ones for everyone, in the order they were saved. */
export function listViews(db: Db, userId: number): ListView[] {
  const rows = db
    .prepare(
      `SELECT * FROM list_views WHERE archived = 0 AND (user_id IS NULL OR user_id = ?)
       ORDER BY id`,
    )
    .all(userId) as Row[];
  return rows.map(toView);
}

/** A view the actor can see. Somebody else's own view is as good as gone. */
function getView(db: Db, actor: Actor, id: number, archived: 0 | 1 = 0): ListView {
  const row = db
    .prepare(
      `SELECT * FROM list_views WHERE id = ? AND archived = ?
         AND (user_id IS NULL OR user_id = ?)`,
    )
    .get(id, archived, actor.userId) as Row | undefined;
  if (!row) throw new NotFoundError(`No view ${id}`);
  return toView(row);
}

export function createListView(db: Db, actor: Actor, input: ListViewInput): ListView {
  const name = input.name.trim();
  guardWrite(name);
  return transaction(db, () => {
    const { lastInsertRowid } = db
      .prepare("INSERT INTO list_views (user_id, name, filters) VALUES (?, ?, ?)")
      .run(input.forAll ? null : actor.userId, name, JSON.stringify(input.filters));
    const view = getView(db, actor, Number(lastInsertRowid));
    record(db, actor, view, "create", `Saved the view "${name}"`, null, view);
    return view;
  });
}

export function updateListView(
  db: Db,
  actor: Actor,
  id: number,
  change: Partial<Pick<ListViewInput, "name" | "filters">>,
): ListView {
  const name = change.name?.trim();
  guardWrite(name);
  return transaction(db, () => {
    const before = getView(db, actor, id);
    db.prepare("UPDATE list_views SET name = ?, filters = ? WHERE id = ?").run(
      name ?? before.name,
      JSON.stringify(change.filters ?? before.filters),
      id,
    );
    const after = getView(db, actor, id);
    const summary =
      before.name === after.name
        ? `Changed the view "${after.name}"`
        : `Renamed the view "${before.name}" to "${after.name}"`;
    record(db, actor, after, "update", summary, before, after);
    return after;
  });
}

export function archiveListView(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const view = getView(db, actor, id);
    db.prepare("UPDATE list_views SET archived = 1 WHERE id = ?").run(id);
    record(db, actor, view, "archive", `Removed the view "${view.name}"`, view, null);
  });
}

/** Brings back a removed view. Used by undo. */
export function restoreListView(db: Db, actor: Actor, id: number): void {
  transaction(db, () => {
    const view = getView(db, actor, id, 1);
    db.prepare("UPDATE list_views SET archived = 0 WHERE id = ?").run(id);
    record(db, actor, view, "restore", `Brought back the view "${view.name}"`, null, view);
  });
}

function record(
  db: Db,
  actor: Actor,
  view: ListView,
  action: "create" | "update" | "archive" | "restore",
  summary: string,
  before: ListView | null,
  after: ListView | null,
): void {
  const change = { entity: "list_view", entityId: view.id, action, summary } as const;
  recordChange(db, actor, change, before, after);
}
