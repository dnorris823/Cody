// Packs the mock into one HTML file that opens from disk.
//
//   node build.mjs <assets dir> <font.woff2> <out.html> [frame options as JSON]
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));
const [assets, font, out, opts = "{}"] = process.argv.slice(2);
const b64 = (f, t) => `data:${t};base64,${readFileSync(f).toString("base64")}`;
const strip = (s) => s.replace(/^import .*?;\n/gm, "").replace(/^export /gm, "");
const js = ["data.js", "engine.js", "sound.js", "app.js", "frame.js"].map((f) => strip(readFileSync(join(here, f), "utf8"))).join("\n");
const css = readFileSync(join(here, "app.css"), "utf8") + readFileSync(join(here, "frame.css"), "utf8");
const pics = Object.fromEntries(
  readdirSync(assets).filter((f) => f.endsWith(".webp")).map((f) => [f.slice(0, -5), b64(join(assets, f), "image/webp")]),
);
pics.mesh = `data:application/deflate;base64,${deflateRawSync(readFileSync(join(assets, "mesh.bin")), { level: 9 }).toString("base64")}`;
const scene = readFileSync(join(assets, "scene.json"), "utf8");
writeFileSync(out, `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Black Mesa, the section</title>
<meta name="claude:search" content="An interactive mock of the Black Mesa theme for Cody, a chore and calendar app. A cutaway model of an underground desert research facility, where each room is a part of a home and its lights come on when a chore is done. Try the breakers, the rooms, the calendar tram, and morning, afternoon or night. All people and chores are invented.">
<style>
@font-face{font-family:"National Park Variable";font-weight:200 800;src:url(${b64(font, "font/woff2")}) format("woff2")}
.bm{--breaker-light:url(${b64(join(assets, "breaker-light.png"), "image/png")});--breaker-dark:url(${b64(join(assets, "breaker-dark.png"), "image/png")});--grain:url(${b64(join(assets, "grain.png"), "image/png")})}
${css}</style></head><body>
<div id="frame"></div>
<script type="module">
const OPTIONS=${opts};
const SCENE=${scene};
const PICS=${JSON.stringify(pics)};
${js}
</script></body></html>`);
