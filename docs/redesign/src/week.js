// The week as a mountain and its reflection. Your day stands above the water and
// the other person's lies below it. A fair week looks the same both ways up. The
// peak over a day is that day's minutes. The slopes between days are only drawing.

import { broken } from "./art.js";
import { dayNumber, lasts, person, shortDay, split, roundWeek, weekLoads } from "./model.js";
import { PEOPLE } from "./household.js";
import { S } from "./state.js";

const HIGH = 56;
export function reflection() {
  const [me, them] = [PEOPLE.find((p) => p.id === S.me), PEOPLE.find((p) => p.id !== S.me)];
  const days = weekLoads(S.house);
  const most = Math.max(30, ...days.flatMap((d) => [...d.by.values()]));
  const tall = (v) => Math.max(2, (v / most) * HIGH);
  const x = (k) => 50 + k * 100;
  const side = (id, seed) => {
    const line = [[0, 3]];
    days.forEach((d, k) => {
      const h = tall(d.by.get(id));
      if (k) line.push([x(k) - 50, Math.min(tall(days[k - 1].by.get(id)), h) * 0.4]);
      line.push([x(k), h]);
    });
    line.push([700, 3]);
    // The rock breaks up between days, and the peak itself stays where the number is.
    const out = [];
    for (let k = 1; k < line.length; k++) out.push(...broken([line[k - 1], line[k]].map(([a, b]) => [a, b * 4]), seed + k, 0.12, 3).map(([a, b]) => [a, Math.max(1, Math.min(b / 4, Math.max(line[k - 1][1], line[k][1])))]).slice(k > 1 ? 1 : 0));
    return out;
  };
  const up = side(me.id, 40);
  const down = side(them.id, 90);
  const at = (list) => list.map(([a, b]) => `${a.toFixed(0)},${b.toFixed(1)}`).join(" ");
  // The far side of each peak is in shade, as on the mountain at the top of the page.
  const shade = (id, line) =>
    days.map((d, k) => {
      const h = tall(d.by.get(id));
      const slope = line.filter(([a]) => a >= x(k) && a <= x(k) + 50);
      return h < 6 ? "" : `<polygon points="${at([...slope, [x(k) + 50, 0], [x(k) + 16, 0], [x(k) + 5, h * 0.45], [x(k) + 9, h * 0.62]])}" fill="#0a0d0e" opacity=".2"/>`;
    }).join("");
  const topH = Math.max(...days.map((d) => tall(d.by.get(me.id)))) + 15;
  const lowH = Math.max(...days.map((d) => tall(d.by.get(them.id)))) + 15;
  const slits = [5, 11, 18, 26, 36, 47].map((y, k) => `<rect x="${-20 + ((k * 137) % 90)}" y="${y}" width="${660 - k * 30}" height="${0.8 + k * 0.25}" fill="var(--surface)"/>`).join("");
  return `<div class="reflect" data-item="week" style="height:${topH + 28 + lowH}px">
    <svg style="top:${topH - HIGH}px" viewBox="0 0 700 ${HIGH}" preserveAspectRatio="none" aria-hidden="true"><g transform="matrix(1 0 0 -1 0 ${HIGH})"><polygon points="0,0 ${at(up)} 700,0" fill="${me.color}"/>${shade(me.id, up)}</g></svg>
    <svg style="top:${topH + 28}px" viewBox="0 0 700 ${HIGH}" preserveAspectRatio="none" aria-hidden="true"><clipPath id="water"><polygon points="0,0 ${at(down)} 700,0"/></clipPath><g clip-path="url(#water)"><rect width="700" height="${HIGH}" fill="${them.color}"/>${shade(them.id, down)}${slits}</g></svg>
    ${days.map((d) => `<button data-do="day:${d.n}" data-day="${d.n}" aria-label="${shortDay(d.n)}: ${me.name} ${lasts(d.by.get(me.id))}, ${them.name} ${lasts(d.by.get(them.id))}"><em style="top:${topH - tall(d.by.get(me.id)) - 14}px">${brief(d.by.get(me.id))}</em><b style="top:${topH}px">${d.n === 0 ? "Now" : shortDay(d.n)} <small>${dayNumber(d.n)}</small></b><em style="top:${topH + 29 + tall(d.by.get(them.id))}px">${brief(d.by.get(them.id))}</em></button>`).join("")}
  </div>`;
}
/** Minutes in the least room: 45, or 1h15. */
export const brief = (min) => (min < 60 ? `${min}m` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, "0") : ""}`);

/** Whose week is how much, on one bar with the words in it. */
export const splitLine = () =>
  `<div class="split big" data-item="split">${split(S.house).sort((a) => (a.id === S.me ? -1 : 1)).map((p) => `<span style="width:${p.percent}%;background:${person(p.id).color}">${person(p.id).name} ${p.percent}%, ${roundWeek(p.minutes)}</span>`).join("")}</div>`;
