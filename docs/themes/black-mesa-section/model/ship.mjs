// node ship.mjs <baked assets>
// Copies what bake.py wrote into the app. The level's shape goes in deflated,
// because the app's server sends files as they are.
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

const from = process.argv[2];
if (!from) throw new Error("usage: node ship.mjs <baked assets>");
const here = dirname(fileURLToPath(import.meta.url));
const to = join(here, "../../../../app/src/themes/black-mesa-v2/assets");
for (const name of readdirSync(from).filter((f) => /\.(webp|png|bin|json)$/.test(f))) {
  if (name === "mesh.bin") {
    writeFileSync(join(to, name), deflateRawSync(readFileSync(join(from, name)), { level: 9 }));
  } else {
    copyFileSync(join(from, name), join(to, name));
  }
}
