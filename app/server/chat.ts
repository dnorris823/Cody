// Each person's chats with Cody (issues 28 and 170).
//
// Messages and titles are checked with the never-store guard before they are
// saved, the same as every other write of free text. A message is not a
// change to family data, so it gets no history entry. The changes Cody makes
// through its tools go through repo.ts and are logged there, marked as Cody.
//
// A chat belongs to one person. Every function that takes a conversation id
// also takes the person's id, and treats someone else's chat as missing.

import { guardWrite } from "../shared/neverStore.ts";
import type { ChatChoice, ChatConversation, ChatMessage } from "../shared/types.ts";
import { attachmentsFor, linkAttachments } from "./attachments.ts";
import { type Db, transaction } from "./db.ts";
import { NotFoundError } from "./repo.ts";

/** How many earlier messages Cody rereads with each new question. */
export const CONTEXT_MESSAGES = 20;

/** The longest title, typed or Cody's. */
export const TITLE_MAX = 80;

type Row = Record<string, unknown>;

function toMessage(row: Row): ChatMessage {
  return {
    id: row.id as number,
    role: row.role as ChatMessage["role"],
    text: row.text as string,
    createdAt: row.created_at as string,
    model: (row.model as string | null) ?? null,
    effort: (row.effort as string | null) ?? null,
    attachments: [],
  };
}

function toConversation(row: Row): ChatConversation {
  return {
    id: row.id as number,
    title: (row.title as string | null) ?? null,
    pinned: row.pinned === 1,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    model: (row.model as string | null) ?? null,
    effort: (row.effort as string | null) ?? null,
  };
}

/** A person's own chat, or null if it doesn't exist or belongs to someone else. */
export function findConversation(db: Db, userId: number, id: number): ChatConversation | null {
  const row = db
    .prepare("SELECT * FROM chat_conversations WHERE id = ? AND user_id = ?")
    .get(id, userId) as Row | undefined;
  return row ? toConversation(row) : null;
}

/** Like `findConversation`, but throws `NotFoundError`, so the API answers 404. */
export function getConversation(db: Db, userId: number, id: number): ChatConversation {
  const found = findConversation(db, userId, id);
  if (!found) throw new NotFoundError(`No chat ${id}`);
  return found;
}

/** The chat the person used last, or null if they have none. */
export function latestConversation(db: Db, userId: number): ChatConversation | null {
  const row = db
    .prepare(
      "SELECT * FROM chat_conversations WHERE user_id = ? ORDER BY updated_at DESC, id DESC LIMIT 1",
    )
    .get(userId) as Row | undefined;
  return row ? toConversation(row) : null;
}

/** `%`, `_` and `\` match themselves in a LIKE search. */
function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/**
 * A person's chats, pinned first, then the most recently used. With `q`, only
 * chats whose title or any message contains it, ignoring case.
 */
export function listConversations(db: Db, userId: number, q = ""): ChatConversation[] {
  const search = q.trim();
  const rows = search
    ? (db
        .prepare(
          `SELECT * FROM chat_conversations c WHERE c.user_id = ? AND (
             c.title LIKE ? ESCAPE '\\'
             OR EXISTS (SELECT 1 FROM chat_messages m
                        WHERE m.conversation_id = c.id AND m.text LIKE ? ESCAPE '\\'))
           ORDER BY c.pinned DESC, c.updated_at DESC, c.id DESC`,
        )
        .all(userId, likePattern(search), likePattern(search)) as Row[])
    : (db
        .prepare(
          `SELECT * FROM chat_conversations WHERE user_id = ?
           ORDER BY pinned DESC, updated_at DESC, id DESC`,
        )
        .all(userId) as Row[]);
  return rows.map(toConversation);
}

/** A chat's latest messages, oldest first. */
export function listChat(
  db: Db,
  userId: number,
  conversationId: number,
  limit = 200,
): ChatMessage[] {
  const rows = db
    .prepare(
      `SELECT * FROM chat_messages WHERE conversation_id = ? AND user_id = ?
       ORDER BY id DESC LIMIT ?`,
    )
    .all(conversationId, userId, limit) as Row[];
  const messages = rows.reverse().map(toMessage);
  const files = attachmentsFor(
    db,
    messages.map((m) => m.id),
  );
  for (const m of messages) m.attachments = files.get(m.id) ?? [];
  return messages;
}

/** Start an empty chat. `answer` calls this only once the first message passes the guard. */
export function createConversation(db: Db, userId: number): ChatConversation {
  const at = new Date().toISOString();
  const result = db
    .prepare("INSERT INTO chat_conversations (user_id, created_at, updated_at) VALUES (?, ?, ?)")
    .run(userId, at, at);
  return getConversation(db, userId, Number(result.lastInsertRowid));
}

/** Save one message. Throws `NeverStoreError` before saving anything risky. */
export function saveChatMessage(
  db: Db,
  userId: number,
  conversationId: number,
  role: ChatMessage["role"],
  text: string,
  /** On an answer, the model and thinking level that wrote it. */
  by: ChatChoice | null = null,
  /** Uploads to tie to this message, already checked with `checkUnsent`. */
  attachmentIds: number[] = [],
): ChatMessage {
  guardWrite(text);
  getConversation(db, userId, conversationId);
  const at = new Date().toISOString();
  const model = by?.model ?? null;
  const effort = by?.effort ?? null;
  return transaction(db, () => {
    const result = db
      .prepare(
        `INSERT INTO chat_messages (conversation_id, user_id, role, text, created_at, model, effort)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(conversationId, userId, role, text, at, model, effort);
    db.prepare("UPDATE chat_conversations SET updated_at = ? WHERE id = ?").run(at, conversationId);
    const id = Number(result.lastInsertRowid);
    linkAttachments(db, attachmentIds, id);
    const attachments = attachmentIds.length > 0 ? (attachmentsFor(db, [id]).get(id) ?? []) : [];
    return { id, role, text, createdAt: at, model, effort, attachments };
  });
}

/** Remember the model and thinking level a chat runs on, for its next message on. */
export function setConversationChoice(
  db: Db,
  userId: number,
  id: number,
  choice: ChatChoice,
): ChatConversation {
  getConversation(db, userId, id);
  db.prepare("UPDATE chat_conversations SET model = ?, effort = ? WHERE id = ?").run(
    choice.model,
    choice.effort,
    id,
  );
  return getConversation(db, userId, id);
}

/** Rename or pin a chat. A title passes the guard first. Null clears the title. */
export function updateConversation(
  db: Db,
  userId: number,
  id: number,
  change: { title?: string | null; pinned?: boolean },
): ChatConversation {
  getConversation(db, userId, id);
  if (change.title !== undefined) {
    const title = change.title === null ? null : change.title.trim().slice(0, TITLE_MAX) || null;
    if (title !== null) guardWrite(title);
    db.prepare("UPDATE chat_conversations SET title = ? WHERE id = ?").run(title, id);
  }
  if (change.pinned !== undefined) {
    db.prepare("UPDATE chat_conversations SET pinned = ? WHERE id = ?").run(
      change.pinned ? 1 : 0,
      id,
    );
  }
  return getConversation(db, userId, id);
}

/** Delete a chat and its messages for good. */
export function deleteConversation(db: Db, userId: number, id: number): void {
  getConversation(db, userId, id);
  // ON DELETE CASCADE removes the messages.
  db.prepare("DELETE FROM chat_conversations WHERE id = ?").run(id);
}

export interface AgentRun {
  userId: number | null;
  kind: string;
  model: string;
  /** The thinking level, on a chat run. */
  effort?: string | null;
  startedAt: string;
  durationMs: number;
  turns: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  outcome: string;
  error: string | null;
}

/** Record what one agent run cost. Issue 38 reads these after the first month. */
export function recordRun(db: Db, run: AgentRun): void {
  db.prepare(
    `INSERT INTO agent_runs (user_id, kind, model, effort, started_at, duration_ms, turns,
       input_tokens, output_tokens, cost_usd, outcome, error)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    run.userId,
    run.kind,
    run.model,
    run.effort ?? null,
    run.startedAt,
    run.durationMs,
    run.turns,
    run.inputTokens,
    run.outputTokens,
    run.costUsd,
    run.outcome,
    run.error,
  );
}
