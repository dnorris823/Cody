// Reading briefs: the newest, one by its address, and all the earlier ones.
//
// Every query here has the person in it. A brief that is somebody else's gives the same answer
// as one that never was, so a guessed number says nothing.

import { type BriefBlock, firstWords } from "../shared/briefBlocks.ts";
import type { BriefLine, BriefMonth, PastBriefs } from "../shared/briefs.ts";
import type { Brief, BriefKind } from "../shared/types.ts";
import type { Db } from "./db.ts";
import { NotFoundError, toBrief } from "./repo.ts";

type Row = Record<string, unknown>;

/** How many come at once. */
export const PAST_PAGE = 30;
/** The last few on the reading page. */
const RECENT = 6;
/** How much of a brief shows around a word somebody searched for. */
const AROUND = 60;

export function briefById(db: Db, userId: number, id: number): Brief {
  const row = db.prepare("SELECT * FROM briefs WHERE id = ? AND user_id = ?").get(id, userId);
  if (!row) throw new NotFoundError("That brief isn't here.");
  return toBrief(row as Row);
}

/** The last one Cody wrote for somebody, of one kind or of both. */
export function newestBrief(db: Db, userId: number, kind: BriefKind | null): Brief | null {
  const row = db
    .prepare(
      "SELECT * FROM briefs WHERE user_id = ? AND (? IS NULL OR kind = ?) ORDER BY id DESC LIMIT 1",
    )
    .get(userId, kind, kind);
  return row ? toBrief(row as Row) : null;
}

const LINE = "SELECT id, kind, for_date, created_at, body, blocks FROM briefs WHERE user_id = ?";

const toLine = (row: Row, words: (body: string, blocks: BriefBlock[] | null) => string) => ({
  id: row.id as number,
  kind: row.kind as BriefKind,
  forDate: row.for_date as string,
  createdAt: row.created_at as string,
  words: words(
    row.body as string,
    row.blocks ? (JSON.parse(row.blocks as string) as BriefBlock[]) : null,
  ),
});
const opening = (body: string, blocks: BriefBlock[] | null) => firstWords({ body, blocks });

export const recentBriefs = (db: Db, userId: number, kind: BriefKind): BriefLine[] =>
  (
    db.prepare(`${LINE} AND kind = ? ORDER BY id DESC LIMIT ?`).all(userId, kind, RECENT) as Row[]
  ).map((row) => toLine(row, opening));

/** How many briefs each month has, the newest month first. */
export const briefMonths = (db: Db, userId: number): BriefMonth[] =>
  db
    .prepare(
      `SELECT substr(for_date, 1, 7) AS month, COUNT(*) AS briefs FROM briefs
       WHERE user_id = ? GROUP BY month ORDER BY month DESC`,
    )
    .all(userId) as unknown as BriefMonth[];

function page(db: Db, where: string, values: Array<string | number>, words: typeof opening) {
  const rows = db
    .prepare(`${LINE}${where} ORDER BY id DESC LIMIT ?`)
    .all(...values, PAST_PAGE + 1) as Row[];
  const lines = rows.slice(0, PAST_PAGE).map((row) => toLine(row, words));
  return { lines, next: rows.length > PAST_PAGE ? (lines.at(-1)?.id ?? null) : null };
}

/** Before this one, or from the newest. */
const from = (before: number | null) => before ?? Number.MAX_SAFE_INTEGER;

export const briefsInMonth = (
  db: Db,
  userId: number,
  month: string,
  before: number | null,
): PastBriefs =>
  page(db, " AND id < ? AND substr(for_date, 1, 7) = ?", [userId, from(before), month], opening);

/** The words around the first place `find` is in. */
function around(body: string, find: string): string {
  const text = body.replace(/\s+/g, " ");
  const at = text.toLowerCase().indexOf(find.toLowerCase());
  if (at < 0) return text.slice(0, AROUND * 2);
  const start = at < AROUND ? 0 : text.indexOf(" ", at - AROUND) + 1;
  const end = at + find.length + AROUND;
  return `${start > 0 ? "..." : ""}${text.slice(start, end)}${end < text.length ? "..." : ""}`;
}

/** The briefs with every one of these words in them. */
export function searchBriefs(
  db: Db,
  userId: number,
  text: string,
  before: number | null,
): PastBriefs {
  const words = text.trim().split(/\s+/).filter(Boolean).slice(0, 8);
  const [first] = words;
  if (!first) return { lines: [], next: null };
  const like = words.map((w) => `%${w.replace(/[\\%_]/g, "\\$&")}%`);
  return page(
    db,
    ` AND id < ?${like.map(() => " AND body LIKE ? ESCAPE '\\'").join("")}`,
    [userId, from(before), ...like],
    (body) => around(body, first),
  );
}
