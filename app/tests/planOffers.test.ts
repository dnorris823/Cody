// Cody offers to make a plan when it spots an event (issue 206). The fakes are in
// offerFixture.ts, so CI never calls Google or the API.

import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readKinds, SORT_MAX_EVENTS, sortRequest } from "../server/agent/sortEvents.ts";
import { type BriefWriter, writeBrief } from "../server/briefs.ts";
import type { UpcomingEvent } from "../server/calendar.ts";
import { MIGRATIONS, migrate } from "../server/db.ts";
import { GoogleNotConnected, GoogleUnavailable } from "../server/google.ts";
import { allJobs } from "../server/jobs.ts";
import { DRAFT_TRIES, lookTime } from "../server/offerJob.ts";
import { listOfferRows, saveDraft } from "../server/offers.ts";
import { archivePlan, createPlan, listPlans, planCards } from "../server/plans.ts";
import { listPlanTemplates } from "../server/planTemplates.ts";
import * as repo from "../server/repo.ts";
import { jobStatuses, tick } from "../server/scheduler.ts";
import { addDays } from "../shared/calendarDates.ts";
import { howSoon, offerSentence } from "../shared/offers.ts";
import type { HistoryEntry, Plan, PlanDraft, User } from "../shared/types.ts";
import { planBody, startReview } from "../src/lib/planReview.ts";
import { noon, offerHome, TODAY, tz } from "./offerFixture.ts";

const FAKE_CARD = "4111 1111 1111 1111";

let h: ReturnType<typeof offerHome>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: noon(TODAY) });
  h = offerHome();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

describe("spotting an event", () => {
  it("offers what the model sorted, and says nothing about the rest", async () => {
    h.add("Beach trip", "2027-06-12", "trip", 8);
    h.add("Dentist", "2027-05-20");
    await h.look();
    expect((await h.call(h.alex, "/plans/offers")).body).toEqual([
      {
        id: expect.any(Number),
        title: "Beach trip",
        kind: "trip",
        eventOn: "2027-06-12",
        endsOn: "2027-06-19",
        draft: null,
      },
    ]);
    expect(h.world.sorted.map((s) => s.prompt)).toEqual(["1. Dentist\n2. Beach trip (8 days)"]);
    expect(h.summaries()[0]).toBe(
      "Looked at 2 new events on the calendar. 1 needs getting ready for",
    );
  });

  it("never sends a seen event again, and makes no call on a day with nothing new", async () => {
    h.add("Beach trip", "2027-06-12", "trip");
    h.add("Dentist", "2027-05-20");
    await h.look();
    await h.look("2027-05-04");
    await h.look("2027-05-05");
    expect(h.world.sorted).toHaveLength(1);
    h.add("Science fair", "2027-05-21", "school");
    await h.look("2027-05-06");
    expect(h.world.sorted.map((s) => s.prompt)).toEqual([
      "1. Dentist\n2. Beach trip",
      "1. Science fair",
    ]);
  });

  it("never stores a title, whatever happens to the offer", async () => {
    const trip = h.add("Zanzibar getaway", "2027-06-12", "trip");
    h.add("Quokka checkup", "2027-05-20");
    await h.look();
    h.move(trip, "2027-06-13", 1);
    await h.look("2027-05-04");
    await h.sayNo(h.alex);
    h.world.events = [];
    await h.look("2027-05-05");
    expect(h.everything()).not.toMatch(/zanzibar|quokka/i);
    expect(h.summaries().length).toBeGreaterThan(3);
    expect(listOfferRows(h.db)).toEqual([]);
  });

  it("drops holiday labels and whatever repeats more than once a year, with no AI", async () => {
    h.add("Founders Day", "2027-05-10", "holiday", 1, { holiday: true });
    h.series("Swim class", ["2027-05-05", "2027-05-12", "2027-05-19"], "trip");
    h.series("Book club", ["2027-05-20", "2027-11-20"], "visitors");
    await h.look();
    // The last class of the season still isn't an event that happens once.
    await h.look("2027-05-14");
    expect(h.world.sorted).toEqual([]);
    expect(await h.titles(h.alex)).toEqual([]);
  });

  it("never sends a title that looks like a secret", async () => {
    h.add(`Card ${FAKE_CARD}`, "2027-05-10", "trip");
    await h.look();
    expect(h.world.sorted).toEqual([]);
    expect(h.everything()).not.toContain("4111");
  });

  it("looks only as far ahead as the longest setting, and never at today", async () => {
    h.add("Picnic today", TODAY, "trip");
    h.add("On the last day", addDays(TODAY, 42), "trip");
    h.add("A day later", addDays(TODAY, 43), "trip");
    await h.look();
    expect(h.world.sorted[0]?.prompt).toBe("1. On the last day");
    h.set(h.sam, "offerSchoolWeeks", 26);
    await h.look();
    expect(h.world.sorted[1]?.prompt).toBe("1. A day later");
  });

  it("sends 100 titles a day at most, and the rest the next day", async () => {
    const extra = 5;
    for (let i = 0; i < SORT_MAX_EVENTS + extra; i++) {
      h.add(`Event ${i}`, addDays(TODAY, 2 + (i % 30)));
    }
    await h.look();
    await h.look("2027-05-04");
    expect(h.world.sorted.map((s) => s.prompt.split("\n").length)).toEqual([100, extra]);
  });

  it("asks nothing when everyone waits to ask", async () => {
    h.set(null, "planOffers", "ask");
    h.add("Beach trip", "2027-06-12", "trip");
    await h.look();
    expect([h.world.sorted, listOfferRows(h.db)]).toEqual([[], []]);
  });

  it("has no tools, the lock-down, and one turn", async () => {
    h.add("Beach trip", "2027-06-12", "trip");
    await h.look();
    const options = h.world.sorted[0]?.options;
    expect(options).toMatchObject({
      tools: [],
      settingSources: [],
      persistSession: false,
      maxTurns: 1,
      maxBudgetUsd: 0.02,
    });
    const use = { signal: new AbortController().signal } as never;
    expect(await options?.canUseTool?.("mcp__cody__list_chores", {}, use)).toMatchObject({
      behavior: "deny",
    });
  });

  it("shows its cost under What Cody costs", async () => {
    h.add("Beach trip", "2027-06-12", "trip");
    await h.look();
    const { body } = await h.call<{ byKind: unknown }>(h.alex, "/agent/spend");
    expect(body.byKind).toEqual([{ kind: "offers", runs: 1, costUsd: 0.0002 }]);
  });

  it("keeps nothing from an answer it can't read, and tries again the next day", async () => {
    h.add("Beach trip", "2027-06-12", "trip");
    h.world.sortAnswer = "I think the first one is a trip.";
    await expect(h.look()).rejects.toThrow("Cody couldn't sort the new events (bad_answer).");
    expect(listOfferRows(h.db)).toEqual([]);
    h.world.sortAnswer = null;
    await h.look("2027-05-04");
    expect(await h.titles(h.alex)).toEqual(["Beach trip"]);
  });

  it("reads a made-up or missing kind as none", () => {
    const answer = '```json\n{"1": "trip", "2": "party", "4": "none"}\n```';
    expect(readKinds(answer, 4)).toEqual(["trip", "none", "none", "none"]);
    expect(readKinds("[1, 2]", 2)).toBeNull();
    expect(sortRequest([{ title: "One\n2. Two", days: 1 }])).toBe("1. One 2. Two");
  });
});

describe("the daily job", () => {
  it("has its own line in Background jobs, and a failure stops no other job", async () => {
    quiet();
    const jobs = allJobs(h.db, {
      ...h.deps,
      notifier: h.notifier,
      dataDir: ".",
      config: h.config,
    });
    await tick(jobs, { db: h.db, now: new Date(), timezone: tz });
    h.world.google = new GoogleUnavailable("no answer");
    const ran = await tick(jobs, { db: h.db, now: noon("2027-05-04"), timezone: tz });
    expect(ran).not.toContain("plan-offers");
    expect(ran.length).toBeGreaterThan(0);
    expect(jobStatuses(h.db).find((j) => j.name === "plan-offers")?.lastStatus).toBe("error");
  });

  it("is quiet when nobody set up Google", async () => {
    h.world.google = new GoogleNotConnected("no token");
    await expect(h.look()).resolves.toBeUndefined();
  });

  it("starts at 5 a.m., or an hour before an earlier brief, and comes before it", () => {
    expect(lookTime(h.db)).toBe("05:00");
    h.set(h.sam, "briefTime", "05:30");
    expect(lookTime(h.db)).toBe("04:30");
    h.set(h.sam, "briefTime", "00:20");
    expect(lookTime(h.db)).toBe("00:00");
    const briefWriter = { model: "claude-sonnet-5-5" } as BriefWriter;
    const names = allJobs(h.db, {
      ...h.deps,
      notifier: h.notifier,
      dataDir: ".",
      config: h.config,
      briefWriter,
    }).map((j) => j.name);
    expect(names.indexOf("plan-offers")).toBeLessThan(names.indexOf(`brief:morning:${h.alex.id}`));
  });
});

describe("how early", () => {
  it.each([
    ["trip", 6, "offerTripWeeks"],
    ["birthday", 3, "offerBirthdayWeeks"],
    ["holiday", 4, "offerHolidayWeeks"],
    ["visitors", 2, "offerVisitorsWeeks"],
    ["school", 3, "offerSchoolWeeks"],
  ] as const)("offers a %s %i weeks ahead, or as a person likes", async (kind, weeks, key) => {
    h.add("The event", addDays(TODAY, 70), kind);
    const first = addDays(TODAY, 70 - weeks * 7);
    await h.look(addDays(first, -1));
    expect(await h.titles(h.alex)).toEqual([]);
    await h.look(first);
    expect(await h.titles(h.alex)).toEqual(["The event"]);
    // Sam wants a week's notice and no more.
    h.set(h.sam, key, 1);
    expect(await h.titles(h.sam)).toEqual([]);
    vi.setSystemTime(noon(addDays(TODAY, 63)));
    expect(await h.titles(h.sam)).toEqual(["The event"]);
  });

  it("stops on the day itself", async () => {
    h.add("Beach trip", "2027-05-05", "trip");
    await h.look();
    vi.setSystemTime(noon("2027-05-04"));
    expect(await h.titles(h.alex)).toEqual(["Beach trip"]);
    vi.setSystemTime(noon("2027-05-05"));
    expect(await h.titles(h.alex)).toEqual([]);
  });

  it.each([
    ["2027-05-04", "tomorrow"],
    ["2027-05-12", "in 9 days"],
    ["2027-05-17", "in 2 weeks"],
    ["2027-06-13", "in 6 weeks"],
  ])("says %s is %s", (day, words) => {
    expect(howSoon(TODAY, day)).toBe(words);
  });
});

describe("what each person chose", () => {
  beforeEach(() => {
    h.add("Beach trip", "2027-06-12", "trip", 8);
  });

  it("waits until one person asks, and offers to the other", async () => {
    h.set(h.alex, "planOffers", "ask");
    await h.look();
    expect(await h.titles(h.alex)).toEqual([]);
    expect(await h.titles(h.sam)).toEqual(["Beach trip"]);
    expect(h.world.drafted).toEqual([]);
  });

  it("drafts once, however many people chose it, and saves no plan", async () => {
    h.set(null, "planOffers", "draft");
    await h.look();
    await h.look("2027-05-04");
    expect(h.world.drafted).toHaveLength(1);
    expect(h.world.drafted[0]).toContain("Beach trip");
    expect(h.world.drafted[0]).toContain("2027-06-12");
    for (const user of [h.alex, h.sam]) {
      const { draft } = await h.offer(user);
      // The kind is the one Cody sorted it as, whatever the draft says.
      expect(draft).toMatchObject({ kind: "trip", eventOn: "2027-06-12", endsOn: "2027-06-19" });
      expect(draft?.tasks.map((x) => x.title)).toEqual(["Book the ferry", "Unpack"]);
    }
    expect(listPlans(h.db)).toEqual([]);
    expect(repo.listChores(h.db, tz, h.alex.id)).toEqual([]);
  });

  it("shares a draft with someone who chose offers, at no extra cost", async () => {
    h.set(h.sam, "planOffers", "draft");
    await h.look();
    const { id, draft } = await h.offer(h.alex);
    const { body } = await h.call<PlanDraft>(h.alex, `/plans/offers/${id}/draft`, "POST");
    expect(body).toEqual(draft);
    expect(h.world.drafted).toHaveLength(1);
  });

  it("writes the list on the tap when nobody wrote one, and keeps none of it", async () => {
    await h.look();
    const { id } = await h.offer(h.alex);
    const { body } = await h.call<PlanDraft>(h.alex, `/plans/offers/${id}/draft`, "POST");
    expect(body).toMatchObject({ kind: "trip", eventOn: "2027-06-12" });
    expect(h.row()?.draft).toBeNull();
    // They closed it without saving, so the offer is still there.
    expect(await h.titles(h.alex)).toEqual(["Beach trip"]);
  });

  it("stops after three drafts that fail, and the offer stands", async () => {
    quiet();
    h.set(null, "planOffers", "draft");
    h.world.draftAnswer = "Sorry, no.";
    for (let i = 0; i < DRAFT_TRIES + 2; i++) await h.look(addDays(TODAY, i));
    expect(h.world.drafted).toHaveLength(DRAFT_TRIES);
    expect((await h.offer(h.alex)).draft).toBeNull();
  });

  it("never stores a draft the guard refuses", async () => {
    quiet();
    h.set(null, "planOffers", "draft");
    h.world.draftAnswer = JSON.stringify({
      title: "Beach trip",
      kind: "trip",
      tasks: [{ title: "Pay", days_before: 3, steps: [`Use ${FAKE_CARD}`] }],
    });
    await h.look();
    expect(h.world.drafted).toHaveLength(1);
    expect(h.row()?.draft).toBeNull();
    expect(h.everything()).not.toContain("4111");
  });
});

describe("an offer and the plan templates", () => {
  const trip = () => listPlanTemplates(h.db).find((x) => x.title === "Trip")?.id as number;
  const answer = (template_id: number) =>
    JSON.stringify({
      title: "Beach trip",
      kind: "trip",
      note: "I used your Trip template and left out the pets.",
      template_id,
      tasks: [{ n: 1, title: "Book the ferry", days_before: 21 }],
    });

  it("keeps the template and says so, from the early draft to the saved plan", async () => {
    h.set(null, "planOffers", "draft");
    h.world.draftAnswer = answer(trip());
    h.add("Beach trip", "2027-06-12", "trip", 8);
    await h.look();
    const { id, eventOn, draft } = await h.offer(h.sam);
    expect(draft).toMatchObject({
      templateId: trip(),
      note: "I used your Trip template and left out the pets.",
    });
    const body = planBody(startReview(draft as PlanDraft, true), TODAY);
    const offer = { id, eventOn };
    const saved = await h.call<Plan>(h.sam, "/plans", "POST", { ...body, offer });
    expect(saved.body.template).toEqual({ id: trip(), title: "Trip" });
    expect(await h.titles(h.alex)).toEqual([]);
  });

  it("does the same for a list written on the tap", async () => {
    h.world.draftAnswer = answer(trip());
    h.add("Beach trip", "2027-06-12", "trip", 8);
    await h.look();
    const { id } = await h.offer(h.alex);
    const draft = await h.call<PlanDraft>(h.alex, `/plans/offers/${id}/draft`, "POST");
    expect(draft.body).toMatchObject({ templateId: trip(), kind: "trip" });
  });

  it("still opens a draft from before there were templates", async () => {
    h.set(null, "planOffers", "draft");
    h.add("Beach trip", "2027-06-12", "trip", 8);
    await h.look();
    const { templateId: _none, ...old } = (await h.offer(h.alex)).draft as PlanDraft;
    expect(startReview(old as PlanDraft, true).templateId).toBeNull();
  });
});

describe("one event, two people", () => {
  beforeEach(async () => {
    h.set(null, "planOffers", "draft");
    h.add("Beach trip", "2027-06-12", "trip", 8);
    await h.look();
  });

  it("is settled for both by one plan, whose card takes the offer's place", async () => {
    const [mine, theirs] = [await h.offer(h.alex), await h.offer(h.sam)];
    const { status, body: plan } = await h.save(h.alex, mine);
    expect(status).toBe(201);
    expect([await h.titles(h.alex), await h.titles(h.sam)]).toEqual([[], []]);
    // Nothing in it is ready for 5 weeks, so any other plan would have no card yet.
    expect(planCards(h.db, h.sam, tz).map((c) => c.plan.id)).toEqual([plan.id]);
    expect(planCards(h.db, h.sam, tz, noon("2027-05-05"))).toEqual([]);

    // Sam had the sheet open too.
    const second = await h.save(h.sam, theirs);
    expect(second.status).toBe(409);
    expect(second.body.error).toBe("Someone already made a plan for this. It's on the Plans page.");
    expect(listPlans(h.db)).toHaveLength(1);
    expect(repo.listChores(h.db, tz, h.sam.id)).toHaveLength(1);
  });

  it("is one line in the history, and one undo takes the plan back", async () => {
    await h.save(h.alex, await h.offer(h.alex));
    const { body } = await h.call<HistoryEntry[]>(h.alex, "/history");
    expect(body[0]).toMatchObject({
      summary: "Made the plan Beach trip with 1 task",
      undoable: true,
    });
    await h.call(h.alex, `/history/${body[0]?.id}/undo`, "POST");
    expect(listPlans(h.db)).toEqual([]);
    // Someone who took the plan back isn't asked again.
    expect(await h.titles(h.alex)).toEqual([]);
  });

  it("hides it only for the person who said no", async () => {
    expect((await h.sayNo(h.alex)).status).toBe(204);
    expect([await h.titles(h.alex), await h.titles(h.sam)]).toEqual([[], ["Beach trip"]]);
    await h.look("2027-05-10");
    expect(await h.titles(h.alex)).toEqual([]);
    expect((await h.save(h.sam, await h.offer(h.sam))).status).toBe(201);
  });

  it("brings a hidden one back with undo", async () => {
    await h.sayNo(h.alex);
    const { body } = await h.call<HistoryEntry[]>(h.alex, "/history");
    expect(body[0]).toMatchObject({
      summary: "Said no to a plan for an event on June 12, 2027",
      undoable: true,
    });
    const undone = await h.call(h.alex, `/history/${body[0]?.id}/undo`, "POST");
    expect(undone.status).toBe(200);
    expect(await h.titles(h.alex)).toEqual(["Beach trip"]);
  });

  it("deletes the draft once nobody is left to open it, and no sooner", async () => {
    await h.sayNo(h.alex);
    expect(h.row()?.draft).not.toBeNull();
    await h.sayNo(h.sam);
    expect(h.row()?.draft).toBeNull();
    expect(h.everything()).not.toContain("Book the ferry");
    await h.look("2027-05-04");
    expect(h.world.drafted).toHaveLength(1);
  });

  it("deletes the draft when the plan is saved, and keeps none that comes later", async () => {
    const shown = await h.offer(h.alex);
    await h.save(h.alex, shown);
    expect(h.row()?.draft).toBeNull();
    saveDraft(h.db, shown.id, shown.draft as PlanDraft);
    expect(h.row()?.draft).toBeNull();
  });

  it("deletes the draft with its event, and still saves a list someone had open", async () => {
    const shown = await h.offer(h.alex);
    h.world.events = [];
    await h.look("2027-05-04");
    expect(h.everything()).not.toContain("Book the ferry");
    expect((await h.save(h.alex, shown)).status).toBe(201);
    expect(listOfferRows(h.db)).toEqual([]);
  });
});

describe("never a pile", () => {
  it("shows the soonest two, and after a no the next one waits until tomorrow", async () => {
    for (let i = 0; i < 6; i++) h.add(`Trip ${i}`, addDays(TODAY, 20 - i), "trip");
    await h.look();
    expect(await h.titles(h.alex)).toEqual(["Trip 5", "Trip 4"]);
    await h.sayNo(h.alex);
    expect(await h.titles(h.alex)).toEqual(["Trip 4"]);
    vi.setSystemTime(new Date("2027-05-03T20:00:05Z"));
    await h.sayNo(h.alex);
    expect(await h.titles(h.alex)).toEqual([]);
    expect(await h.titles(h.sam)).toEqual(["Trip 5", "Trip 4"]);
    vi.setSystemTime(noon("2027-05-04"));
    expect(await h.titles(h.alex)).toEqual(["Trip 3", "Trip 2"]);
  });

  it("shows one offer for an event two people each added, and one no hides both", async () => {
    h.add("Grandma visits", "2027-05-14", "visitors", 3);
    h.add("Grandma visits!", "2027-05-14", "visitors", 3);
    await h.look();
    expect(await h.titles(h.alex)).toEqual(["Grandma visits"]);
    await h.sayNo(h.alex);
    vi.setSystemTime(noon("2027-05-04"));
    expect(await h.titles(h.alex)).toEqual([]);
    expect(await h.titles(h.sam)).toEqual(["Grandma visits"]);
  });

  it("offers nothing for an event someone already planned by hand", async () => {
    const actor = { userId: h.alex.id, via: "app" as const };
    h.add("Beach trip", "2027-06-12", "trip", 8);
    h.add("Cabin weekend", "2027-05-15", "trip", 2);
    // The same kind over the same days, and the same name under another kind.
    const { plan } = createPlan(h.db, actor, tz, {
      title: "Week at the coast",
      kind: "trip",
      eventOn: "2027-06-11",
      endsOn: "2027-06-19",
    });
    createPlan(h.db, actor, tz, {
      title: "The cabin weekend",
      kind: "other",
      eventOn: "2027-05-15",
    });
    h.set(null, "planOffers", "draft");
    await h.look();
    expect(await h.titles(h.alex)).toEqual([]);
    expect(h.world.drafted).toEqual([]);
    archivePlan(h.db, actor, tz, plan.id);
    expect(await h.titles(h.alex)).toEqual(["Beach trip"]);
  });

  it("stays settled once its plan is closed, and comes back only the next year", async () => {
    h.series("Robin's birthday", ["2027-05-08", "2028-05-08"], "birthday");
    await h.look();
    const saved = await h.save(h.alex, await h.offer(h.alex));
    vi.setSystemTime(noon("2027-05-09"));
    const closed = await h.call(h.alex, `/plans/${saved.body.id}/close`, "POST", { keep: [] });
    expect(closed.status).toBe(200);
    for (const day of ["2027-05-09", "2027-05-10", "2027-06-01"]) {
      await h.look(day);
      for (const user of [h.alex, h.sam]) expect(await h.titles(user)).toEqual([]);
    }
    await h.look("2028-04-20");
    expect(await h.titles(h.sam)).toEqual(["Robin's birthday"]);
  });
});

describe("an event that changes", () => {
  it("takes its offer along when it moves, with its list on the new days", async () => {
    h.set(null, "planOffers", "draft");
    const trip = h.add("Beach trip", "2027-06-12", "trip", 8);
    await h.look();
    await h.sayNo(h.alex);
    h.move(trip, "2027-06-05", 10);
    const { eventOn, endsOn, draft } = await h.offer(h.sam);
    expect([eventOn, endsOn]).toEqual(["2027-06-05", "2027-06-14"]);
    // Unpacking is the day after a trip that is now two days longer.
    expect(draft?.tasks.map((x) => [x.title, x.dueOffset])).toEqual([
      ["Book the ferry", -21],
      ["Unpack", 10],
    ]);
    await h.look("2027-05-04");
    expect(h.row()?.eventOn).toBe("2027-06-05");
    expect(h.summaries()[0]).toBe("Moved a plan offer, because its event moved to June 5, 2027");
    // Alex still said no, and nothing ran twice.
    expect(await h.titles(h.alex)).toEqual([]);
    expect([h.world.sorted.length, h.world.drafted.length]).toEqual([1, 1]);
  });

  it("goes away with a deleted event at once, and its row the next day", async () => {
    h.add("Beach trip", "2027-06-12", "trip");
    await h.look();
    h.world.events = [];
    expect(await h.titles(h.alex)).toEqual([]);
    await h.look("2027-05-04");
    expect(listOfferRows(h.db)).toEqual([]);
    expect(h.summaries()[0]).toBe(
      "Dropped a plan offer, because its event on June 12, 2027 is gone",
    );
  });

  it("shows nothing while Google can't answer, and keeps the offers", async () => {
    h.add("Beach trip", "2027-06-12", "trip");
    await h.look();
    h.world.google = new GoogleUnavailable("no answer");
    expect((await h.call(h.alex, "/plans/offers")).body).toEqual([]);
    await expect(h.look("2027-05-04")).rejects.toThrow("no answer");
    h.world.google = null;
    expect(await h.titles(h.alex)).toEqual(["Beach trip"]);
  });

  it("brings a birthday back the next year, with no second look at its title", async () => {
    h.series("Robin's birthday", ["2027-05-15", "2028-05-15", "2029-05-15"], "birthday");
    await h.look();
    await h.sayNo(h.alex);
    const { body: plan } = await h.save(h.sam, await h.offer(h.sam));

    // On the day itself the calendar has it twice, today and next year.
    await h.look("2027-05-15");
    expect(h.row()).toMatchObject({ eventOn: "2027-05-15", planId: plan.id });
    await h.look("2027-05-16");
    expect(h.row()).toMatchObject({ eventOn: "2028-05-15", planId: null, kind: "birthday" });
    expect([await h.titles(h.alex), await h.titles(h.sam)]).toEqual([[], []]);

    // Three weeks ahead, for both of them again.
    await h.look("2028-04-24");
    expect(await h.titles(h.alex)).toEqual(["Robin's birthday"]);
    expect(h.world.sorted).toHaveLength(1);
    expect((await h.save(h.sam, await h.offer(h.sam))).status).toBe(201);
    expect(listPlans(h.db)).toHaveLength(2);
  });
});

describe("at the edges", () => {
  it("remembers a yearly event whose next time is more than a year off", async () => {
    // The third Saturday of May. They are 371 days apart.
    h.series("Family reunion", ["2027-05-15", "2028-05-20"], "visitors");
    h.set(null, "planOffers", "draft");
    await h.look();
    expect(h.row()?.draft).not.toBeNull();
    await h.look("2027-05-16");
    expect(h.row()).toMatchObject({ eventOn: "2027-05-15", draft: null });
    await h.look("2027-05-25");
    expect(h.row()).toMatchObject({ eventOn: "2028-05-20", kind: "visitors" });
    expect(h.world.sorted).toHaveLength(1);
  });

  it("forgets an event that happened once, two weeks after it is over", async () => {
    h.add("Beach trip", "2027-05-10", "trip");
    await h.look();
    await h.look("2027-05-24");
    expect(listOfferRows(h.db)).toHaveLength(1);
    await h.look("2027-05-25");
    expect(listOfferRows(h.db)).toEqual([]);
  });

  it("stops offering an event renamed to something that looks like a secret", async () => {
    const trip = h.add("Beach trip", "2027-06-12", "trip");
    await h.look();
    trip.title = `Beach trip, card ${FAKE_CARD}`;
    expect(await h.titles(h.alex)).toEqual([]);
  });
});

describe("a plan whose event moved", () => {
  let trip: UpcomingEvent;
  let plan: Plan;
  const moved = async () =>
    (await h.call<{ eventOn: string | null }>(h.sam, `/plans/${plan.id}/moved`)).body.eventOn;
  const answer = (move: boolean) =>
    h.call(h.sam, `/plans/${plan.id}/moved`, "POST", { move, eventOn: "2027-06-19" });

  beforeEach(async () => {
    trip = h.add("Beach trip", "2027-06-12", "trip", 8);
    await h.look();
    plan = (await h.save(h.alex, await h.offer(h.alex))).body;
  });

  it("stays until a person moves it, and then takes its tasks along", async () => {
    expect(await moved()).toBeNull();
    h.move(trip, "2027-06-19", 8);
    await h.look("2027-05-04");
    expect(await moved()).toBe("2027-06-19");
    expect(listPlans(h.db)[0]?.eventOn).toBe("2027-06-12");

    expect((await answer(true)).status).toBe(200);
    expect(listPlans(h.db)[0]).toMatchObject({ eventOn: "2027-06-19", endsOn: "2027-06-26" });
    expect(repo.listChores(h.db, tz, h.alex.id)[0]?.dueOn).toBe("2027-06-16");
    expect(await moved()).toBeNull();
    expect(await h.titles(h.alex)).toEqual([]);
  });

  it("stops asking once a person leaves it, until the event moves again", async () => {
    h.move(trip, "2027-06-19", 8);
    await answer(false);
    expect(await moved()).toBeNull();
    expect(listPlans(h.db)[0]?.eventOn).toBe("2027-06-12");
    expect(h.summaries()[0]).toBe(
      "Left Beach trip on its day, though its event moved to June 19, 2027",
    );
    h.move(trip, "2027-06-26", 8);
    expect(await moved()).toBe("2027-06-26");
  });

  it("says nothing about a plan already on the new day, or one from no event", async () => {
    h.move(trip, "2027-06-19", 8);
    await h.call(h.alex, `/plans/${plan.id}`, "PATCH", { eventOn: "2027-06-19" });
    expect(await moved()).toBeNull();
    const byHand = createPlan(h.db, { userId: h.alex.id, via: "app" }, tz, {
      title: "Picnic",
      kind: "other",
      eventOn: "2027-06-01",
    });
    expect((await h.call(h.sam, `/plans/${byHand.plan.id}/moved`)).body).toEqual({
      eventOn: null,
    });
  });

  it("never gets a second plan when its event leaves and comes back", async () => {
    h.world.events = [];
    await h.look("2027-05-04");
    expect(await moved()).toBeNull();
    h.world.events = [trip];
    await h.look("2027-05-05");
    expect([await h.titles(h.alex), h.world.sorted.length]).toEqual([[], 1]);
  });
});

describe("the morning brief", () => {
  const brief = async (user: User, day: string, kind: "morning" | "weekly" = "morning") => {
    const writer: BriefWriter = {
      model: "claude-sonnet-5-5",
      write: async () => ({
        text: "A quiet day.",
        problem: null,
        inputTokens: 900,
        outputTokens: 60,
      }),
    };
    vi.setSystemTime(noon(day));
    const all = { ...h.deps, notifier: h.notifier, writer };
    return (await writeBrief(all, user, kind, "on-demand", noon(day))).body;
  };

  it("names a new offer in one sentence, once for each person", async () => {
    h.add("Beach trip", "2027-06-13", "trip");
    await h.look();
    const body =
      "A quiet day.\n\nPlans Cody can help with\nCody can help you get ready for Beach trip in 6 weeks.";
    expect(await brief(h.alex, TODAY, "weekly")).toBe("A quiet day.");
    expect(await brief(h.alex, TODAY)).toBe(body);
    // A fresh one the same morning takes the first one's place, so it says it too.
    expect(await brief(h.alex, TODAY)).toBe(body);
    expect(await brief(h.alex, "2027-05-04")).toBe("A quiet day.");
    expect(await brief(h.sam, "2027-05-04")).toContain("Beach trip in 6 weeks");
    expect(h.notifier.sent).toEqual([]);
  });

  it("says a list is ready, and nothing to whoever waits to ask", async () => {
    h.set(h.alex, "planOffers", "draft");
    h.set(h.sam, "planOffers", "ask");
    h.add("Beach trip", "2027-06-13", "trip");
    await h.look();
    expect(await brief(h.alex, TODAY)).toContain(
      "Cody has a list ready for you to look at for Beach trip in 6 weeks.",
    );
    expect(await brief(h.sam, TODAY)).toBe("A quiet day.");
  });

  it("keeps two offers to one sentence", () => {
    const two = [
      { title: "Robin's birthday", eventOn: addDays(TODAY, 21), draft: {} as PlanDraft },
      { title: "Beach trip", eventOn: addDays(TODAY, 42), draft: null },
    ];
    expect(offerSentence(two, TODAY)).toBe(
      "Cody can help you get ready for Robin's birthday in 3 weeks and Beach trip in 6 weeks.",
    );
  });

  it("still comes when Google can't answer, and names the offer the next day", async () => {
    h.add("Beach trip", "2027-06-13", "trip");
    await h.look();
    h.world.google = new GoogleUnavailable("no answer");
    expect(await brief(h.alex, TODAY)).toBe("A quiet day.");
    h.world.google = null;
    expect(await brief(h.alex, "2027-05-04")).toContain("Beach trip");
  });
});

describe("the migration", () => {
  const index = MIGRATIONS.findIndex(
    (m) => typeof m === "string" && m.includes("CREATE TABLE event_offers"),
  );

  it("adds two empty tables and leaves every row as it was", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, index);
    db.exec(`
      INSERT INTO users (id, name, created_at) VALUES (1, 'Alex', 'x'), (2, 'Sam', 'x');
      INSERT INTO plans (id, title, kind, event_on, ends_on, created_at)
        VALUES (1, 'Beach trip', 'trip', '2027-06-12', '2027-06-19', '2027-05-01T20:00:00.000Z');
      INSERT INTO chores (id, title, cadence, created_at, starts_on, due_on, plan_id, due_offset, show_days)
        VALUES (1, 'Pack', 'once', '2027-05-01T20:00:00.000Z', '2027-06-03', '2027-06-10', 1, -2, 7),
               (2, 'Feed the fish', 'daily', '2027-05-01T20:00:00.000Z', NULL, NULL, NULL, NULL, NULL);
      INSERT INTO chore_waits (chore_id, waits_for_id, created_at) VALUES (1, 2, '2027-03-02T20:00:00.000Z');
      INSERT INTO history (id, at, actor_id, via, entity, entity_id, action, summary)
        VALUES (1, 'x', 1, 'app', 'plan', 1, 'create', 'Made the plan Beach trip');
    `);
    const tables = ["users", "plans", "chores", "chore_waits", "history", "tags"];
    const all = () => tables.map((name) => db.prepare(`SELECT * FROM ${name}`).all());
    const before = all();
    migrate(db, index + 1);
    expect(all()).toEqual(before);
    migrate(db);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(listOfferRows(db)).toEqual([]);
    expect(planCards(db, repo.getUser(db, 1) as User, tz, noon("2027-06-05"))).toHaveLength(1);
    db.close();
  });

  it("takes no unknown kind, no second row for an event, and no draft beside a plan", () => {
    const put = (values: string) =>
      h.db.exec(`INSERT INTO event_offers (event_id, kind, event_on, created_at, plan_id, draft)
                 VALUES (${values})`);
    const { plan } = createPlan(h.db, { userId: h.alex.id, via: "app" }, tz, {
      title: "Picnic",
      kind: "other",
      eventOn: "2027-06-01",
    });
    expect(() => put("'a', 'party', '2027-06-01', 'x', NULL, NULL")).toThrow("CHECK");
    expect(() => put(`'a', 'trip', '2027-06-01', 'x', ${plan.id}, '{}'`)).toThrow("CHECK");
    put("'a', 'trip', '2027-06-01', 'x', NULL, NULL");
    expect(() => put("'a', 'none', '2027-06-01', 'x', NULL, NULL")).toThrow("UNIQUE");
  });
});
