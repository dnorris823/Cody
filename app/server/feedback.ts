// Feedback from the app to GitHub (docs/DECISIONS.md, 2026-12-30). A person approves the exact
// text first, because the issues are public. It is saved here and then sent, so nothing is
// lost while GitHub can't be reached. A job sends what waits, and tells the writer when their
// issue is closed and live.
//
// A screenshot of Cody shows the family's names, chores and events, so it never goes to GitHub.
// It stays in a folder beside the database until the issue is settled, and the issue names it.
//
// The issue never says who wrote it. The key can only touch the issues of one repository.

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isImageType } from "../shared/attachments.ts";
import {
  BODY_MAX,
  FEEDBACK_TITLE_MAX,
  type FeedbackItem,
  type FeedbackPlace,
  type FeedbackSent,
  hasContact,
  inert,
  labelsFor,
  namesIn,
  ownersIn,
  withoutContact,
  withoutNames,
} from "../shared/feedback.ts";
import { guardWrite, scanForNeverStore } from "../shared/neverStore.ts";
import { deleteUnsent, readAttachment } from "./attachments.ts";
import { type Db, transaction } from "./db.ts";
import { type Notifier, notifyUser } from "./push.ts";
import { type Actor, listUsers, NotFoundError, recordChange, resolveSettings } from "./repo.ts";
import type { Job } from "./scheduler.ts";
import { readTown } from "./weather.ts";

/** Something the person can fix, in a sentence for them. */
export class FeedbackError extends Error {
  override name = "FeedbackError";
}

// ---------------------------------------------------------------- GitHub

export interface Issues {
  create(issue: { title: string; body: string; labels: string[] }): Promise<Filed>;
  comment(number: number, body: string): Promise<Filed>;
  /** Null while it is open. */
  closed(number: number): Promise<{ at: string; done: boolean } | null>;
}
interface Filed {
  number: number;
  url: string;
}

const TIMEOUT_MS = 10_000;

export function githubIssues(
  { token, repo }: { token: string; repo: string },
  fetchFn: typeof fetch = fetch,
): Issues {
  async function ask(path: string, body?: unknown): Promise<Record<string, unknown>> {
    const res = await fetchFn(`https://api.github.com/repos/${repo}/issues${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "user-agent": "cody-feedback",
        "x-github-api-version": "2022-11-28",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // The answer can quote what was sent, so only the number of the error goes on.
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  }
  const address = (n: number) => `https://github.com/${repo}/issues/${n}`;
  return {
    async create(issue) {
      const { number } = await ask("", issue);
      if (typeof number !== "number") throw new Error("GitHub gave no number");
      return { number, url: address(number) };
    },
    async comment(number, body) {
      await ask(`/${number}/comments`, { body });
      return { number, url: address(number) };
    },
    async closed(number) {
      const { state, state_reason, closed_at } = await ask(`/${number}`);
      if (state !== "closed" || typeof closed_at !== "string") return null;
      return { at: closed_at, done: state_reason === "completed" || state_reason === null };
    },
  };
}

// ---------------------------------------------------------------- what stays home

/** Names that must not be in a public issue: the people, their town, and "Robin" in "Robin's room". */
export function privateNames(db: Db): string[] {
  const words = (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
  const people = listUsers(db).flatMap((u) => [
    ...words(u.name),
    ...(u.tailscaleLogin ? [u.tailscaleLogin, u.tailscaleLogin.split("@")[0] ?? ""] : []),
  ]);
  const titles = db
    .prepare(
      `SELECT title AS t FROM chores UNION SELECT title FROM notes UNION SELECT title FROM plans
       UNION SELECT name FROM areas UNION SELECT name FROM meals`,
    )
    .all() as Array<{ t: string }>;
  const town = readTown(db)?.name;
  return [
    ...new Set([...people, ...(town ? [town] : []), ...ownersIn(titles.map(({ t }) => t))]),
  ].filter(Boolean);
}

/** What a model wrote, made ready for a person to look over. One that can't be saved is left out. */
export function cleanItems(
  db: Db,
  raw: ReadonlyArray<Omit<FeedbackItem, "sameAs"> & { sameAs?: number | null | undefined }>,
): FeedbackItem[] {
  const names = privateNames(db);
  const known = new Set(openFeedback(db).map((o) => o.number));
  const clean = (text: string, most: number) =>
    withoutNames(inert(withoutContact(text)), names).slice(0, most);
  return raw.flatMap(({ kind, area, sameAs, ...said }) => {
    const [title, body] = [clean(said.title, FEEDBACK_TITLE_MAX), clean(said.body, BODY_MAX)];
    if (title === "" || scanForNeverStore(`${title}\n${body}`).length > 0) return [];
    return [
      { kind, area, title, body, sameAs: sameAs != null && known.has(sameAs) ? sameAs : null },
    ];
  });
}

// ---------------------------------------------------------------- screenshots

/** Where the screenshots are. In the live copy it is `live/app/feedback` on the computer. */
export const feedbackDir = (dataDir: string): string => join(dataDir, "feedback");

interface Picture {
  id: number;
  data: Buffer;
  ending: string;
}

/** A person's own uploads. Only pictures, because nobody else will know what a file is. */
function picturesOf(db: Db, userId: number, ids: readonly number[]): Picture[] {
  return [...new Set(ids)].map((id) => {
    const { name, type, data } = readAttachment(db, userId, id);
    if (!isImageType(type)) throw new FeedbackError(`${name} isn't a picture.`);
    return { id, data, ending: type === "image/jpeg" ? "jpg" : type.slice("image/".length) };
  });
}

/** Deletes the pictures that no open feedback has any more. */
function dropPictures(db: Db, dir: string, files: readonly string[]): void {
  const open = db
    .prepare("SELECT files FROM feedback WHERE state IN ('waiting', 'sent')")
    .all() as Array<{ files: string }>;
  const kept = new Set(open.flatMap((r) => JSON.parse(r.files) as string[]));
  for (const file of new Set(files)) if (!kept.has(file)) rmSync(join(dir, file), { force: true });
}

// ---------------------------------------------------------------- saving and sending

interface Row {
  id: number;
  user_id: number;
  title: string;
  body: string;
  labels: string;
  same_as: number | null;
  issue: number | null;
  files: string;
}

/** The issues from the app that are still open, so the same wish doesn't make a second one. */
export const openFeedback = (db: Db): Array<{ number: number; title: string }> =>
  db
    .prepare(
      `SELECT issue AS number, title FROM feedback WHERE state = 'sent' AND same_as IS NULL
       ORDER BY id DESC LIMIT 60`,
    )
    .all() as Array<{ number: number; title: string }>;

const placeLine = ({ page, theme, screen }: FeedbackPlace, files: readonly string[]) =>
  `Sent from the app: the page ${page}, in the theme ${theme}, on a ${screen}.${
    files.length === 0
      ? ""
      : `\n\nScreenshots: ${files.join(", ")}. They stay in Cody, because anyone can read this page.`
  }`;

/** Saves what a person approved. It throws when a text has a secret or a name in it. */
export function saveFeedback(
  db: Db,
  actor: Actor & { userId: number },
  items: readonly FeedbackItem[],
  place: FeedbackPlace,
  { dir, attachmentIds }: { dir: string; attachmentIds: readonly number[] },
): number[] {
  const names = privateNames(db);
  const open = new Set(openFeedback(db).map((o) => o.number));
  return transaction(db, () => {
    const pictures = picturesOf(db, actor.userId, attachmentIds);
    const { next } = db.prepare("SELECT COALESCE(MAX(id), 0) + 1 AS next FROM feedback").get() as {
      next: number;
    };
    const files = pictures.map(({ ending }, i) => `feedback-${next}-${i + 1}.${ending}`);
    const ids = items.map((item) => {
      const [title, body] = [inert(item.title).replace(/\s+/g, " "), inert(item.body)];
      guardWrite(title, body);
      // The whole text as it was typed. `inert` takes the @ out of an address.
      if (hasContact(`${item.title}\n${item.body}`)) {
        throw new FeedbackError(
          "It has an email address or a phone number in it. Anyone can read it, so take that out.",
        );
      }
      if (title === "") throw new FeedbackError("Give it a title first.");
      const [name] = namesIn(`${title}\n${body}`, names);
      if (name) {
        throw new FeedbackError(`It still says "${name}". Anyone can read it, so take that out.`);
      }
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO feedback (user_id, title, body, labels, same_as, state, created_at, files)
           VALUES (?, ?, ?, ?, ?, 'waiting', ?, ?)`,
        )
        .run(
          actor.userId,
          title,
          [body, placeLine(place, files)].filter(Boolean).join("\n\n---\n"),
          labelsFor(item).join(","),
          item.sameAs !== null && open.has(item.sameAs) ? item.sameAs : null,
          new Date().toISOString(),
          JSON.stringify(files),
        );
      const id = Number(lastInsertRowid);
      recordChange(db, actor, {
        entity: "feedback",
        entityId: id,
        action: "create",
        summary: `Sent feedback: "${title}"`,
      });
      return id;
    });
    // Last, so a text that is refused leaves no picture behind.
    if (pictures.length > 0) mkdirSync(dir, { recursive: true });
    for (const [i, { id, data }] of pictures.entries()) {
      writeFileSync(join(dir, files[i] as string), data);
      dropUpload(db, actor.userId, id);
    }
    return ids;
  });
}

/** An upload from the tab has done its job. One from the chat stays with its message. */
function dropUpload(db: Db, userId: number, id: number): void {
  try {
    deleteUnsent(db, userId, id);
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
  }
}

/** One at a time, so the job and a person can't send the same one twice. */
let sending: Promise<void> = Promise.resolve();

export function sendWaiting(db: Db, issues: Issues | null): Promise<void> {
  if (!issues) return Promise.resolve();
  sending = sending.then(async () => {
    const rows = db
      .prepare("SELECT * FROM feedback WHERE state = 'waiting' ORDER BY id LIMIT 20")
      .all() as unknown as Row[];
    for (const { id, title, body, labels, same_as } of rows) {
      try {
        const { number, url } = same_as
          ? await issues.comment(same_as, `**${title}**\n\n${body}`)
          : await issues.create({ title, body, labels: labels.split(",") });
        db.prepare("UPDATE feedback SET state = 'sent', issue = ?, url = ? WHERE id = ?").run(
          number,
          url,
          id,
        );
      } catch (error) {
        console.error("Feedback waits for GitHub:", error instanceof Error ? error.message : "");
        // The next one would fail in the same way.
        return;
      }
    }
  });
  return sending;
}

export const sentFeedback = (db: Db, ids: readonly number[]): FeedbackSent[] =>
  ids.map((id) => {
    const row = db.prepare("SELECT title, url FROM feedback WHERE id = ?").get(id) as unknown;
    return row as FeedbackSent;
  });

// ---------------------------------------------------------------- when it is live

/** The first hour a notification may come, and the first it may not. */
const AWAKE = { from: 8, until: 21 };

/**
 * Looks at the issues that are open. A closed one is live once this server started after it,
 * because a change reaches Cody with a restart.
 */
export async function followUp(
  db: Db,
  issues: Issues,
  notifier: Notifier,
  timezone: string,
  now: Date,
  startedAt: Date,
  dir: string,
): Promise<void> {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      hourCycle: "h23",
    }).format(now),
  );
  if (hour < AWAKE.from || hour >= AWAKE.until) return;
  const rows = db
    .prepare("SELECT * FROM feedback WHERE state = 'sent' ORDER BY id LIMIT 200")
    .all() as unknown as Row[];
  for (const issue of new Set(rows.map((r) => r.issue as number))) {
    const closed = await issues.closed(issue);
    if (!closed || (closed.done && Date.parse(closed.at) >= startedAt.getTime())) continue;
    const mine = rows.filter((r) => r.issue === issue);
    db.prepare("UPDATE feedback SET state = ? WHERE state = 'sent' AND issue = ?").run(
      closed.done ? "done" : "dropped",
      issue,
    );
    dropPictures(
      db,
      dir,
      mine.flatMap((r) => JSON.parse(r.files) as string[]),
    );
    if (!closed.done) continue;
    // Somebody who asked twice hears once.
    const latest = new Map(mine.map((r) => [r.user_id, r]));
    for (const [userId, { title }] of latest) {
      const wants = resolveSettings(db, userId).find((s) => s.key === "notifyOnFeedback");
      if (wants?.effective !== true) continue;
      await notifyUser(db, notifier, userId, {
        title: "Your feedback is live",
        body: title,
        url: "/",
        tag: `feedback-${issue}`,
      });
    }
  }
}

const STARTED = new Date();

export function feedbackJob(db: Db, issues: Issues, notifier: Notifier, dir: string): Job {
  return {
    name: "feedback",
    due: () => true,
    run: async ({ now, timezone }) => {
      await sendWaiting(db, issues);
      await followUp(db, issues, notifier, timezone, now, STARTED, dir);
    },
  };
}
