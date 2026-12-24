// What letting a dragged chore go does. Invented people and chores only. May 5, 2027 is a
// Wednesday.

import { describe, expect, it } from "vitest";
import { dropOf } from "../src/today/drop.ts";
import type { DropPlace } from "../src/today/useDrag.ts";

const ALEX = 1;
const SAM = 2;
const today = "2027-05-05";
const evening = { date: today, list: [{ choreId: 9 }] } as Parameters<typeof dropOf>[3]["evening"];
const nameOf = (id: number) => (id === SAM ? "Sam" : "Alex");
const chore = (who: number | null, dueOn = "2027-05-07", id = 4) => ({
  id,
  title: "Mop",
  effectiveAssigneeId: who,
  points: { dueOn },
});
const drop = (c: ReturnType<typeof chore>, place: DropPlace) =>
  dropOf(c, place, ALEX, { evening, nameOf });

describe("letting a chore go", () => {
  it("moves the round to a day, whoever does it", () => {
    for (const who of [ALEX, SAM, null]) {
      expect(drop(chore(who), { kind: "day", date: "2027-05-08" })).toEqual({
        method: "PUT",
        path: "/chores/4/day",
        body: { day: "2027-05-08" },
        text: '"Mop" is on Saturday.',
      });
    }
    expect(drop(chore(ALEX), { kind: "day", date: today })?.text).toBe('"Mop" is on tonight.');
  });

  it("changes nothing on the day it is already on", () => {
    expect(drop(chore(ALEX), { kind: "day", date: "2027-05-07" })).toBeNull();
  });

  it("puts it on your own evening, and takes over somebody else's", () => {
    const mine: DropPlace = { kind: "who", userId: ALEX };
    expect(drop(chore(ALEX), mine)).toMatchObject({ method: "PUT", path: "/tonight/chores/4" });
    expect(drop(chore(null), mine)).toMatchObject({ method: "PUT", path: "/tonight/chores/4" });
    expect(drop(chore(SAM), mine)).toMatchObject({
      method: "POST",
      path: "/tonight/chores/4/instead",
      text: '"Mop" is yours. Sam knows.',
    });
    expect(drop(chore(ALEX, today, 9), mine)).toBeNull();
  });

  it("asks the other person about yours, and only brings theirs forward", () => {
    const sams: DropPlace = { kind: "who", userId: SAM };
    expect(drop(chore(ALEX), sams)).toMatchObject({
      method: "POST",
      path: "/chores/4/handoff",
      body: { toId: SAM },
    });
    expect(drop(chore(SAM), sams)).toMatchObject({ path: "/chores/4/day", body: { day: today } });
    expect(drop(chore(SAM, today), sams)).toBeNull();
    // Nobody can be asked to take what isn't yours to hand over.
    expect(drop(chore(null), sams)).toBeNull();
  });
});
