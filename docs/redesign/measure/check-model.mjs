// Checks that the mock and today's app agree on what is due, whose it is and
// what waits, for the same household.
//
//   node check-model.mjs <port of measure/serve.mjs>

import { dueOf, newHouse, stateOf, whoOf } from "../src/model.js";
const chores = await (await fetch(`http://127.0.0.1:${process.argv[2]}/api/chores`)).json();
const house = newHouse();
let wrong = 0;
for (const item of house.items) {
  const real = chores.find((c) => c.title === item.title);
  const state = stateOf(house, item);
  if (item.either) continue; // "Whoever gets to it" is new, so the app has an owner for it.
  const same =
    real &&
    real.effectiveAssigneeId === whoOf(house, item) &&
    real.waiting === (state === "waiting") &&
    real.due === (state === "now" || state === "ready");
  if (!same) {
    wrong++;
    console.log("differs:", item.title, state, dueOf(item), real && { due: real.due, waiting: real.waiting, who: real.effectiveAssigneeId });
  }
}
console.log(`${house.items.length} compared, ${wrong} differ.`);
process.exit(wrong ? 1 : 0);
