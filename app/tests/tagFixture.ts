// Tags for tests that build a Chore by hand, and for tests that save one.

import type { Db } from "../server/db.ts";
import { listTags } from "../server/repo.ts";
import type { Tag } from "../shared/types.ts";

/** The built-in tag as a new database has it. */
export const MINIMUM: Tag = {
  id: 1,
  name: "Minimum",
  color: "#2e6fab",
  points: 1,
  goesFirst: true,
  builtin: true,
};

/** A tag a person made. Just a label unless `more` says otherwise. */
export function tagOf(name: string, more: Partial<Tag> = {}): Tag {
  return { id: 2, name, color: "#3f8f5a", points: 0, goesFirst: false, builtin: false, ...more };
}

/** The built-in tag's id in `db`. */
export function minimumId(db: Db): number {
  const tag = listTags(db).find((t) => t.builtin);
  if (!tag) throw new Error("No built-in tag");
  return tag.id;
}
