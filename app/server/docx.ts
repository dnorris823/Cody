// The text of a Word file (issue 170). A .docx is a zip archive, and the body
// is the XML in word/document.xml. Reading it here avoids a dependency for
// one job. Only stored and deflated entries are read, and the inflated XML
// is capped, so a zip bomb fails instead of filling memory.

import { inflateRawSync } from "node:zlib";

/** The XML of a long document fits well inside this. */
const MAX_XML_BYTES = 50 * 1024 * 1024;
const BODY = "word/document.xml";

export class DocxError extends TypeError {
  override name = "DocxError";
}

/** Each file in a zip, by name, from its central directory. */
function entry(zip: Buffer, wanted: string): Buffer | null {
  // The end-of-central-directory record sits in the last 64 KB plus 22 bytes.
  const from = Math.max(0, zip.length - 65_557);
  let end = -1;
  for (let i = zip.length - 22; i >= from; i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new DocxError("That Word file is damaged.");
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  for (let n = 0; n < count; n++) {
    if (at + 46 > zip.length || zip.readUInt32LE(at) !== 0x02014b50) {
      throw new DocxError("That Word file is damaged.");
    }
    const method = zip.readUInt16LE(at + 10);
    const compressed = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const extraLength = zip.readUInt16LE(at + 30);
    const commentLength = zip.readUInt16LE(at + 32);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    if (name === wanted) {
      if (local + 30 > zip.length || zip.readUInt32LE(local) !== 0x04034b50) {
        throw new DocxError("That Word file is damaged.");
      }
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + compressed);
      if (method === 0) return data;
      if (method === 8) {
        try {
          return inflateRawSync(data, { maxOutputLength: MAX_XML_BYTES });
        } catch {
          throw new DocxError("That Word file is damaged or too large to read.");
        }
      }
      throw new DocxError("That Word file uses a compression Cody can't read.");
    }
    at += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

/** True if the bytes are a zip holding a Word body. */
export function isDocx(bytes: Buffer): boolean {
  if (bytes.length < 4 || bytes.readUInt32LE(0) !== 0x04034b50) return false;
  try {
    return entry(bytes, BODY) !== null;
  } catch {
    return false;
  }
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, code: string) => {
    if (code.startsWith("#x") || code.startsWith("#X")) {
      return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
    }
    if (code.startsWith("#")) return String.fromCodePoint(Number.parseInt(code.slice(1), 10));
    return ENTITIES[code] ?? whole;
  });
}

/** The words of a Word file, one paragraph per line. Formatting is dropped. */
export function docxText(bytes: Buffer): string {
  const xml = entry(bytes, BODY);
  if (!xml) throw new DocxError("That doesn't look like a Word file.");
  const body = xml.toString("utf8");
  const text = body
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:(br|cr)\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    // Keep only what sits inside <w:t> runs, plus the breaks added above.
    .replace(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g, "\u0000$1\u0000")
    .replace(/<[^>]+>/g, "")
    .split("\u0000")
    .map((part, i) => (i % 2 === 1 ? decode(part) : part.replace(/[^\n\t]/g, "")))
    .join("");
  return text.replace(/\n{3,}/g, "\n\n").trim();
}
