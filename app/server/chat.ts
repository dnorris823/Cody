// Each person's conversation with Cody (issue 28).
//
// Messages are checked with the never-store guard before they are saved, the
// same as every other write of free text. A message is not a change to family
// data, so it gets no history entry. The changes Cody makes through its tools
// go through repo.ts and are logged there, marked as Cody.

import { guardWrite } from "../shared/neverStore.ts";
import type { ChatMessage } from "../shared/types.ts";
import type { Db } from "./db.ts";

/** How many earlier messages Cody rereads with each new question. */
export const CONTEXT_MESSAGES = 20;

type Row = Record<string, unknown>;

function toMessage(row: Row): ChatMessage {
  return {
    id: row.id as number,
    role: row.role as ChatMessage["role"],
    text: row.text as string,
    createdAt: row.created_at as string,
  };
}

function startedAt(db: Db, userId: number): string {
  const row = db.prepare("SELECT started_at FROM chat_state WHERE user_id = ?").get(userId) as
    | Row
    | undefined;
  return (row?.started_at as string | undefined) ?? "";
}

/** The current conversation, oldest first. */
export function listChat(db: Db, userId: number, limit = 100): ChatMessage[] {
  const rows = db
    .prepare(
      `SELECT * FROM chat_messages WHERE user_id = ? AND created_at >= ?
       ORDER BY id DESC LIMIT ?`,
    )
    .all(userId, startedAt(db, userId), limit) as Row[];
  return rows.reverse().map(toMessage);
}

/** Save one message. Throws `NeverStoreError` before saving anything risky. */
export function saveChatMessage(
  db: Db,
  userId: number,
  role: ChatMessage["role"],
  text: string,
): ChatMessage {
  guardWrite(text);
  const at = new Date().toISOString();
  const result = db
    .prepare("INSERT INTO chat_messages (user_id, role, text, created_at) VALUES (?, ?, ?, ?)")
    .run(userId, role, text, at);
  return { id: Number(result.lastInsertRowid), role, text, createdAt: at };
}

/** Start a fresh conversation. Earlier messages stay in the database. */
export function newConversation(db: Db, userId: number): void {
  db.prepare(
    `INSERT INTO chat_state (user_id, started_at) VALUES (?, ?)
     ON CONFLICT (user_id) DO UPDATE SET started_at = excluded.started_at`,
  ).run(userId, new Date().toISOString());
}

export interface AgentRun {
  userId: number | null;
  kind: string;
  model: string;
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
    `INSERT INTO agent_runs (user_id, kind, model, started_at, duration_ms, turns,
       input_tokens, output_tokens, cost_usd, outcome, error)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    run.userId,
    run.kind,
    run.model,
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
