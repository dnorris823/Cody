// Draws the PNG app icons from the same shapes as public/icon.svg.
// Phones want PNGs for home-screen icons. Run after changing the icon:
//
//   node scripts/make-icons.ts

import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

// Rainier's sun, and the paper on it.
const SUN = [0xbd, 0x55, 0x27];
const PAPER = [0xff, 0xf3, 0xe2];

// The "C" in icon.svg, in its 64-unit box: an arc of radius 14 around
// (32.2, 32), open on the right between (42, 22) and (42, 42).
const CENTER = { x: 42 - Math.sqrt(14 ** 2 - 10 ** 2), y: 32 };
const RADIUS = 14;
const HALF_STROKE = 3.5;

function inGlyph(x: number, y: number): boolean {
  const dx = x - CENTER.x;
  const dy = y - CENTER.y;
  const onRing = Math.abs(Math.hypot(dx, dy) - RADIUS) <= HALF_STROKE;
  const inGap = dx > 0 && Math.abs(dy) < (dx * 10) / (42 - CENTER.x);
  const cap = (cx: number, cy: number) => Math.hypot(x - cx, y - cy) <= HALF_STROKE;
  return (onRing && !inGap) || cap(42, 22) || cap(42, 42);
}

function inRoundedSquare(x: number, y: number, radius: number): boolean {
  const cx = Math.min(Math.max(x, radius), 64 - radius);
  const cy = Math.min(Math.max(y, radius), 64 - radius);
  return Math.hypot(x - cx, y - cy) <= radius;
}

/** Render at `size` pixels. `glyphScale` shrinks the C toward the middle. */
function render(size: number, corner: number, glyphScale = 1): Buffer {
  const samples = 4;
  const rows: Buffer[] = [];
  for (let py = 0; py < size; py++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let px = 0; px < size; px++) {
      let bg = 0;
      let fg = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const x = ((px + (sx + 0.5) / samples) / size) * 64;
          const y = ((py + (sy + 0.5) / samples) / size) * 64;
          if (!inRoundedSquare(x, y, corner)) continue;
          bg++;
          const gx = 32 + (x - 32) / glyphScale;
          const gy = 32 + (y - 32) / glyphScale;
          if (inGlyph(gx, gy)) fg++;
        }
      }
      const total = samples * samples;
      const mix = fg / Math.max(bg, 1);
      const o = 1 + px * 4;
      for (let c = 0; c < 3; c++) {
        row[o + c] = Math.round((SUN[c] ?? 0) * (1 - mix) + (PAPER[c] ?? 0) * mix);
      }
      row[o + 3] = Math.round((bg / total) * 255);
    }
    rows.push(row);
  }
  return png(size, Buffer.concat(rows));
}

function crc32(data: Buffer): number {
  let crc = ~0;
  for (const byte of data) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size: number, raw: Buffer): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

writeFileSync("public/icon-192.png", render(192, 14));
writeFileSync("public/icon-512.png", render(512, 14));
// Maskable icons get cropped to a circle or squircle, so fill the square and
// keep the glyph inside the middle 80%.
writeFileSync("public/icon-maskable-512.png", render(512, 0, 0.75));
// iOS rounds the corners itself.
writeFileSync("public/apple-touch-icon.png", render(180, 0));
console.log("Wrote 4 icons to public/");
