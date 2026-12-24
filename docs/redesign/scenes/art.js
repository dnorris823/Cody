// The pictures of the three themes: the scene at the top, the line of seven days, the
// edges of bars and sheets, the checks, and the moment a chore is done.
//
// The land, water, clouds, boats and animals are printed layers in ../art, and print.js
// gives them the inks for the hour. The small parts are drawn here from numbers, with an
// uneven edge. PLAN.md says what made each layer.
//
// Each thing that moves is a box of its own with a picture inside, and only the box's
// transform or opacity changes. Chrome moves a box without any work on the page. It does
// not do that for an <svg>, so never animate the picture itself.

import { broken, random } from "./draw.ts";

const f = (v) => Math.round(v * 10) / 10;
const f2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ shapes cut by hand

/** A round shape with a rim that wavers a little, the way a knife leaves it. */
const round = (cx, cy, r, seed, much = 0.32) => {
  const rnd = random(seed);
  const wave = [2, 3, 5, 8, 13].map((n) => [n, rnd() * 6.300, (rnd() * 0.7 + 0.5) / Math.sqrt(n)]);
  return `M${Array.from({ length: 44 }, (_, k) => { const a = (k / 44) * Math.PI * 2; const d = r + much * wave.reduce((t, [n, p, w]) => t + w * Math.sin(a * n + p), 0) + (rnd() - 0.5) * much * 0.9; return `${f2(cx + Math.cos(a) * d)} ${f2(cy + Math.sin(a) * d)}`; }).join("L")}Z`;
};
/** Straight sides that wander off the line and come back. */
const sides = (points, seed, much = 0.34, shut = true) => {
  const rnd = random(seed);
  const all = shut ? [...points, points[0]] : points;
  const out = [];
  for (let i = 1; i < all.length; i++) {
    const [[ax, ay], [bx, by]] = [all[i - 1], all[i]];
    const run = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(run / 2.200));
    for (let k = 0; k < n; k++) { const off = k ? (rnd() - 0.5) * 2 * much : 0; out.push([ax + ((bx - ax) * k) / n - ((by - ay) / run) * off, ay + ((by - ay) * k) / n + ((bx - ax) / run) * off]); }
  }
  if (!shut) out.push(all.at(-1));
  return `M${out.map(([x, y]) => `${f2(x)} ${f2(y)}`).join("L")}${shut ? "Z" : ""}`;
};

// ------------------------------------------------------------ the scene at the top

/**
 * One printed layer. Sizes are in `h`, hundredths of the scene's height, so a picture keeps
 * its shape on any screen. `l` and `r` are hundredths of its width, with `dl` and `dr`
 * in `h` added. `cut` keeps part of the image, from and to. `wide` is the least width and
 * `span` the exact width, in hundredths of the scene's. Copies with the same `span`, every
 * other one flipped, meet without a seam.
 */
const layer = (art, { w, l, r, dl = 0, dr = 0, t, b, cls = "", cut, flip, see, melt, wide, span }) => {
  const x = r === undefined ? `left:calc(${l ?? 0}cqw + ${dl}cqh)` : `right:calc(${r}cqw + ${dr}cqh)`;
  const y = b === undefined ? `top:${t ?? 0}cqh` : `bottom:${b}cqh`;
  const fade = melt ? `;-webkit-mask-image:linear-gradient(90deg,transparent,#000 ${melt[0]}%,#000 ${melt[1]}%,transparent);mask-image:linear-gradient(90deg,transparent,#000 ${melt[0]}%,#000 ${melt[1]}%,transparent)` : "";
  const box = `<canvas data-art="${art}"${cut ? ` data-cut="${cut}"` : ""} width="8" height="1" style="width:${span ? `${span}cqw` : wide ? `max(${wide}cqw, ${w}cqh)` : `${w}cqh`};${x};${y}${flip ? ";transform:scaleX(-1)" : ""}${see ? `;opacity:${see}` : ""}${fade}"></canvas>`;
  return `<div class="ly ${cls}">${box}</div>`;
};
const disc = (r) => `<div class="ly disc" style="--r:${r}"><i></i></div>`;
const gull = (art = "gull") => `<div class="ly fly"><b><canvas data-art="${art}" width="8" height="4"></canvas></b></div>`;
/** Three orcas that each come up in their own time. */
const pod = (b, size) => `<div class="ly pod" style="--b:${b}cqh;--size:${size}cqh"><b>${[1, 2, 3].map((k) => `<i class="o${k}"><canvas data-art="o-orca" width="2" height="1"></canvas></i>`).join("")}</b></div>`;
const boat = (b, size, cls = "") => `<div class="ly boat ${cls}" style="--b:${b}cqh;--size:${size}cqh"><b><canvas data-art="b-ferry" width="9" height="2"></canvas><canvas class="lit" data-art="b-lit" data-plain width="9" height="2"></canvas></b></div>`;

const SCENES = {
  rainier(wide) {
    if (!wide) return [
      disc(0.33),
      layer("r-cloud1", { w: 172, r: 7, t: 24, cls: "drift a" }),
      layer("r-mountain", { w: 345, l: 3, t: -13 }),
      layer("r-cloud2", { w: 150, r: 12, t: 58, cls: "drift b" }),
      layer("r-firs", { w: 305, wide: 100, r: 0, b: -2 }),
    ].join("");
    return [
      disc(0.34),
      layer("r-cloud1", { w: 190, l: 38, t: 26, cls: "drift a" }),
      layer("r-mountain", { w: 390, l: 53, t: -14, melt: [13, 86] }),
      layer("r-cloud2", { w: 160, l: 71, t: 56, cls: "drift b" }),
      layer("r-cloud1", { w: 150, l: 30, t: 58, cls: "drift c", flip: true }),
      ...[0, 1, 2, 3, 4, 5].map((k) => layer("r-firs", { span: 17.6, l: k * 17.5, b: 3, cut: "0,0.7", flip: k % 2 === 1 })),
      layer("r-firs", { w: 98, r: 0, b: 2, cut: "0.71,1", melt: [16, 100] }),
      layer("r-firs", { w: 62, l: 33, b: 10, cut: "0.71,1", flip: true, melt: [14, 84] }),
    ].join("");
  },
  "orcas-island"(wide) {
    const sea = 62;
    const point = wide ? 262 : 230;
    const x = wide ? -0.6 : 0;
    return [
      disc(0.21),
      layer("o-clouds", wide ? { w: 290, l: 46, t: -4, cls: "drift a" } : { w: 250, l: 44, t: 0, cls: "drift a" }),
      ...(wide ? [layer("o-clouds", { w: 170, l: 24, t: 20, cls: "drift b", flip: true })] : []),
      ...(wide ? [0, 1, 2].map((k) => layer("isles", { span: 35.1, l: k * 35 - 1, b: 100 - sea - 10, flip: k !== 1 })) : [layer("isles", { w: 330, wide: 108, l: -4, t: sea - 31 })]),
      ...(wide ? [0, 1, 2].map((k) => layer("o-water", { span: 35.1, l: k * 35 - 1, t: sea, flip: k === 1 })) : [layer("o-water", { w: 420, wide: 114, l: -6, t: sea })]),
      layer("o-glint", { w: wide ? 520 : 330, l: 2, t: sea + 3, cls: "shimmer a", melt: [8, 92] }),
      ...(wide ? [layer("o-glint", { w: 520, l: 50, t: sea + 4, cls: "shimmer b", flip: true, melt: [8, 92] })] : []),
      pod(wide ? 14 : 20, 34),
      layer("o-point", { w: point, r: x, t: sea - point * 0.408 * 0.675 }),
      `<div class="ly lamp" style="right:calc(${x}cqw + ${f(point * 0.214)}cqh);top:${f(sea - point * 0.408 * 0.675 + point * 0.408 * 0.482)}cqh"><i></i></div>`,
      gull(),
    ].join("");
  },
  bainbridge(wide) {
    const sea = 68;
    return [
      disc(0.17),
      layer("b-streaks", { w: wide ? 560 : 300, r: wide ? -4 : -24, t: 0, cls: "drift a" }),
      layer("b-clouds", { w: wide ? 330 : 240, l: wide ? 42 : 46, t: wide ? 6 : 20, cls: "drift b" }),
      ...(wide ? [layer("b-clouds", { w: 210, l: 24, t: 32, cls: "drift c", flip: true })] : []),
      ...(wide ? [0, 1, 2].map((k) => layer("isles", { span: 35.1, l: k * 35 - 1, b: 100 - sea - 10, flip: k !== 1 })) : [layer("isles", { w: 305, wide: 100, l: 0, t: sea - 28 })]),
      layer("b-olympics", { w: wide ? 264 : 214, r: wide ? 13 : 2, t: sea - (wide ? 80 : 65) }),
      ...(wide ? [0, 1, 2].map((k) => layer("b-water", { span: 35.1, l: k * 35 - 1, t: sea, flip: k === 1 })) : [layer("b-water", { w: 420, wide: 114, l: -6, t: sea })]),
      layer("b-glint", { w: wide ? 520 : 330, l: 4, t: sea + 3, cls: "shimmer a", melt: [8, 92] }),
      ...(wide ? [layer("b-glint", { w: 520, l: 50, t: sea + 4, cls: "shimmer b", flip: true, melt: [8, 92] })] : []),
      boat(wide ? 16 : 17, wide ? 108 : 92),
      layer("b-madrona", { w: wide ? 124 : 108, r: 0, dr: -12, b: wide ? 2 : 6, cls: "leafy" }),
      gull(),
    ].join("");
  },
};
/** The scene over tonight. `tall` is a lock screen: the same scene with more sky over it. */
export const sceneFor = (theme, wide, tall) => (tall ? `<div class="low">${SCENES[theme](false)}</div>` : SCENES[theme](wide));

// ------------------------------------------------- the line between tonight and next

const LINE = 34;
const heights = (mins) => mins.map((m) => Math.min(1, m / 100));
/**
 * The seven days as land or water. `mins` is each day's minutes. A taller ridge, deeper
 * water or a longer queue of cars is a fuller day.
 */
const LINES = {
  rainier(mins, w, tail) {
    const each = (w - tail) / 7;
    const h = heights(mins);
    const pts = [[-4, 27]];
    h.forEach((v, n) => {
      const x = each * (n + 0.5);
      pts.push([x - each * 0.28, 27 - v * 11], [x, 25 - v * 22], [x + each * 0.24, 27 - v * 12]);
      if (n < 6) pts.push([x + each * 0.5, 28 - Math.min(v, h[n + 1]) * 9]);
    });
    pts.push([w - tail * 0.4, 28], [w + 4, 22]);
    const top = broken(pts, 77, 0.09, 2);
    const caps = h.map((v, n) => {
      if (v < 0.55) return "";
      const x = each * (n + 0.5);
      const y = 25 - v * 22;
      return `<path d="M${f(x)} ${f(y - 0.4)}l${f(each * 0.09)} ${f(v * 4.4)}l-2 -1.200l-2.400 2.600l-2 -2.600l-2.600 1.800l${f(-each * 0.03)} -1z" fill="var(--onBand)"/>`;
    }).join("");
    const at = (x) => { for (let i = 1; i < top.length; i++) if (top[i][0] >= x) { const [ax, ay] = top[i - 1], [bx, by] = top[i]; return ay + ((by - ay) * (x - ax)) / (bx - ax || 1); } return 28; };
    let trees = "";
    const r = random(12);
    for (let x = 3; x < w; x += 5 + r() * 9) {
      const n = Math.min(6, Math.floor(x / each));
      if (h[n] > 0.5 && Math.abs(x / each - n - 0.5) < 0.24) continue;
      const th = 4 + r() * 5;
      const y = at(x) + 1;
      trees += `M${f(x)} ${f(y - th)}l${f(th * 0.26)} ${f(th)}h${f(-th * 0.52)}z`;
    }
    const trail = Array.from({ length: 57 }, (_, k) => { const x = (w * k) / 56; return `${f(x)} ${f(Math.min(33, at(x) + 5.500 + 1.200 * Math.sin(k * 1.700)))}`; }).join("L");
    return `<path d="M${top.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}V${LINE + 1}H-4Z${trees}" fill="var(--band)"/>${caps}<path d="M${trail}" fill="none" stroke="var(--bandSoft)" stroke-width="1.300" stroke-dasharray="4 3.200" stroke-linecap="round" opacity=".75"/>`;
  },
  "orcas-island"(mins, w, tail) {
    const each = (w - tail) / 7;
    const h = heights(mins);
    let wave = "M-2 12";
    for (let x = -2; x < w + 26; x += 26) wave += "q6.500 -3 13 0t13 0";
    const floor = (k) => {
      let d = "";
      let px = w + 4;
      let py = 13 + 6 * k;
      d += `L${f(px)} ${f(py)}`;
      for (let n = 6; n >= 0; n--) {
        const x = each * (n + 0.5);
        const y = 13 + (4 + h[n] * 17) * k;
        d += `C${f(px - each * 0.3)} ${f(py)} ${f(x + each * 0.3)} ${f(y)} ${f(x)} ${f(y)}`;
        px = x;
        py = y;
      }
      return `${d}L-4 ${f(13 + 5 * k)}V12Z`;
    };
    return `<path d="${wave}V${LINE + 1}H-2Z" fill="var(--band)"/><path d="${wave}V12${floor(1)}" fill="var(--bandLit)" opacity=".45"/><path d="${wave}V12${floor(0.55)}" fill="var(--bandLit)" opacity=".7"/>`;
  },
  "bainbridge"(mins, w, tail) {
    const each = (w - tail) / 7;
    let wave = "M-2 17";
    for (let x = -2; x < w + 20; x += 20) wave += "q5 -1.800 10 0t10 0";
    const stops = mins.map((_, n) => `<circle cx="${f(each * (n + 0.5))}" cy="21.500" r="2.300" fill="var(--band)" stroke="var(--onBand)" stroke-width="1.300"/>`).join("");
    const cars = mins.map((m, n) => {
      const count = Math.min(8, Math.max(m ? 1 : 0, Math.round(m / 15)));
      const x = each * (n + 0.5) - (count * 6 - 1.500) / 2;
      return Array.from({ length: count }, (_, k) => `<rect x="${f(x + k * 6)}" y="28" width="4.500" height="4.500" rx="1.200" fill="${k % 3 === 1 ? "var(--mark2)" : "var(--onBand)"}"/>`).join("");
    }).join("");
    return `<path d="${wave}V${LINE + 1}H-2Z" fill="var(--band)"/><path d="M0 21.500H${w}" stroke="var(--bandSoft)" stroke-width="1.300" stroke-dasharray="5 4"/><!--sharp-->${stops}${cars}`;
  },
};
/** `tail` is the bit at the right end that belongs to no day. */
export const lineFor = (theme, mins, w, tail = 0) => `<svg class="lineart" viewBox="0 0 ${w} ${LINE}" preserveAspectRatio="none" aria-hidden="true"><filter id="dry" x="-2%" y="-10%" width="104%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".16 .22" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="3.200" xChannelSelector="R" yChannelSelector="G"/></filter>${((art) => `<g filter="url(#dry)">${art[0]}</g>${art[1] ?? ""}`)(LINES[theme](mins, w, tail).split("<!--sharp-->"))}</svg>`;
/** How far down the line a day's mark sits. The sun comes up from behind the ridge. */
export const markDrop = (theme, min) => (theme === "rainier" ? 25 - Math.min(1, min / 100) * 22 - 18 : 0);
/** What marks the chosen day on the line. It travels when you pick another. */
export const markFor = {
  rainier: `<u class="sunshape"></u>`,
  "orcas-island": `<canvas data-art="o-orca" data-still width="2" height="1"></canvas>`,
  "bainbridge": `<canvas data-art="b-ferry" data-still width="9" height="2"></canvas>`,
};

// --------------------------------------------------------------- edges and small parts

/** The top edge of the bar and of a sheet. The shape is a mask, so the paper shows on it. */
export const edgeFor = () => `<i class="edge-tile"></i>`;
export const sheetEdgeFor = (theme) => `<i class="sheet-edge" aria-hidden="true"></i>${theme === "bainbridge" ? `<i class="sheet-edge ramp" aria-hidden="true"></i>` : ""}`;
/** The box you tick. */
export const checkFor = {
  rainier: `<svg viewBox="0 0 30 30" aria-hidden="true"><path class="sun" d="${round(15, 16, 11, 5, 0.4)}"/><path class="box" d="${sides([[15, 3.500], [25.500, 15], [15, 26.500], [4.500, 15]], 9, 0.5)}"/><path class="tick" d="m10.500 15.200 3.200 3.300 6-7"/></svg>`,
  "orcas-island": `<svg viewBox="0 0 30 30" aria-hidden="true"><path class="box" d="${round(15, 15, 11, 11, 0.42)}"/><g class="petals">${[0, 72, 144, 216, 288].map((a) => `<path transform="rotate(${a} 15 15)" d="M15 13.600c-2.600-2.200-2.600-5.200 0-7.400 2.600 2.200 2.600 5.200 0 7.400Z"/>`).join("")}</g></svg>`,
  "bainbridge": `<svg viewBox="0 0 30 30" aria-hidden="true"><path class="box" d="${round(15, 15, 9.800, 21, 0.34)}"/><path class="bands" d="M15 3v4.600M15 22.400V27M3 15h4.600M22.400 15H27"/><path class="mid" d="${round(15, 15, 7, 8, 0.3)}"/><path class="tick" d="m11.500 15.200 2.600 2.700 4.600-5.500"/></svg>`,
};
/** What crosses a row when its chore is done. */
export const doneFor = {
  rainier: `<i class="trail"></i>`,
  "orcas-island": `<i class="leap"><b><canvas data-art="o-leap" data-still width="5" height="4"></canvas></b></i><i class="splash"></i>`,
  "bainbridge": `<i class="wake"></i><i class="sail"><canvas data-art="b-ferry" data-still width="9" height="2"></canvas></i>`,
};

// ------------------------------------------------- pictures for when nothing is left

const star = (n, seed) => { const r = random(seed); return `<div class="ly twinkle"><svg viewBox="0 0 400 100" preserveAspectRatio="xMidYMin slice" aria-hidden="true" fill="#f4ecd4">${Array.from({ length: n }, () => `<circle cx="${f(r() * 400)}" cy="${f(r() * 84)}" r="${f(0.4 + r() * 0.8)}"/>`).join("")}</svg></div>`; };
/** The evening is finished, seen from somewhere else than the page's own scene. */
const ENDS = {
  rainier: () => star(34, 3) + `<div class="ly disc fixed" style="--r:.15;--dx:.2;--dy:.8"><i></i></div>` +
    layer("r-cloud1", { w: 96, r: 5, t: 9, cls: "drift a" }) + layer("r-end", { w: 100, wide: 100, l: 0, t: 0 }) +
    layer("r-cloud2", { w: 120, l: 26, t: 50, cls: "drift b", see: 0.55 }),
  "orcas-island": () => layer("o-end", { w: 197, wide: 100, r: 0, t: 0 }) + `<div class="ly rays"><i></i></div>` +
    [[36, 60, 34], [52, 72, 27], [27, 80, 22]].map(([l, t, w], k) => layer("o-salmon", { w, l, t: t - 12, cls: `swim s${k + 1}` })).join("") +
    layer("o-endkelp", { w: 82, l: 0, dl: -4, b: -8, cls: "leafy low" }),
  bainbridge: () => star(30, 18) + `<div class="ly disc fixed" style="--r:.12;--dx:.36;--dy:.66"><i></i></div>` +
    layer("b-streaks", { w: 170, r: -6, t: 0, cls: "drift a" }) + layer("b-end", { w: 100, wide: 100, l: 0, t: 0 }) + boat(29, 82, "rest"),
};
export const endFor = (theme) => ENDS[theme]();

/** The foot of the page, where the words have ended. These keep the inks of midday. */
const FEET = {
  rainier: () => layer("r-foot", { w: 236, l: 3, b: 0 }),
  "orcas-island": () => [[34, 20, 74], [55, 47, 56], [24, 60, 48]].map(([l, t, w], k) => layer("o-salmon", { w, l, t, cls: `swim s${k + 1}` })).join("") + layer("o-kelp", { w: 62, r: 6, b: -40, cls: "leafy low" }) + layer("o-kelp", { w: 44, l: 3, b: -44, cls: "leafy low", flip: true }),
  bainbridge: () => layer("b-madrona", { w: 128, r: 0, dr: -6, b: -14, cls: "leafy" }) + layer("gull", { w: 58, l: 18, t: 26 }),
};
export const footFor = (theme) => `<div class="scene footart" aria-hidden="true">${FEET[theme]().replaceAll("<canvas ", "<canvas data-still ")}</div>`;
/** The app's small picture for a notification. */
export const badgeFor = {
  rainier: `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#d8bb92"/><circle cx="21" cy="11" r="6" fill="#bd5527"/><path d="M2 25 13 11l4 5 3-2 10 11v7H2z" fill="#5a705d"/><path d="m13 11 4 5-2.500 1-1.500 2-2-2-2.500 0z" fill="#f6efdf"/><path d="M0 25h32v7H0z" fill="#2f4638"/></svg>`,
  "orcas-island": `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#e8cc80"/><path d="M0 19h32v13H0z" fill="#2b5468"/><path d="M7 20q4-4 8-4 3-7 6-9-1 5 1 9 3 1 5 4z" fill="#16232a"/></svg>`,
  "bainbridge": `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#2c565d"/><path d="M0 9q10-4 32-3v4q-14 0-32 2z" fill="#c94e20"/><path d="M6 19h20l1 4H5z M9 15h14l1 4H8z M13 12h6v3h-6z" fill="#f8f0df"/><path d="M4 23h24l-2 4H6z" fill="#0a262b"/></svg>`,
};
