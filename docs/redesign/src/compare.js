// The Compare page.

import { DECIDE, DIRECTIONS, GOOD, HOMES_TABLE, MERGES, QUESTIONS, THEMES } from "./words.js";

const R = /*RESULTS*/null;
const NAMES = { today: "Today's app", a: "Days", b: "Side by side", c: "One list" };
export const tapsText = (r) => {
  const taps = `${r.taps} tap${r.taps === 1 ? "" : "s"}`;
  return r.screens ? `${taps}, then ${r.screens} screens down` : taps;
};
const bars = (title, pick, most) => `<figure><figcaption>${title}</figcaption>${Object.entries(NAMES)
  .map(([k, n]) => {
    const { chores, events } = pick(R[k]);
    return `<div class="hbar ${k === "today" ? "was" : ""}" title="${n}: ${chores} chores and tasks, ${events} events"><span>${n}</span><i style="width:${((chores + events) / most) * 100}%"></i><b>${chores + events}</b></div>`;
  })
  .join("")}</figure>`;
const list = (rows) => `<dl>${rows.map(([t, w]) => `<dt>${t}</dt><dd>${w}</dd>`).join("")}</dl>`;

export function compare() {
  if (!R) return `<div class="compare"><p>Run measure/measure.mjs, then build again.</p></div>`;
  return `<div class="compare">
    <h1>Pick Days, and give it Side by side's week</h1>
    <p>Days answers the most before you touch anything, and it works for one person as well as two. Side by side has the better picture of the split. Its Week page would replace the top of House in Days. From One list, take the search box and put it over List.</p>
    <p>All four were measured with the same invented household: two adults, a baby, 12 areas, 35 chores and tasks, 22 more tasks in two plans, and a week of events.</p>

    <h2>What you can read before you touch anything</h2>
    <p class="muted">Chores, tasks and events named on the first screen.</p>
    <div class="figs">${bars("On a phone, 390 by 844", (r) => r.home, 60)}${bars("On a computer, 1280 by 800", (r) => r.desk, 60)}</div>

    <h2>Taps to an answer, on a phone</h2>
    <div class="scrollx"><table><thead><tr><th></th>${Object.values(NAMES).map((n) => `<th>${n}</th>`).join("")}</tr></thead><tbody>
    ${QUESTIONS.map(([q, t]) => `<tr><th>${t}</th>${Object.keys(NAMES).map((k) => `<td class="${R[k][q].taps === 0 && !R[k][q].screens ? "best" : ""}">${q === "late" && k === "today" ? "No screen says it" : tapsText(R[k][q])}</td>`).join("")}</tr>`).join("")}
    <tr><th>Rows on the full list's first screen</th>${Object.keys(NAMES).map((k) => `<td>${R[k].list.chores}</td>`).join("")}</tr>
    </tbody></table></div>
    <p class="muted">On today's Chores page, the late ones come first when you sort by due, but no row says it's late. In Days and Side by side your own late chores take no taps. The 2 taps show everyone's.</p>

    <h2>The three</h2>
    ${DIRECTIONS.map(([k, n, w], x) => `<section class="dir"><div><h3>${n}</h3><button data-show="${k}">Try it</button></div><p>${w}</p><p><b>Good at:</b> ${GOOD[x][1]}</p><p><b>Weak at:</b> ${GOOD[x][2]}</p></section>`).join("")}

    <h2>Four things only you can decide</h2>${list(DECIDE)}

    <h2>What I'd merge or drop</h2><p class="muted">Nothing goes unless you say so.</p>${list(MERGES)}

    <h2>Text size</h2>
    <p>Small text doesn't help. A row can't go under 44 pixels and stay easy to tap, so Days names ${R.sizes.a[0].home.chores} chores on the first screen in Small and ${R.sizes.a[1].home.chores} in Usual. Large still names ${R.sizes.a[2].home.chores}. I'd offer Usual and Large, and leave out a density setting. The room came from shorter rows and fewer boxes.</p>

    <h2>Where each thing goes</h2>
    <div class="homes-table">${HOMES_TABLE.map(([f, a, b, c]) => `<div><b>${f}</b>${c === undefined ? `<p>${a}</p>` : `<p><i>Days</i>${a}</p><p><i>Side by side</i>${b}</p><p><i>One list</i>${c}</p>`}</div>`).join("")}</div>

    <h2>What it means for the themes</h2>${list(THEMES)}
  </div>`;
}
