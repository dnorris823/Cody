// Cody: the morning note, the talk, the Sunday questions, and Tell Cody.

import { badgeFor, sceneFor } from "../../themes/pnw/src/art.js";
import { BRIEF, TOLD } from "./household.js";
import { askingSunday, dayName, eventsOn, everyLabel, lasts, minutes, monthDay, onDay, person, picked, planLeft, stateOf, timeOf, whoOf } from "./model.js";
import { S, them } from "./state.js";
import { btn, esc, ic, item, row, sheet } from "./ui.js";

const say = (text, extra = "") => ({ from: "cody", text, extra });
/** What Cody answers in the mock. The names and numbers come from the household. */
export const ANSWERS = {
  tonight: ["What should I do first?", () => {
    const left = picked(S.house, S.me).filter((i) => !i.doneNow);
    if (!left.length) return say("Nothing. Tonight is done.");
    return say(`Start with "${left[0].title.toLowerCase()}". ${left.length > 1 ? `It all fits before book club: ${lasts(minutes(left))} in ${left.length} chores.` : "It's the last one."}`, { rows: left.map((i) => i.id) });
  }],
  thursday: ["What's on Thursday?", () => say(`The dentist at 3:40 and the teacher chat at 4 are at the same time, so one of you takes each. ${onDay(S.house, 2).filter((i) => i.kind === "task").map((i) => `"${i.title}" is due that day.`).join(" ")}`)],
  plan1: ["What's left for Juno's birthday?", () => { const l = planLeft(S.house, 1).filter((i) => ["now", "ready"].includes(stateOf(S.house, i))); return say(`${l.length} things to do now. The rest waits until later next week.`, { rows: l.map((i) => i.id) }); }],
  plan2: ["What's left for the trip?", () => { const l = planLeft(S.house, 2); return say(`${l.length} things, and only the train can't wait. The car seat rules and the snacks both need the train first.`, { rows: l.slice(0, 2).map((i) => i.id) }); }],
  sunday: ["Plan the week with me", () => say("A few questions, then it's done. First, these two waited three evenings. What should happen to them?", { slips: true })],
};
const asking = () => S.house.items.filter((i) => askingSunday(i) || i.answered).sort((a, b) => Number(whoOf(S.house, b) === S.me) - Number(whoOf(S.house, a) === S.me));
function slipCard(i) {
  const o = person(whoOf(S.house, i));
  const yours = o?.id === S.me || i.answered?.who === S.me;
  if (i.answered) return `<div class="slip said" data-key="s${i.id}"><b>${esc(i.title)}</b><span>${ic("tick")} ${i.answered.text}</span></div>`;
  if (!yours) return `<div class="slip" data-key="s${i.id}"><b>${esc(i.title)}</b><span class="nt">This one is ${o.name}'s to answer.</span></div>`;
  const less = i.kind === "chore" ? ["less", "Do it less often"] : ["date", "Give it a day"];
  return `<div class="slip" data-key="s${i.id}"><b>${esc(i.title)}</b><div class="four">${[["keep", "Keep it"], less, ["hand", `Ask ${them().name}`], ["drop", "Drop it"]].map(([k, t]) => `<button data-do="slip:${i.id}:${k}">${t}</button>`).join("")}</div></div>`;
}
const bubble = (m, n) => `<div class="msg ${m.from}" data-key="m${n}">${m.from === "me" ? "" : `<i class="codyface" aria-hidden="true">${ic("cody")}</i>`}<div><p>${esc(m.text)}</p>${m.extra?.rows ? `<div class="rows">${m.extra.rows.map((id) => row(item(id), { who: true })).join("")}</div>` : ""}${m.extra?.slips ? asking().map(slipCard).join("") : ""}${m.extra?.week ? weekAhead() : ""}</div></div>`;
/** What the Sunday talk ends on: the week that comes, by day, with names. */
const weekAhead = () => `<div class="ahead">${[1, 2, 3, 4, 5, 6].map((d) => `<div><b>${dayName(d).slice(0, 3)}</b><span>${eventsOn(d).map((e) => `${timeOf(e)} ${esc(e.title)}`.trim()).join("<br>") || "Nothing on"}</span></div>`).join("")}</div>`;

export function codySheet() {
  const left = Object.entries(ANSWERS).filter(([k]) => !S.chat.some((m) => m.key === k));
  const body = `<div class="talk"><div class="note"><small>This morning</small><p>${BRIEF}</p></div>${S.chat.map(bubble).join("")}</div>`;
  const foot = `<div class="ideas">${left.map(([k, [q]]) => `<button data-do="ask-cody:${k}">${q}</button>`).join("")}</div><div class="say"><button class="icon" data-do="soon:Voice" aria-label="Talk">${ic("mic")}</button><input placeholder="Ask Cody, or tell it something" aria-label="Message to Cody" data-say><button class="icon go" data-do="send" aria-label="Send">${ic("send")}</button></div>`;
  return sheet("Cody", body, { cls: "cody", foot });
}
/** Talk or paste, and Cody writes the chores for someone to look over. */
export function tellSheet() {
  const t = S.sheet;
  if (t.found) {
    return sheet("Look these over", `<p class="why">Nothing is saved until you say so. Tap one to leave it out.</p><div class="ticks found">${TOLD.chores.map((c, n) => `<button data-do="found:${n}" aria-pressed="${!t.out?.includes(n)}"><i>${t.out?.includes(n) ? "" : ic("tick")}</i><span><b>${c.title}</b><small>${[c.every === "once" ? `Once, by ${monthDay(c.due)}` : everyLabel({ kind: "chore", every: c.every }), `${c.min} min`, c.place].join(", ")}${c.guess ? `<em>${c.guess}</em>` : ""}</small></span></button>`).join("")}</div><div class="note"><small>A note for the house</small><p>${TOLD.note}</p></div>`, { cls: "cody", foot: `${btn("foundsave", `Add ${TOLD.chores.length - (t.out?.length ?? 0)}`)}<button class="take" data-do="tell">Back</button>` });
  }
  return sheet("Tell Cody", `<p class="why">Say it however it comes out. Cody turns it into chores, and you look them over.</p><textarea class="tell" rows="8" data-tell aria-label="What the house needs">${esc(t.text ?? TOLD.said)}</textarea>`, { cls: "cody", foot: `${btn("sort", "Make the chores")}<button class="take" data-do="soon:Voice">${ic("mic")} Talk instead</button>` });
}
export function answerSlip(id, how) {
  const i = item(id);
  const o = them();
  const text = { keep: "Back on your evenings", less: "Every 3 weeks from now on", date: "Due by Saturday", hand: `${o.name} gets asked`, drop: "Dropped. It's in History" }[how];
  i.slips = 0;
  i.answered = { text, who: S.me };
  if (how === "less") i.every = 21;
  if (how === "date") i.due = 4;
  if (how === "drop") i.done = S.me;
}
export const summaryOfSunday = () => say("That's all I needed. Here is the week.", { week: true });

/** The morning notification, as each phone draws it. */
export function lockScreens() {
  const evs = eventsOn(0);
  const tonight = picked(S.house, S.me).slice(0, 3).map((i) => i.title.toLowerCase());
  const first = evs.map((e) => `${timeOf(e)} ${e.title}`);
  const text = tonight.join(", ");
  const cap = text.charAt(0).toUpperCase() + text.slice(1);
  return `<main class="page locks" data-key="locks"><figure><section class="phone android"><div class="scene" data-keep="${S.theme}">${sceneFor(S.theme, false, true)}</div><p class="clock">7:00</p><p class="date">Tue, Apr 13</p><div class="push"><header>${badgeFor[S.theme]}<b>Cody</b><small>now</small>${ic("down")}</header><h2>Tuesday</h2><p>${first.join("<br>")}</p><p><b>Tonight, ${lasts(S.house.times[S.me][2])}:</b> ${cap}</p><div class="pushacts"><span>Open</span><span>Start</span><span>Later</span></div></div></section><figcaption class="cap">Android. An evening reminder about one chore gets Done, Start and Later.</figcaption></figure>
<figure><section class="phone iphone"><div class="scene" data-keep="${S.theme}">${sceneFor(S.theme, false, true)}</div><p class="date">Tuesday, April 13</p><p class="clock">7:00</p><div class="push">${badgeFor[S.theme]}<div><header><b>Tuesday</b><small>now</small></header><p>${first.join(". ")}. Tonight: ${text}.</p></div></div></section><figcaption class="cap">iPhone. It can't show buttons there, so a tap opens tonight.</figcaption></figure></main>`;
}
