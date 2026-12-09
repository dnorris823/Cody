// Files attached to chat messages (issue 170).
//
// A file is uploaded on its own, before the message that carries it. The
// server finds its type from its bytes, not its name. A text or Word file's
// words pass the never-store guard, the same as a typed message. The guard
// can't read an image or a PDF. Deleting their contents after 30 days is the
// limit on that risk (docs/DECISIONS.md, 2026-12-08).
//
// A file belongs to the person who uploaded it. Every function that takes an
// attachment id also takes the person's id, and treats someone else's file
// as missing.

import type { SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import {
  ATTACHMENT_KEEP_DAYS,
  ATTACHMENT_MAX_BYTES,
  ATTACHMENTS_PER_MESSAGE,
  type AttachmentType,
  DOCX_TYPE,
  formatBytes,
  IMAGE_MAX_BYTES,
  isImageType,
} from "../shared/attachments.ts";
import { guardWrite } from "../shared/neverStore.ts";
import type { ChatAttachment } from "../shared/types.ts";
import type { Db } from "./db.ts";
import { docxText, isDocx } from "./docx.ts";
import { NotFoundError } from "./repo.ts";
import { daily, type Job } from "./scheduler.ts";

/** A file Cody can't take. The API answers 422 with the message. */
export class AttachmentError extends Error {
  override name = "AttachmentError";
}

/** The most of a text or Word file the model reads. About 50,000 tokens. */
export const TEXT_MAX_CHARS = 200_000;
/** An upload never sent with a message is deleted after a day. */
const UNSENT_KEEP_MS = 86_400_000;
const NAME_MAX = 200;

type Row = Record<string, unknown>;
type Content = Exclude<SDKUserMessage["message"]["content"], string>;
export type Block = Content[number];

function startsWith(bytes: Buffer, ...values: number[]): boolean {
  return values.every((v, i) => bytes[i] === v);
}

/** Plain text in UTF-8 with no NUL bytes, or null. */
function utf8Text(bytes: Buffer): string | null {
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** The file's type from its first bytes. A text file's name says which kind. */
export function sniff(bytes: Buffer, name: string): AttachmentType | null {
  if (startsWith(bytes, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (startsWith(bytes, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  const head = bytes.toString("latin1", 0, 12);
  if (head.startsWith("GIF87a") || head.startsWith("GIF89a")) return "image/gif";
  if (head.startsWith("RIFF") && head.slice(8, 12) === "WEBP") return "image/webp";
  if (head.startsWith("%PDF-")) return "application/pdf";
  if (isDocx(bytes)) return DOCX_TYPE;
  if (utf8Text(bytes) === null) return null;
  const lower = name.toLowerCase();
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "text/markdown";
  return "text/plain";
}

/** A file name with no folders or control characters, at most 200 characters. */
export function cleanName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this removes
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return clean.slice(0, NAME_MAX) || "file";
}

function toAttachment(row: Row): ChatAttachment {
  return {
    id: row.id as number,
    name: row.name as string,
    type: row.type as string,
    size: row.size as number,
    createdAt: row.created_at as string,
    expired: row.expired_at !== null,
  };
}

/**
 * Check and keep one uploaded file, not yet tied to a message. Throws
 * `AttachmentError` for a file Cody can't take, and `NeverStoreError` for a
 * name or text the guard refuses. Neither saves anything.
 */
export function saveAttachment(
  db: Db,
  userId: number,
  rawName: string,
  bytes: Buffer,
  now = new Date(),
): ChatAttachment {
  const name = cleanName(rawName);
  guardWrite(name);
  if (bytes.length === 0) throw new AttachmentError(`${name} is empty.`);
  if (bytes.length > ATTACHMENT_MAX_BYTES) {
    throw new AttachmentError(
      `${name} is ${formatBytes(bytes.length)}. Cody takes files up to ${formatBytes(ATTACHMENT_MAX_BYTES)}.`,
    );
  }
  const type = sniff(bytes, name);
  if (!type) {
    throw new AttachmentError(
      `Cody can't read ${name}. It takes photos, screenshots, PDFs, text files and Word files.`,
    );
  }
  if (isImageType(type) && bytes.length > IMAGE_MAX_BYTES) {
    throw new AttachmentError(
      `${name} is too large for an image. Try a screenshot, or a smaller photo.`,
    );
  }
  let text: string | null = null;
  if (type === DOCX_TYPE) text = docxText(bytes);
  else if (type.startsWith("text/")) text = utf8Text(bytes);
  if (text !== null) {
    // The same rule as a typed message: a secret is neither sent nor saved.
    guardWrite(text);
    if (text.length > TEXT_MAX_CHARS) {
      text = `${text.slice(0, TEXT_MAX_CHARS)}\n\n[Cody read only the first ${TEXT_MAX_CHARS.toLocaleString("en-US")} characters of this file.]`;
    }
  }
  const result = db
    .prepare(
      `INSERT INTO chat_attachments (user_id, name, type, size, data, text, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(userId, name, type, bytes.length, bytes, text, now.toISOString());
  return toAttachment(
    db.prepare("SELECT * FROM chat_attachments WHERE id = ?").get(result.lastInsertRowid) as Row,
  );
}

/** A person's own file, with its bytes. Throws `NotFoundError` if missing or expired. */
export function readAttachment(
  db: Db,
  userId: number,
  id: number,
): ChatAttachment & { data: Buffer } {
  const row = db
    .prepare("SELECT * FROM chat_attachments WHERE id = ? AND user_id = ?")
    .get(id, userId) as Row | undefined;
  if (!row) throw new NotFoundError(`No file ${id}`);
  if (row.data === null) throw new NotFoundError("That file was deleted after 30 days.");
  return { ...toAttachment(row), data: Buffer.from(row.data as Uint8Array) };
}

/** Remove an upload that hasn't been sent. A sent file goes with its chat. */
export function deleteUnsent(db: Db, userId: number, id: number): void {
  const result = db
    .prepare("DELETE FROM chat_attachments WHERE id = ? AND user_id = ? AND message_id IS NULL")
    .run(id, userId);
  if (result.changes === 0) throw new NotFoundError(`No unsent file ${id}`);
}

/**
 * Check that each id is the person's own upload, not yet sent and not
 * expired, and that there are few enough. Throws before anything is sent.
 */
export function checkUnsent(db: Db, userId: number, ids: number[]): ChatAttachment[] {
  const unique = [...new Set(ids)];
  if (unique.length > ATTACHMENTS_PER_MESSAGE) {
    throw new AttachmentError(`One message can carry ${ATTACHMENTS_PER_MESSAGE} files at most.`);
  }
  return unique.map((id) => {
    const row = db
      .prepare(
        `SELECT * FROM chat_attachments
         WHERE id = ? AND user_id = ? AND message_id IS NULL AND expired_at IS NULL`,
      )
      .get(id, userId) as Row | undefined;
    if (!row) throw new AttachmentError("A file was removed before sending. Attach it again.");
    return toAttachment(row);
  });
}

/** Tie checked uploads to the message that carries them. */
export function linkAttachments(db: Db, ids: number[], messageId: number): void {
  const link = db.prepare("UPDATE chat_attachments SET message_id = ? WHERE id = ?");
  for (const id of ids) link.run(messageId, id);
}

/** Each message's files, oldest first. */
export function attachmentsFor(db: Db, messageIds: number[]): Map<number, ChatAttachment[]> {
  const out = new Map<number, ChatAttachment[]>();
  if (messageIds.length === 0) return out;
  const rows = db
    .prepare(
      `SELECT * FROM chat_attachments WHERE message_id IN (${messageIds.map(() => "?").join(",")})
       ORDER BY id`,
    )
    .all(...messageIds) as Row[];
  for (const row of rows) {
    const list = out.get(row.message_id as number) ?? [];
    list.push(toAttachment(row));
    out.set(row.message_id as number, list);
  }
  return out;
}

/** One file as the model reads it, with roughly how many bytes it adds to a request. */
export interface ModelFile {
  id: number;
  name: string;
  blocks: Block[];
  requestBytes: number;
}

/** The files the model can still read, in the order given. Expired files are skipped. */
export function modelFiles(db: Db, userId: number, ids: number[]): ModelFile[] {
  const out: ModelFile[] = [];
  for (const id of ids) {
    const row = db
      .prepare("SELECT * FROM chat_attachments WHERE id = ? AND user_id = ? AND data IS NOT NULL")
      .get(id, userId) as Row | undefined;
    if (!row) continue;
    const name = row.name as string;
    const type = row.type as string;
    const label: Block = { type: "text", text: `Attached file: ${name}` };
    if (typeof row.text === "string") {
      const text = `<file name="${name.replace(/"/g, "'")}">\n${row.text}\n</file>`;
      out.push({ id, name, blocks: [{ type: "text", text }], requestBytes: text.length });
      continue;
    }
    const data = Buffer.from(row.data as Uint8Array).toString("base64");
    if (type === "application/pdf") {
      out.push({
        id,
        name,
        blocks: [
          {
            type: "document",
            source: { type: "base64", media_type: "application/pdf", data },
            title: name,
          },
        ],
        requestBytes: data.length,
      });
    } else if (isImageType(type)) {
      out.push({
        id,
        name,
        blocks: [
          label,
          {
            type: "image",
            source: {
              type: "base64",
              media_type: type as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
              data,
            },
          },
        ],
        requestBytes: data.length,
      });
    }
  }
  return out;
}

/**
 * Clear the contents of files older than 30 days, and delete uploads that were
 * never sent. Returns how many files expired.
 */
export function expireAttachments(db: Db, now = new Date()): number {
  const cutoff = new Date(now.getTime() - ATTACHMENT_KEEP_DAYS * 86_400_000).toISOString();
  const expired = db
    .prepare(
      `UPDATE chat_attachments SET data = NULL, text = NULL, expired_at = ?
       WHERE expired_at IS NULL AND created_at < ?`,
    )
    .run(now.toISOString(), cutoff);
  const unsentCutoff = new Date(now.getTime() - UNSENT_KEEP_MS).toISOString();
  db.prepare("DELETE FROM chat_attachments WHERE message_id IS NULL AND created_at < ?").run(
    unsentCutoff,
  );
  return Number(expired.changes);
}

/** Once a day. A run missed while the PC was off happens on the next start (D20). */
export const expireAttachmentsJob: Job = daily("expire-chat-files", "04:00", (ctx) => {
  expireAttachments(ctx.db, ctx.now);
});
