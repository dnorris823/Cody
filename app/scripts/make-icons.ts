// Draws the PNGs of every app icon from public/icons/<id>/icon.svg. Phones want PNGs for a home
// screen. Run it after a change to an icon. The app doesn't need sharp, so it isn't a dependency:
//
//   npm install --no-save sharp
//   node scripts/make-icons.ts

import { readFileSync } from "node:fs";
import { APP_ICONS } from "../shared/appIcons.ts";

const name = "sharp";
const { default: sharp } = await import(name);

for (const { value } of APP_ICONS) {
  const dir = `public/icons/${value}`;
  const svg = readFileSync(`${dir}/icon.svg`);
  const draw = (size: number) => sharp(svg, { density: 200 }).resize(size, size);
  // Shown as they are, so they bring their own round corners.
  for (const size of [192, 512]) {
    const corners = Buffer.from(
      `<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * 0.22}"/></svg>`,
    );
    await sharp(await draw(size).png().toBuffer())
      .composite([{ input: corners, blend: "dest-in" }])
      .png({ palette: true })
      .toFile(`${dir}/icon-${size}.png`);
  }
  // Android and iPhone cut these into their own shape, so they go to the edges.
  await draw(512).flatten().png({ palette: true }).toFile(`${dir}/icon-maskable-512.png`);
  await draw(180).flatten().png({ palette: true }).toFile(`${dir}/apple-touch-icon.png`);
}
