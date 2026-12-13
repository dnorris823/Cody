// Files attached to chat messages (issue 170), with a fake Agent SDK.
// Invented people and files only. No real family data in this repository.

import { crc32, deflateRawSync } from "node:zlib";
import type { SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import { beforeEach, describe, expect, it } from "vitest";
import { answer, filesForRun, type QueryFn } from "../server/agent/chat.ts";
import { TITLE_PROMPT } from "../server/agent/title.ts";
import { createApp } from "../server/app.ts";
import {
  AttachmentError,
  cleanName,
  expireAttachments,
  type ModelFile,
  saveAttachment,
  sniff,
} from "../server/attachments.ts";
import type { Calendar } from "../server/calendar.ts";
import { deleteConversation, latestConversation, listChat } from "../server/chat.ts";
import type { Config } from "../server/config.ts";
import { type Db, openDb } from "../server/db.ts";
import { DocxError, docxText, isDocx } from "../server/docx.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";
import { DOCX_TYPE } from "../shared/attachments.ts";
import { NeverStoreError } from "../shared/neverStore.ts";
import type { ChatAttachment, ChatConversation, ChatEvent, User } from "../shared/types.ts";
import { testConfig } from "./helpers.ts";

const config: Config = { ...testConfig, anthropicApiKey: "test-key" };
const calendar: Calendar = {
  eventsBetween: async () => [],
  range: async () => ({ status: "not-connected" }),
  yearAhead: async () => ({ from: "2026-12-07", to: "2027-12-07", events: [] }),
  details: async () => ({ status: "not-found" }),
};
const system: repo.Actor = { userId: null, via: "system" };

// The smallest files of each kind. Only the first bytes matter to the sniffer.
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const JPEG = Buffer.from("ffd8ffe000104a464946", "hex");
const GIF = Buffer.from("GIF89a\x01\x00\x01\x00", "latin1");
const WEBP = Buffer.from("RIFF\x24\x00\x00\x00WEBPVP8 ", "latin1");
const PDF = Buffer.from("%PDF-1.4\n% invented\n", "latin1");

/** A zip with the given files, deflated, as Word writes them. */
function zip(files: Record<string, string | Buffer>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
    const data = deflateRawSync(raw);
    const nameBytes = Buffer.from(name, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc32(raw), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc32(raw), 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, data);
    centrals.push(central, nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

function docx(paragraphs: string[]): Buffer {
  const body = paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`);
  return zip({
    "[Content_Types].xml": "<Types/>",
    "word/document.xml": `<?xml version="1.0"?><w:document><w:body>${body.join("")}</w:body></w:document>`,
  });
}

let db: Db;
let alex: User;
let sam: User;

beforeEach(() => {
  db = openDb(":memory:");
  alex = repo.createUser(db, system, { name: "Alex", tailscaleLogin: "alex@example.com" });
  sam = repo.createUser(db, system, { name: "Sam", tailscaleLogin: "sam@example.com" });
});

describe("sniff", () => {
  it("finds the type from the bytes, not the name", () => {
    expect(sniff(PNG, "photo.pdf")).toBe("image/png");
    expect(sniff(JPEG, "x")).toBe("image/jpeg");
    expect(sniff(GIF, "x")).toBe("image/gif");
    expect(sniff(WEBP, "x")).toBe("image/webp");
    expect(sniff(PDF, "letter.png")).toBe("application/pdf");
    expect(sniff(docx(["Hi"]), "notes.txt")).toBe(DOCX_TYPE);
  });

  it("names a text file's kind from its extension", () => {
    const text = Buffer.from("a,b\n1,2\n");
    expect(sniff(text, "list.csv")).toBe("text/csv");
    expect(sniff(text, "plan.md")).toBe("text/markdown");
    expect(sniff(text, "plan")).toBe("text/plain");
  });

  it("refuses anything else", () => {
    expect(sniff(Buffer.from([0, 1, 2, 3, 0xff]), "x.bin")).toBeNull();
    // A zip that isn't a Word file.
    expect(sniff(zip({ "a.txt": "hi" }), "x.docx")).toBeNull();
    expect(sniff(Buffer.from([0xc3, 0x28]), "bad.txt")).toBeNull();
  });

  it("strips folders and control characters from a name", () => {
    expect(cleanName("C:\\Users\\x\\scan.pdf")).toBe("scan.pdf");
    expect(cleanName("../../etc/passwd")).toBe("passwd");
    expect(cleanName("a\u0000b\nc.txt")).toBe("abc.txt");
    expect(cleanName("   ")).toBe("file");
  });
});

describe("docxText", () => {
  it("reads paragraphs, tabs and escaped characters", () => {
    const text = docxText(docx(["Bin day", "Tuesday &amp; Friday", "5 &lt; 6 &#x263A;"]));
    expect(text).toBe("Bin day\nTuesday & Friday\n5 < 6 ☺");
    // A tab sits between runs.
    const tabbed = zip({
      "word/document.xml":
        "<w:document><w:p><w:r><w:t>A</w:t><w:tab/><w:t>B</w:t></w:r></w:p></w:document>",
    });
    expect(docxText(tabbed)).toBe("A\tB");
    expect(isDocx(tabbed)).toBe(true);
  });

  it("refuses a zip bomb instead of filling memory", () => {
    const bomb = zip({ "word/document.xml": Buffer.alloc(60 * 1024 * 1024) });
    expect(() => docxText(bomb)).toThrow(DocxError);
  });

  it("refuses a damaged file", () => {
    expect(() => docxText(Buffer.from("PK\u0003\u0004 not really"))).toThrow(DocxError);
  });
});

describe("saveAttachment", () => {
  const count = () =>
    (db.prepare("SELECT COUNT(*) AS n FROM chat_attachments").get() as { n: number }).n;

  it("keeps a file and the words the model reads", () => {
    const saved = saveAttachment(db, alex.id, "plan.docx", docx(["Pack the car"]));
    expect(saved).toMatchObject({ name: "plan.docx", type: DOCX_TYPE, expired: false });
    const row = db.prepare("SELECT text FROM chat_attachments").get() as { text: string };
    expect(row.text).toBe("Pack the car");
  });

  it("refuses a text or Word file holding a card number, and saves nothing", () => {
    const card = Buffer.from("Pay with 4111 1111 1111 1111");
    expect(() => saveAttachment(db, alex.id, "pay.txt", card)).toThrow(NeverStoreError);
    expect(() => saveAttachment(db, alex.id, "pay.docx", docx(["password: hunter22"]))).toThrow(
      NeverStoreError,
    );
    expect(count()).toBe(0);
  });

  it("refuses a name the guard refuses", () => {
    expect(() => saveAttachment(db, alex.id, "password: hunter22.png", PNG)).toThrow(
      NeverStoreError,
    );
  });

  it("refuses empty, unknown and oversized files", () => {
    expect(() => saveAttachment(db, alex.id, "a.txt", Buffer.alloc(0))).toThrow(AttachmentError);
    expect(() => saveAttachment(db, alex.id, "a.bin", Buffer.from([0, 1, 2]))).toThrow(
      /photos, screenshots, PDFs/,
    );
    const bigImage = Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024)]);
    expect(() => saveAttachment(db, alex.id, "big.png", bigImage)).toThrow(/too large/);
    const huge = Buffer.concat([PDF, Buffer.alloc(26 * 1024 * 1024)]);
    expect(() => saveAttachment(db, alex.id, "huge.pdf", huge)).toThrow(/up to 25.0 MB/);
    expect(count()).toBe(0);
  });
});

describe("expireAttachments", () => {
  it("clears contents after 30 days and keeps the name", async () => {
    const at = new Date("2026-11-01T12:00:00Z");
    const file = saveAttachment(db, alex.id, "a.png", PNG, at);
    const chat = await sendWith([file]);
    expect(expireAttachments(db, new Date("2026-11-30T12:00:00Z"))).toBe(0);
    expect(expireAttachments(db, new Date("2026-12-02T12:00:00Z"))).toBe(1);
    const [message] = listChat(db, alex.id, chat.id);
    expect(message?.attachments).toEqual([
      expect.objectContaining({ name: "a.png", expired: true }),
    ]);
    const row = db.prepare("SELECT data, text FROM chat_attachments").get();
    expect(row).toEqual({ data: null, text: null });
  });

  it("deletes an upload nobody sent after a day", () => {
    saveAttachment(db, alex.id, "a.png", PNG, new Date("2026-12-01T00:00:00Z"));
    expireAttachments(db, new Date("2026-12-02T01:00:00Z"));
    const left = db.prepare("SELECT COUNT(*) AS n FROM chat_attachments").get() as { n: number };
    expect(left.n).toBe(0);
  });
});

/** What the fake SDK was handed on each run. */
interface Seen {
  text: string;
  blocks: Array<Record<string, unknown>>;
}

function fakeQuery(seen: Seen[] = []): QueryFn {
  return ((params: {
    prompt: string | AsyncIterable<SDKUserMessage>;
    options?: { systemPrompt?: unknown };
  }) =>
    (async function* () {
      if (params.options?.systemPrompt === TITLE_PROMPT) {
        // A new chat's title run isn't what these tests look at.
      } else if (typeof params.prompt === "string") {
        seen.push({ text: params.prompt, blocks: [] });
      } else {
        for await (const m of params.prompt) {
          const content = m.message.content as unknown as Array<Record<string, unknown>>;
          seen.push({ text: String(content.at(-1)?.text ?? ""), blocks: content });
        }
      }
      yield { type: "assistant", message: { content: [{ type: "text", text: "Got it." }] } };
      yield {
        type: "result",
        subtype: "success",
        num_turns: 1,
        total_cost_usd: 0.001,
        usage: {
          input_tokens: 10,
          output_tokens: 2,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      };
    })()) as unknown as QueryFn;
}

const deps = (seen: Seen[] = []) => ({
  db,
  config,
  notifier: memoryNotifier(),
  calendar,
  queryFn: fakeQuery(seen),
});

async function collect(events: AsyncGenerator<ChatEvent>): Promise<ChatEvent[]> {
  const out: ChatEvent[] = [];
  for await (const e of events) out.push(e);
  return out;
}

async function sendWith(
  files: ChatAttachment[],
  text = "What's this?",
  seen: Seen[] = [],
): Promise<ChatConversation> {
  await collect(answer(deps(seen), alex, text, null, { attachmentIds: files.map((f) => f.id) }));
  return latestConversation(db, alex.id) as ChatConversation;
}

describe("sending files to Cody", () => {
  it("sends images, PDFs and text as content blocks, words last", async () => {
    const seen: Seen[] = [];
    const image = saveAttachment(db, alex.id, "fridge.png", PNG);
    const letter = saveAttachment(db, alex.id, "school.pdf", PDF);
    const list = saveAttachment(db, alex.id, "list.csv", Buffer.from("milk,2\neggs,12\n"));
    const chat = await sendWith([image, letter, list], "What do we need?", seen);

    const blocks = seen[0]?.blocks ?? [];
    expect(blocks.map((b) => b.type)).toEqual(["text", "image", "document", "text", "text"]);
    expect(blocks[1]).toMatchObject({
      source: { type: "base64", media_type: "image/png", data: PNG.toString("base64") },
    });
    expect(blocks[2]).toMatchObject({
      title: "school.pdf",
      source: { media_type: "application/pdf" },
    });
    expect(blocks[3]?.text).toContain('<file name="list.csv">\nmilk,2\neggs,12\n');
    expect(seen[0]?.text).toBe("What do we need? [attached: fridge.png, school.pdf, list.csv]");

    const [message] = listChat(db, alex.id, chat.id);
    expect(message?.attachments.map((a) => a.name)).toEqual([
      "fridge.png",
      "school.pdf",
      "list.csv",
    ]);
  });

  it("sends a file with no words", async () => {
    const seen: Seen[] = [];
    await sendWith([saveAttachment(db, alex.id, "a.png", PNG)], "", seen);
    expect(seen[0]?.text).toBe("(no words, only files) [attached: a.png]");
  });

  it("sends earlier files again with a follow-up, and skips expired ones", async () => {
    const seen: Seen[] = [];
    const old = saveAttachment(db, alex.id, "old.png", PNG, new Date("2026-10-01T00:00:00Z"));
    const chat = await sendWith([old], "First", seen);
    const recent = saveAttachment(db, alex.id, "recent.pdf", PDF);
    await collect(
      answer(deps(seen), alex, "Second", null, {
        conversationId: chat.id,
        attachmentIds: [recent.id],
      }),
    );
    await collect(answer(deps(seen), alex, "Third", null, { conversationId: chat.id }));
    expect(seen[2]?.blocks.filter((b) => b.type !== "text").length).toBe(2);

    expireAttachments(db, new Date("2026-11-15T00:00:00Z"));
    await collect(answer(deps(seen), alex, "Fourth", null, { conversationId: chat.id }));
    expect(seen[3]?.blocks.map((b) => b.type)).toEqual(["document", "text"]);
    expect(seen[3]?.text).toContain("Alex: First [attached: old.png]");
  });

  it("sends no files and a plain prompt when there are none", async () => {
    const seen: Seen[] = [];
    await collect(answer(deps(seen), alex, "Hello", null));
    expect(seen[0]).toEqual({ text: "Hello", blocks: [] });
  });

  it("refuses someone else's upload, or a file already sent", async () => {
    const theirs = saveAttachment(db, sam.id, "sam.png", PNG);
    const events = await collect(
      answer(deps(), alex, "Look", null, { attachmentIds: [theirs.id] }),
    );
    expect(events).toEqual([{ type: "error", error: expect.stringMatching(/Attach it again/) }]);
    const mine = saveAttachment(db, alex.id, "a.png", PNG);
    await sendWith([mine]);
    const again = await collect(answer(deps(), alex, "Again", null, { attachmentIds: [mine.id] }));
    expect(again[0]).toMatchObject({ type: "error" });
  });

  it("deletes a chat's files with the chat", async () => {
    const chat = await sendWith([saveAttachment(db, alex.id, "a.png", PNG)]);
    deleteConversation(db, alex.id, chat.id);
    const left = db.prepare("SELECT COUNT(*) AS n FROM chat_attachments").get() as { n: number };
    expect(left.n).toBe(0);
  });
});

describe("filesForRun", () => {
  const file = (name: string, requestBytes: number): ModelFile => ({
    id: 0,
    name,
    blocks: [],
    requestBytes,
  });

  it("drops the oldest earlier files first to fit", () => {
    const picked = filesForRun(
      [file("new", 40)],
      [file("a", 30), file("b", 30), file("c", 20)],
      100,
    );
    expect(picked).toEqual({
      files: [file("b", 30), file("c", 20), file("new", 40)],
      leftOut: ["a"],
    });
  });

  it("refuses new files that can't fit, naming the biggest", () => {
    expect(filesForRun([file("small", 10), file("huge.pdf", 95)], [], 100)).toEqual({
      tooBig: expect.stringMatching(/Remove huge\.pdf/),
    });
  });
});

describe("the file routes", () => {
  function app(as: User = alex) {
    const a = createApp(db, config, memoryNotifier(), calendar, fakeQuery());
    return (path: string, method = "GET", body?: BodyInit, type = "application/json") =>
      a.request(path, {
        method,
        headers: { "tailscale-user-login": as.tailscaleLogin ?? "", "content-type": type },
        ...(body === undefined ? {} : { body }),
      });
  }
  const upload = (name: string, bytes: Buffer, as: User = alex) =>
    app(as)(
      `/api/chat/attachments?name=${encodeURIComponent(name)}`,
      "POST",
      new Uint8Array(bytes),
      "application/octet-stream",
    );

  it("uploads, serves only to the owner, and deletes an unsent file", async () => {
    const res = await upload("fridge.png", PNG);
    expect(res.status).toBe(201);
    const saved = (await res.json()) as ChatAttachment;
    expect(saved).toMatchObject({ name: "fridge.png", type: "image/png", size: PNG.length });

    const got = await app()(`/api/chat/attachments/${saved.id}`);
    expect(got.status).toBe(200);
    expect(got.headers.get("content-type")).toBe("image/png");
    expect(got.headers.get("content-security-policy")).toBe("sandbox");
    expect(got.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await got.arrayBuffer()).equals(PNG)).toBe(true);

    expect((await app(sam)(`/api/chat/attachments/${saved.id}`)).status).toBe(404);
    expect((await app(sam)(`/api/chat/attachments/${saved.id}`, "DELETE")).status).toBe(404);
    expect((await app()(`/api/chat/attachments/${saved.id}`, "DELETE")).status).toBe(204);
  });

  it("answers 422 with the reason for a refused file", async () => {
    const res = await upload("pay.txt", Buffer.from("card 4111 1111 1111 1111"));
    expect(res.status).toBe(422);
    const odd = await upload("x.bin", Buffer.from([0, 1, 2]));
    expect(odd.status).toBe(422);
    expect(((await odd.json()) as { error: string }).error).toMatch(/Word files/);
  });

  it("answers 413 for a file over 25 MB", async () => {
    const res = await upload("huge.pdf", Buffer.concat([PDF, Buffer.alloc(26 * 1024 * 1024)]));
    expect(res.status).toBe(413);
  });

  it("checks the file list before the stream starts", async () => {
    const theirs = saveAttachment(db, sam.id, "sam.png", PNG);
    const send = (body: unknown) => app()("/api/chat", "POST", JSON.stringify(body));
    expect((await send({ text: "Hi", attachmentIds: [theirs.id] })).status).toBe(422);
    expect((await send({ text: "", attachmentIds: [] })).status).toBe(400);
    expect(
      (await send({ text: "Hi", attachmentIds: Array.from({ length: 11 }, (_, i) => i + 1) }))
        .status,
    ).toBe(400);
    const mine = saveAttachment(db, alex.id, "a.png", PNG);
    const ok = await send({ text: "", attachmentIds: [mine.id] });
    expect(ok.headers.get("content-type")).toContain("text/event-stream");
    expect(await ok.text()).toContain('"type":"done"');
  });
});
