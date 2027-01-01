import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { DEFAULT_ICON, iconFor } from "../shared/appIcons.ts";
import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENTS_PER_MESSAGE,
  formatBytes,
} from "../shared/attachments.ts";
import { bestTimes, newBest } from "../shared/bestTime.ts";
import { BRIEF_SEARCH_MAX } from "../shared/briefs.ts";
import { isYmd, MAX_CALENDAR_DAYS } from "../shared/calendarDates.ts";
import {
  CHAT_EFFORT_IDS,
  CHAT_MODEL_IDS,
  CHAT_MODELS,
  currentEffort,
} from "../shared/chatModels.ts";
import {
  isMonth,
  MAX_COST_DAYS,
  RUN_ENDS,
  RUN_SORTS,
  RUNS_MAX,
  RUNS_PAGE,
} from "../shared/costs.ts";
import { TYPED_MAX } from "../shared/estimate.ts";
import {
  BODY_MAX,
  FEEDBACK_AREAS,
  FEEDBACK_KINDS,
  FEEDBACK_TITLE_MAX,
  ITEMS_MAX,
  WORDS_MAX,
} from "../shared/feedback.ts";
import { AMOUNT_MAX, ITEM_MAX } from "../shared/groceries.ts";
import { HISTORY_GROUPS, HISTORY_MAX, WHEN_DAYS } from "../shared/history.ts";
import {
  LIST_ENERGIES,
  LIST_KINDS,
  LIST_MADE,
  LIST_SHOWS,
  LIST_SORTS,
  VIEW_NAME_MAX,
} from "../shared/listView.ts";
import { GUESSES, MADE_KINDS } from "../shared/made.ts";
import {
  AVOID_MAX,
  EFFORTS,
  INGREDIENTS_MAX,
  MEAL_NAME_MAX,
  MEALS_SAID_MAX,
  type MealsState,
  realLink,
} from "../shared/meals.ts";
import { guardWrite, NeverStoreError } from "../shared/neverStore.ts";
import {
  FINDS_MAX,
  NOTE_BODY_LIMIT,
  NOTE_LABEL_IDS,
  NOTE_PHOTOS_MAX,
  surpriseDay,
} from "../shared/notes.ts";
import { MAX_NEW_PLAN_TASKS } from "../shared/planDraft.ts";
import { TAG_POINTS_MAX } from "../shared/points.ts";
import { ANSWER_MAX } from "../shared/questionnaire.ts";
import {
  MAX_CHANGES,
  MAX_FOLLOW_UPS,
  MAX_QUESTIONS,
  MAX_ROUNDS,
  type ResetSaved,
  type ResetState,
  resetWeekOf,
  SUMMARY_MAX,
} from "../shared/reset.ts";
import { MAX_STEP_LENGTH, MAX_STEPS, STEP_DETAILS } from "../shared/steps.ts";
import { TAG_COLORS, TAG_NAME_MAX } from "../shared/tags.ts";
import { TALK_ANSWER_MAX, TALK_MAX, type TalkEvent } from "../shared/talk.ts";
import {
  NOTE_BODY_MAX,
  TELL_MAX,
  TELL_QUESTIONS,
  TELL_ROUNDS,
  type TellState,
} from "../shared/tell.ts";
import { THEMES } from "../shared/themes.ts";
import { EVENING_MAX, EVENING_MIN } from "../shared/tonight.ts";
import {
  CHORE_DESCRIPTION_MAX,
  type ChatState,
  type ChoreDone,
  ENERGIES,
  EVERY_DAYS_MAX,
  EVERY_DAYS_MIN,
  type Me,
  PERK_SPANS,
  PLAN_KINDS,
  type PutOff,
  SLIP_ANSWERS,
  type Summary,
  UNDO_HEADER,
  type User,
  WHO_DOES,
} from "../shared/types.ts";
import { rounded } from "../shared/weather.ts";
import { BreakDownError, proposeSteps } from "./agent/breakDown.ts";
import {
  answer,
  type ChatDeps,
  defaultChoice,
  isBusy,
  type QueryFn,
  settleChanges,
} from "./agent/chat.ts";
import { DinnersError, fillInMeals, suggestDinners } from "./agent/dinners.ts";
import { draftPlan } from "./agent/draftPlan.ts";
import { draftFeedback } from "./agent/feedback.ts";
import { askNotes } from "./agent/noteRuns.ts";
import { planWeek } from "./agent/planWeek.ts";
import { proposePerks, StockPerksError } from "./agent/stockPerks.ts";
import type { TalkRequest } from "./agent/talk.ts";
import { TELL_BUDGET, tellCody } from "./agent/tellCody.ts";
import { DraftPlanError } from "./agent/tools.ts";
import { areaAssigned, choreAssigned, planAssigned } from "./assignments.ts";
import {
  AttachmentError,
  checkUnsent,
  deleteUnsent,
  readAttachment,
  saveAttachment,
} from "./attachments.ts";
import { briefForm, saveForm } from "./briefForms.ts";
import {
  anthropicWriter,
  askForBrief,
  BriefError,
  type BriefWriter,
  briefPage,
  briefsFor,
  readBrief,
  tryBrief,
} from "./briefs.ts";
import { anthropicSearcher, type TopicSearcher } from "./briefTopics.ts";
import { type Calendar, calendarFor } from "./calendar.ts";
import {
  deleteConversation,
  getConversation,
  latestConversation,
  listChat,
  listConversations,
  TITLE_MAX,
  updateConversation,
} from "./chat.ts";
import { keepMade, removeMade, toCheck } from "./check.ts";
import { closePlan } from "./closePlans.ts";
import type { Config } from "./config.ts";
import { costMonths, costReport, costRuns, monthlyLimit } from "./costs.ts";
import { addDays, daysBetween, localDate, localMidnight } from "./dates.ts";
import type { Db } from "./db.ts";
import { DocxError } from "./docx.ts";
import { timerStarted } from "./evening.ts";
import {
  FeedbackError,
  feedbackDir,
  githubIssues,
  type Issues,
  saveFeedback,
  sendWaiting,
  sentFeedback,
} from "./feedback.ts";
import { googleFor, tokenPath } from "./google.ts";
import {
  archiveStore,
  createStore,
  GroceryError,
  groceryAdd,
  groceryStore,
  grocerySync,
  renameStore,
  syncGroceries,
} from "./groceries.ts";
import {
  acceptHandoff,
  askHandoff,
  cancelHandoff,
  declineHandoff,
  giveBackHandoff,
  HandoffError,
  handoffAnswered,
  handoffAsked,
  listHandoffs,
} from "./handoffs.ts";
import { highFived } from "./highFives.ts";
import { remindLater } from "./later.ts";
import { archiveListView, createListView, listViews, updateListView } from "./listViews.ts";
import {
  archiveMeal,
  busyEvenings,
  createMeal,
  createMeals,
  dinnerWeek,
  easierTonight,
  easyTonight,
  foodsToAvoid,
  listMeals,
  MealError,
  planDinner,
  planDinners,
  setAvoid,
  updateMeal,
} from "./meals.ts";
import { addPhotos, notePhoto, noteWithPhotos, readPhoto, removePhoto } from "./notePhotos.ts";
import {
  archiveNote,
  createNote,
  keepNote,
  listNotes,
  NoteError,
  notesToday,
  ownNotes,
  updateNote,
} from "./notes.ts";
import { draftOffer } from "./offerJob.ts";
import {
  answerMove,
  getOffer,
  hideOffer,
  movedTo,
  OfferError,
  offersFor,
  settleOffer,
} from "./offers.ts";
import {
  radarPage,
  rainPage,
  townForecast,
  type WeatherSources,
  weatherNow,
  weatherPage,
  weatherSources,
} from "./outlook.ts";
import { briefMonths, briefsInMonth, searchBriefs } from "./pastBriefs.ts";
import { createPause, currentPause, endPause, PauseError, updatePause } from "./pause.ts";
import {
  archivePerk,
  buyPerk,
  createPerk,
  listPerks,
  offerPerks,
  ownedPerks,
  PerkError,
  perkBought,
  perkLibrary,
  perksOffered,
  perkUsed,
  updatePerk,
  usePerk,
} from "./perks.ts";
import { archivePlan, listPlans, planCards, savePlan, updatePlan } from "./plans.ts";
import {
  archivePlanTemplate,
  changesForTemplate,
  listPlanTemplates,
  saveAsTemplate,
  TemplateError,
  updatePlanTemplate,
  updateTemplateFromPlan,
} from "./planTemplates.ts";
import { deleteSubscription, type Notifier, notifyUser, saveSubscription } from "./push.ts";
import {
  answerQuestionnaire,
  QuestionnaireError,
  questionnaireDone,
  skipQuestionnaire,
} from "./questionnaire.ts";
import * as repo from "./repo.ts";
import { finishReset, lastReset, ResetError, resetAgenda, resetAssigned } from "./reset.ts";
import { jobStatuses } from "./scheduler.ts";
import { sessionStarted } from "./sessions.ts";
import { answerSlip, SlipError } from "./slips.ts";
import { sortNote, takeFinds } from "./sortNotes.ts";
import { finishTell, withTellUndo } from "./tell.ts";
import {
  changeForAll,
  createForAll,
  type Given,
  removeForAll,
  saveStepsForAll,
  waitForAll,
} from "./together.ts";
import {
  addToTonight,
  doInstead,
  moveRound,
  notTonight,
  setTonightMinutes,
  setUsualEvenings,
  TonightError,
  takeOffTonight,
  tonight,
} from "./tonight.ts";
import { notDone, UndoError, undo } from "./undo.ts";
import { readTown, setTown, WeatherError } from "./weather.ts";
import { addPlace, PlaceError, removePlace } from "./weatherPlaces.ts";
import { AHEAD_DAYS, WEEK_DAYS, week } from "./week.ts";

/** A phone gives up on a connection that stays quiet for about a minute. */
const WAITING_MS = 15_000;

type Env = { Variables: { user: User; actor: repo.Actor } };

const id = z.coerce.number().int().positive();
const nullableId = z.number().int().positive().nullable();
const cadence = z.enum(["daily", "weekly", "every", "once"]);
const everyDays = z.number().int().min(EVERY_DAYS_MIN).max(EVERY_DAYS_MAX).nullable();
const energy = z.enum(ENERGIES);
const text = z.string().trim().min(1).max(200);
const ymd = z.string().refine(isYmd, "Use a YYYY-MM-DD date.");

const description = z.string().trim().max(500);
const areaCreate = z.object({
  name: text,
  ownerId: nullableId,
  description: description.default(""),
});
const areaUpdate = z.object({
  name: text.optional(),
  ownerId: nullableId.optional(),
  description: description.optional(),
});
const choreCreate = z.object({
  title: text,
  areaId: nullableId,
  assigneeId: nullableId,
  // Everybody who does it, each for themselves. It wins over assigneeId.
  assigneeIds: z.array(z.number().int().positive()).max(20).optional(),
  description: z.string().trim().max(CHORE_DESCRIPTION_MAX).nullable().optional(),
  whoDoes: z.enum(WHO_DOES).optional(),
  cadence,
  // Required with cadence "every". repo.ts checks the pair, since a PATCH
  // can change one without the other.
  everyDays: everyDays.optional(),
  // Only for cadence "weekly": the day it falls on, 0 for Sunday. Null or
  // left out counts 7 days from the last time it was done.
  weekday: z.number().int().min(0).max(6).nullable().optional(),
  // YYYY-MM-DD for exact dates, MM-DD for a season. dueOn is only for a task,
  // cadence "once", where startsOn is the day it first shows. repo.ts checks
  // that they are real days and fit together, since a PATCH can send only some.
  startsOn: z.string().max(10).nullable().optional(),
  endsOn: z.string().max(10).nullable().optional(),
  seasonFrom: z.string().max(5).nullable().optional(),
  seasonTo: z.string().max(5).nullable().optional(),
  dueOn: z.string().max(10).nullable().optional(),
  flexible: z.boolean().optional(),
  // All of the chore's tags. repo.ts checks that each one exists.
  tagIds: z.array(z.number().int().positive()).max(50).optional(),
  energy: energy.optional(),
  firstStep: z.string().trim().max(100).nullable().optional(),
  typedEstimateMinutes: z.number().int().min(1).max(TYPED_MAX).nullable().optional(),
  // A task in a plan. dueOffset counts days from the event, and null means dueOn
  // is an exact date. showDays before its due day is when it shows. repo.ts
  // works out both days and checks their range.
  planId: nullableId.optional(),
  dueOffset: z.number().int().nullable().optional(),
  showDays: z.number().int().nullable().optional(),
});
const choreUpdate = choreCreate.partial().extend({
  // With a new due day: move every task that waits for this one by as many days.
  moveWaiting: z.boolean().optional(),
});
const oneOf = <T extends string>(...words: T[]) =>
  z.union([z.enum(words as [T, ...T[]]), z.number().int().positive()]);
const viewFilters = z
  .object({
    who: oneOf("everyone", "mine", "nobody"),
    area: oneOf("all", "none"),
    tag: oneOf("all", "none"),
    plan: oneOf("all", "none"),
    kind: z.enum(LIST_KINDS),
    made: z.enum(LIST_MADE),
    show: z.enum(LIST_SHOWS),
    energy: z.enum(LIST_ENERGIES),
    sort: z.enum(LIST_SORTS),
  })
  .partial();
const viewName = z.string().trim().min(1).max(VIEW_NAME_MAX);
const viewCreate = z.object({ name: viewName, filters: viewFilters, forAll: z.boolean() });
const viewUpdate = z.object({ name: viewName, filters: viewFilters }).partial();
const waitAdd = z.object({ waitsForId: z.number().int().positive() });
const planCreate = z.object({
  title: text,
  kind: z.enum(PLAN_KINDS),
  // YYYY-MM-DD. plans.ts checks that they are real days in order.
  eventOn: z.string().max(10),
  endsOn: z.string().max(10).nullable().optional(),
});
const planUpdate = planCreate.partial();
/** A new plan with its tasks, after someone looked the draft over. */
const planSave = planCreate.extend({
  tasks: z
    .array(
      choreCreate.pick({ title: true, typedEstimateMinutes: true, tagIds: true }).extend({
        assigneeId: nullableId.default(null),
        // Days from the event, or null with an exact dueOn. plans.ts checks them.
        dueOffset: z.number().int().nullable(),
        dueOn: z.string().max(10).nullable().default(null),
        showDays: z.number().int().optional(),
        steps: z.array(z.string().trim().max(MAX_STEP_LENGTH)).max(MAX_STEPS).default([]),
        // Where in `tasks` the ones it waits for are.
        waitsFor: z.array(z.number().int().min(0)).max(MAX_NEW_PLAN_TASKS).default([]),
      }),
    )
    .max(MAX_NEW_PLAN_TASKS)
    .default([]),
  /** The person is saving a draft Cody wrote, so history records it as Cody's. */
  fromCody: z.boolean().default(false),
  /** The template the draft started from. */
  templateId: nullableId.default(null),
  /** Cody's offer it came from, and the day the calendar had then. It settles the offer. */
  offer: z.object({ id: z.number().int().positive(), eventOn: ymd }).optional(),
});
/** Every field a reset can change, with a value for each. repo.ts checks that they fit. */
const resetFields = z.object({
  title: text,
  areaId: nullableId,
  assigneeId: nullableId,
  cadence,
  everyDays,
  weekday: z.number().int().min(0).max(6).nullable(),
  flexible: z.boolean(),
  startsOn: z.string().max(10).nullable(),
  endsOn: z.string().max(10).nullable(),
  seasonFrom: z.string().max(5).nullable(),
  seasonTo: z.string().max(5).nullable(),
  dueOn: z.string().max(10).nullable(),
});
/** One step of a long talk, for a session that asks at most `questions` in `rounds`. */
const talkStep = (questions: number, rounds: number) =>
  z.object({
    talk: z.string().trim().min(1).max(TALK_MAX),
    answers: z
      .array(
        z.object({
          question: z.string().trim().min(1).max(400),
          answer: z.string().trim().max(TALK_ANSWER_MAX).nullable(),
        }),
      )
      .max(questions)
      .default([]),
    round: z.number().int().min(0).max(rounds),
    model: z.enum(CHAT_MODEL_IDS).optional(),
    effort: z.preprocess(currentEffort, z.enum(CHAT_EFFORT_IDS).optional()),
  });
const resetStep = talkStep(MAX_QUESTIONS + MAX_FOLLOW_UPS, MAX_ROUNDS);
const tellStep = talkStep(TELL_QUESTIONS, TELL_ROUNDS);
const choreId = z.number().int().positive();
const ingredient = z.object({
  name: z.string().trim().min(1).max(ITEM_MAX),
  amount: z.string().trim().max(AMOUNT_MAX),
});
const mealFields = z.object({
  name: z.string().trim().min(1).max(MEAL_NAME_MAX),
  ingredients: z.array(ingredient).max(INGREDIENTS_MAX),
  minutes: z.number().int().min(1).max(600).nullable(),
  effort: z.enum(EFFORTS),
  link: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .refine((link) => !link || realLink(link) !== null, "That link isn't a web address."),
  careful: z.string().trim().max(300).nullable(),
});
const mealId = z.number().int().positive();
const dinnerPick = z.union([
  z.object({ kind: z.literal("meal"), mealId }),
  z.object({ kind: z.enum(["leftovers", "takeout"]) }),
]);
const approvedDinner = z.object({
  day: ymd,
  mealId: mealId.nullable(),
  meal: mealFields.optional(),
});
const resetFinish = z.object({
  session: z.string().min(16).max(64),
  summary: z.string().trim().max(SUMMARY_MAX),
  changes: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("add"), to: resetFields, planId: nullableId }),
        z.object({ kind: z.literal("change"), choreId, from: resetFields, to: resetFields }),
        z.object({ kind: z.literal("round"), choreId, fromId: nullableId, toId: choreId }),
        z.object({ kind: z.literal("drop"), choreId }),
        z.object({
          kind: z.literal("plan"),
          plan: planSave.omit({ fromCody: true, templateId: true, offer: true }),
        }),
        approvedDinner.extend({ kind: z.literal("dinner") }),
      ]),
    )
    .max(MAX_CHANGES),
});
/** The tasks to keep when a plan closes. Every other task that is left goes. */
const planClose = z.object({ keep: z.array(z.number().int().positive()).max(400).default([]) });
const planMoved = z.object({ eventOn: ymd, move: z.boolean() });
/** A whole template, as its form sends it. */
const templateUpdate = z.object({
  // Left out, it keeps its name.
  title: text.optional(),
  kind: z.enum(PLAN_KINDS),
  tasks: z
    .array(
      z.object({
        title: text,
        dueOffset: z.number().int(),
        fromEnd: z.boolean(),
        showDays: z.number().int(),
        estimateMinutes: z.number().int().min(1).max(TYPED_MAX).nullable(),
        steps: z.array(z.string().trim().max(MAX_STEP_LENGTH)).max(MAX_STEPS),
        tagIds: z.array(z.number().int().positive()).max(50),
        waitsFor: z.array(z.number().int().min(0)).max(200),
      }),
    )
    .min(1)
    .max(200),
});
const templateFromPlan = z.object({ title: text });
/** The changes a person unticked, by key. */
const templateFromPlanUpdate = z.object({ leaveOut: z.array(z.string()).max(400).default([]) });
const planDraft = z.object({ text: z.string().trim().min(1).max(2000) });
const tagCreate = z.object({
  name: z.string().trim().min(1).max(TAG_NAME_MAX),
  color: z.enum(TAG_COLORS.map((c) => c.value)),
  points: z.number().int().min(0).max(TAG_POINTS_MAX),
  goesFirst: z.boolean(),
});
const tagUpdate = tagCreate.partial();
const noteMarks = {
  shared: z.boolean().optional(),
  label: z.enum(NOTE_LABEL_IDS).nullable().optional(),
  pinned: z.boolean().optional(),
  choreId: id.nullable().optional(),
  // A day, or "surprise" for one that Cody picks.
  backOn: z
    .union([ymd, z.literal("surprise")])
    .nullable()
    .optional(),
};
const noteCreate = z.object({
  title: text,
  body: z.string().max(20_000),
  aboutUserId: nullableId,
  sensitive: z.boolean(),
});
/** A person's own note. Without a title it is named after its first line. */
const ownNote = z
  .object({
    own: z.literal(true),
    title: z.string().trim().max(200).optional(),
    body: z.string().trim().max(NOTE_BODY_LIMIT),
    sensitive: z.boolean().optional(),
    leftOff: z.boolean().optional(),
    /** Pictures uploaded with POST /chat/attachments. */
    pictureIds: z.array(id).max(NOTE_PHOTOS_MAX).default([]),
    ...noteMarks,
  })
  .refine((n) => n.body !== "" || n.pictureIds.length > 0, { message: "The note is empty." });
const noteSort = z.object({ asked: z.boolean() });
const noteQuestion = z.object({
  question: z.string().trim().min(3).max(500),
  includeSensitive: z.boolean().default(false),
});
const findText = z.string().trim().min(1);
const noteTake = z.object({
  take: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({
          kind: z.literal("task"),
          text: findText.max(200),
          dueOn: ymd.nullable(),
          minutes: z.number().int().min(1).max(TYPED_MAX).nullable(),
          private: z.boolean(),
        }),
        z.object({
          kind: z.literal("grocery"),
          text: findText.max(ITEM_MAX),
          amount: z.string().trim().max(AMOUNT_MAX).nullable(),
          private: z.boolean(),
        }),
        z.object({
          kind: z.literal("note"),
          text: findText.max(NOTE_BODY_LIMIT),
          label: z.enum(NOTE_LABEL_IDS).nullable(),
          private: z.boolean(),
        }),
      ]),
    )
    .max(FINDS_MAX),
});
const notePictures = z.object({ pictureIds: z.array(id).min(1).max(NOTE_PHOTOS_MAX) });
const noteKeep = z.object({ ids: z.array(id).max(500) });
const noteUpdate = noteCreate.partial().extend({ ...noteMarks, forReset: z.boolean().optional() });
const questionnaireAnswers = z.object({
  answers: z.record(z.string().max(40), z.string().max(ANSWER_MAX)),
});
const perkCreate = z.object({ title: text, price: z.number().int().min(1).max(10_000) });
const costRange = z
  .object({ from: ymd, to: ymd })
  .refine(({ from, to }) => from <= to && daysBetween(from, to) < MAX_COST_DAYS, {
    message: `Ask for 1 to ${MAX_COST_DAYS} days.`,
  });
const runsQuery = z.object({
  kind: z.string().max(40).optional(),
  model: z.string().max(80).optional(),
  end: z.enum(RUN_ENDS).optional(),
  sort: z.enum(RUN_SORTS).default("when"),
  dir: z.enum(["asc", "desc"]).default("desc"),
  limit: z.coerce.number().int().min(1).max(RUNS_MAX).default(RUNS_PAGE),
});

const perkSpan = z.enum(PERK_SPANS);
const perkSuggest = z.object({ span: perkSpan, ideas: z.string().trim().max(1000).default("") });
const perkOffers = z.object({
  span: perkSpan,
  items: z
    .array(perkCreate.extend({ perkId: z.number().int().positive().nullable() }))
    .min(1, "Nothing to put on sale.")
    .max(10),
  /** The person is confirming perks Cody proposed, so history records them as Cody's. */
  fromCody: z.boolean().optional(),
});
const pushSubscription = z.object({
  endpoint: z.url().max(2000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
/**
 * Where the device that asks is. It comes in the body, so it is in no address and no log, and
 * nothing here may write it down (docs/DECISIONS.md, 2026-12-25).
 */
const deviceAt = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    age: z.number().min(0),
  })
  .transform((d) => ({ ...d, latitude: rounded(d.latitude), longitude: rounded(d.longitude) }));
const chatMessage = z.object({
  /** May be empty when files are attached. */
  text: z.string().trim().max(4000),
  /** The page the person is looking at, such as "/chores". */
  page: z.string().max(100).nullable().optional(),
  /** The note they have open, so "this note" means that one. */
  noteId: z.number().int().positive().nullable().optional(),
  /** The open chat. Null or missing starts a new one. */
  conversationId: z.number().int().positive().nullable().optional(),
  /** The model and thinking level for this message. Missing falls back to the chat's, then Settings. */
  model: z.enum(CHAT_MODEL_IDS).optional(),
  effort: z.preprocess(currentEffort, z.enum(CHAT_EFFORT_IDS).optional()),
  /** Files uploaded with POST /chat/attachments, to send with this message. */
  attachmentIds: z.array(z.number().int().positive()).max(ATTACHMENTS_PER_MESSAGE).default([]),
  /** Where this device is, when it has its own weather. For this one answer. It is never saved. */
  device: deviceAt.optional(),
});
const chatChanges = z.object({
  ids: z.array(z.uuid()).min(1).max(100),
  conversationId: z.number().int().positive(),
  yes: z.boolean(),
});
const uploadName = z.object({ name: z.string().min(1).max(500) });
const chatUpdate = z
  .object({
    title: z.string().trim().min(1).max(TITLE_MAX).nullable().optional(),
    pinned: z.boolean().optional(),
  })
  .refine((v) => v.title !== undefined || v.pinned !== undefined, "Nothing to change.");
const chatSearch = z.object({ q: z.string().max(200).default("") });
/** A notification sent back by the service worker's "Later" button. */
const laterRequest = z.object({
  title: z.string().min(1).max(200),
  body: z.string().max(1000),
  tag: z.string().max(200).optional(),
});
const historyQuery = z.object({
  who: z.coerce.number().int().positive().optional(),
  source: z.enum(["app", "cody", "system"]).optional(),
  what: z.enum(Object.keys(HISTORY_GROUPS) as [keyof typeof HISTORY_GROUPS]).optional(),
  when: z.enum(["today", "week", "month", "all"]).optional(),
  order: z.enum(["newest", "oldest"]).optional(),
  q: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(HISTORY_MAX).optional(),
  // One chore or one area, for its details page. Both or neither.
  entity: z.enum(["chore", "area", "plan"]).optional(),
  entityId: z.coerce.number().int().positive().optional(),
});
/** Everything one talk made, as the person saw it. */
const tellFinish = z.object({
  session: z.string().min(16).max(64),
  areas: z
    .array(z.object({ name: text, ownerId: nullableId, description }))
    .max(TELL_MAX.areas)
    .default([]),
  chores: z
    .array(resetFields.extend({ newArea: text.nullable(), guessed: z.array(z.enum(GUESSES)) }))
    .max(TELL_MAX.chores)
    .default([]),
  plans: z
    .array(planSave.omit({ fromCody: true, templateId: true, offer: true }))
    .max(TELL_MAX.plans)
    .default([]),
  notes: z
    .array(noteCreate.extend({ body: z.string().max(NOTE_BODY_MAX) }))
    .max(TELL_MAX.notes)
    .default([]),
  groceries: z.array(groceryAdd).max(TELL_MAX.groceries).default([]),
});
const minutesTonight = z.number().int().min(EVENING_MIN).max(EVENING_MAX);
const eveningMinutes = z.object({ minutes: minutesTonight });
/** Sunday first. */
const roundDay = z.object({ day: ymd });
const pauseBody = z.object({
  startsOn: ymd,
  endsOn: ymd,
  onlyMe: z.boolean(),
  carryOn: z.array(z.number().int().positive()).max(1000),
  planId: z.number().int().positive().nullable(),
});
const slipAnswer = z.object({
  answer: z.enum(SLIP_ANSWERS),
  dueOn: ymd.optional(),
  toId: z.number().int().positive().optional(),
});
const usualWeek = z.object({ usual: z.array(minutesTonight).length(7) });
const checkItem = z.object({ kind: z.enum(MADE_KINDS), id: z.number().int().positive() });
const checkKeep = z.object({ items: z.array(checkItem).min(1).max(500) });
const breakDown = z.object({
  detail: z.enum(STEP_DETAILS),
  // What the person wants Cody to know, such as "I only have 10 minutes".
  hint: z.string().trim().max(500).optional(),
});
const stepsSave = z.object({
  steps: z.array(z.string().trim().max(MAX_STEP_LENGTH)).max(MAX_STEPS),
  /** The person is accepting steps Cody proposed, so history records them as Cody's. */
  fromCody: z.boolean().optional(),
});
const stepTick = z.object({ done: z.boolean() });
const handoffAsk = z.object({ toId: z.number().int().positive() });
const townSearch = z.object({ text: z.string().trim().min(2).max(80) });
const feedbackPlace = z.object({
  page: z
    .string()
    .trim()
    .max(60)
    .regex(/^[\w ,'-]+$/),
  theme: z.enum(THEMES.map((t) => t.label)),
  screen: z.enum(["phone", "computer"]),
});
/** Uploads from POST /chat/attachments, of the person who asks. */
const pictureIds = z.array(z.number().int().positive()).max(ATTACHMENTS_PER_MESSAGE).default([]);
const feedbackWords = z.object({
  attachmentIds: pictureIds,
  words: z.string().trim().min(3).max(WORDS_MAX),
  place: feedbackPlace,
});
const feedbackItems = z.object({
  attachmentIds: pictureIds,
  items: z
    .array(
      z.object({
        kind: z.enum(FEEDBACK_KINDS),
        area: z.enum(FEEDBACK_AREAS).nullable(),
        title: z.string().trim().min(1).max(FEEDBACK_TITLE_MAX),
        body: z.string().trim().max(BODY_MAX),
        sameAs: z.number().int().positive().nullable(),
      }),
    )
    .min(1)
    .max(ITEMS_MAX),
  place: feedbackPlace,
});
const townChoice = z
  .object({
    name: z.string().trim().min(1).max(80),
    region: z.string().trim().max(80).nullable(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  })
  .nullable();
const forDevice = z.object({ device: deviceAt });
const placeSearch = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("mountain"), text: z.string().trim().min(2).max(80) }),
  z.object({ kind: z.literal("water"), text: z.string().trim().max(80) }),
]);
const isZone = (name: string) => {
  try {
    return Boolean(new Intl.DateTimeFormat("en-US", { timeZone: name }));
  } catch {
    return false;
  }
};
const placeChoice = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("mountain"),
    name: z.string().trim().min(1).max(80),
    region: z.string().trim().max(120).nullable(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    elevation: z.number().int().min(-2000).max(30_000).nullable(),
    zone: z.string().max(60).refine(isZone),
  }),
  // The rest of a tide station comes from NOAA's own list.
  z.object({ kind: z.literal("water"), station: z.string().regex(/^[A-Za-z0-9]{1,12}$/) }),
]);
const settingUpdate = z.object({
  scope: z.enum(["family", "mine"]),
  value: z.union([z.string().max(50), z.boolean(), z.number(), z.null()]),
});

/**
 * Who is asking.
 *
 * `tailscale serve` adds the `Tailscale-User-Login` header to every request it
 * forwards. The server listens on 127.0.0.1 only, so nothing else can reach it
 * to forge the header. Logins are matched to people in the users table.
 */
function identify(
  db: Db,
  config: Config,
  header: (name: string) => string | undefined,
): User | null {
  if (config.dev) {
    const devId = Number(header("x-cody-dev-user"));
    if (devId) return repo.getUser(db, devId);
  }
  const login = header("tailscale-user-login");
  if (login) return repo.getUserByLogin(db, login);
  if (config.dev) return repo.listUsers(db)[0] ?? null;
  return null;
}

/** The app icon of whoever is asking. Somebody Cody doesn't know gets the default. */
export function appIconOf(db: Db, config: Config, header: (name: string) => string | undefined) {
  const user = identify(db, config, header);
  if (!user) return DEFAULT_ICON;
  return iconFor(repo.resolveSettings(db, user.id).find((s) => s.key === "appIcon")?.effective);
}

export function createApp(
  db: Db,
  config: Config,
  notifier: Notifier,
  calendar: Calendar = calendarFor(
    googleFor(config.googleClient, tokenPath(config.dataDir)),
    config.timezone,
  ),
  /** The Agent SDK's query. Tests pass a fake, so CI never calls the API. */
  queryFn?: QueryFn,
  /** Writes briefs. Tests pass a fake. Null turns briefs off. */
  briefWriter: BriefWriter | null = config.anthropicApiKey
    ? anthropicWriter(config.anthropicApiKey, config.briefModel)
    : null,
  /** Asks for the weather. Tests pass a fake. */
  weather: WeatherSources = weatherSources(),
  /** Looks up a brief's topics on the web. Tests pass a fake. */
  topicSearcher: TopicSearcher | null = config.anthropicApiKey
    ? anthropicSearcher(config.anthropicApiKey)
    : null,
  /** Where feedback goes. Tests pass a fake, so CI never writes to GitHub. */
  issues: Issues | null = config.github ? githubIssues(config.github) : null,
): Hono<Env> {
  const app = new Hono<Env>().basePath("/api");
  const tz = config.timezone;
  // Notifications go out after the change is saved and never fail the request.
  const later = (work: Promise<unknown>) => {
    work.catch((error) => console.error("Notification failed:", error));
  };

  app.onError((error, c) => {
    if (error instanceof NeverStoreError) return c.json({ error: error.message }, 422);
    if (error instanceof repo.NotFoundError) return c.json({ error: error.message }, 404);
    if (error instanceof UndoError) return c.json({ error: error.message }, 409);
    // Not 503: the frontend reads 502 to 504 as "Cody's server is down".
    if (error instanceof StockPerksError) return c.json({ error: error.message }, 424);
    if (error instanceof NoteError) return c.json({ error: error.message }, 403);
    if (error instanceof FeedbackError) return c.json({ error: error.message }, 422);
    if (error instanceof DinnersError) return c.json({ error: error.message }, 424);
    if (error instanceof MealError) return c.json({ error: error.message }, 409);
    if (error instanceof DraftPlanError) return c.json({ error: error.message }, 424);
    if (error instanceof PlaceError) return c.json({ error: error.message }, 409);
    if (error instanceof WeatherError) return c.json({ error: error.message }, 424);
    if (error instanceof BreakDownError) return c.json({ error: error.message }, 424);
    if (error instanceof BriefError) return c.json({ error: error.message }, error.status);
    if (error instanceof repo.SessionError) return c.json({ error: error.message }, 409);
    if (error instanceof repo.TakeError) return c.json({ error: error.message }, 409);
    if (error instanceof TemplateError) return c.json({ error: error.message }, 409);
    if (error instanceof repo.AreaError) return c.json({ error: error.message }, 409);
    if (error instanceof repo.TagError) return c.json({ error: error.message }, 409);
    if (error instanceof repo.PlanError) return c.json({ error: error.message }, 409);
    if (error instanceof repo.WaitError) return c.json({ error: error.message }, 409);
    if (error instanceof OfferError) return c.json({ error: error.message }, 409);
    if (error instanceof ResetError) return c.json({ error: error.message }, 409);
    if (error instanceof repo.HighFiveError) return c.json({ error: error.message }, 409);
    if (error instanceof PerkError) return c.json({ error: error.message }, 409);
    if (error instanceof HandoffError) return c.json({ error: error.message }, 409);
    if (error instanceof PauseError) return c.json({ error: error.message }, 409);
    if (error instanceof GroceryError) return c.json({ error: error.message }, 409);
    if (error instanceof TonightError) return c.json({ error: error.message }, 409);
    if (error instanceof SlipError) return c.json({ error: error.message }, 409);
    if (error instanceof QuestionnaireError) return c.json({ error: error.message }, 409);
    if (error instanceof AttachmentError || error instanceof DocxError) {
      return c.json({ error: error.message }, 422);
    }
    if (error instanceof z.ZodError || error instanceof TypeError) {
      return c.json(
        { error: "That request didn't make sense to Cody.", detail: error.message },
        400,
      );
    }
    console.error(error);
    return c.json({ error: "Something went wrong on Cody's side." }, 500);
  });

  // No identity needed: the frontend polls this to show the offline banner. The timezone is
  // for the pictures, which change at the family's midnight.
  app.get("/health", (c) => c.json({ ok: true, dev: config.dev, timezone: config.timezone }));

  app.use("*", async (c, next) => {
    const user = identify(db, config, (name) => c.req.header(name));
    if (!user) {
      return c.json(
        { error: "Cody doesn't know who you are. Ask to be added with your Tailscale login." },
        401,
      );
    }
    c.set("user", user);
    const actor: repo.Actor = { userId: user.id, via: "app" };
    c.set("actor", actor);
    await next();
    // So any page can offer an undo at once, without asking History for the line.
    const undoId = repo.undoFor(db, actor);
    if (undoId !== null) c.res.headers.set(UNDO_HEADER, String(undoId));
  });

  app.get("/me", (c) => {
    const body: Me = { ...c.var.user, showsPoints: repo.showsPoints(db, c.var.user.id) };
    return c.json(body);
  });
  app.get("/me/done", (c) => c.json(repo.doneTotals(db, c.var.user.id, tz)));
  app.get("/me/high-fives", (c) =>
    c.json({ thisWeek: repo.highFivesThisWeek(db, c.var.user.id, tz) }),
  );
  app.get("/users", (c) => c.json(repo.listUsers(db)));
  app.get("/summary", (c) => {
    const body: Summary = {
      ...repo.summary(db, c.var.user, tz),
      plans: planCards(db, c.var.user, tz),
    };
    return c.json(body);
  });
  app.get("/points", (c) => c.json(repo.points(db, c.var.user.id)));
  app.get("/history", (c) => {
    const q = historyQuery.parse(c.req.query());
    const days = q.when ? WHEN_DAYS[q.when] : null;
    const filter: repo.HistoryFilter = {
      ...(q.who !== undefined ? { actorId: q.who } : {}),
      ...(q.source !== undefined ? { via: q.source } : {}),
      ...(q.what !== undefined ? { entities: HISTORY_GROUPS[q.what].entities } : {}),
      ...(days !== null
        ? { since: localMidnight(addDays(localDate(new Date(), tz), 1 - days), tz) }
        : {}),
      ...(q.q !== undefined ? { search: q.q } : {}),
      ...(q.order !== undefined ? { order: q.order } : {}),
      ...(q.entity !== undefined && q.entityId !== undefined
        ? { thing: { entity: q.entity, id: q.entityId } }
        : {}),
    };
    return c.json(
      withTellUndo(db, tz, repo.listHistory(db, q.limit ?? 200, c.var.user.id, filter)),
    );
  });
  app.post("/history/:id/undo", (c) => {
    undo(db, c.var.actor, tz, id.parse(c.req.param("id")));
    return c.json(withTellUndo(db, tz, repo.listHistory(db, 200, c.var.user.id)));
  });
  // One high five per person per completion. A second one changes nothing.
  app.post("/completions/:id/high-five", (c) => {
    const result = repo.highFive(db, c.var.actor, id.parse(c.req.param("id")));
    if (!result.created) return c.json(result.highFive, 200);
    later(highFived(db, notifier, result.highFive, result.doerId, result.choreTitle));
    return c.json(result.highFive, 201);
  });

  app.get("/areas", (c) => c.json(repo.listAreasWithHealth(db, tz)));
  app.post("/areas", async (c) => {
    const body = areaCreate.parse(await c.req.json());
    return c.json(repo.createArea(db, c.var.actor, body), 201);
  });
  app.patch("/areas/:id", async (c) => {
    const body = areaUpdate.parse(await c.req.json());
    const areaId = id.parse(c.req.param("id"));
    const before = repo.listAreas(db).find((a) => a.id === areaId);
    const after = repo.updateArea(db, c.var.actor, areaId, body);
    if (before) later(areaAssigned(db, notifier, c.var.actor, before, after));
    return c.json(after);
  });

  // Tags (issue 199). A chore's own tags change through PATCH /chores/:id.
  app.get("/tags", (c) => c.json(repo.listTags(db)));
  app.post("/tags", async (c) =>
    c.json(repo.createTag(db, c.var.actor, tagCreate.parse(await c.req.json())), 201),
  );
  app.patch("/tags/:id", async (c) => {
    const body = tagUpdate.parse(await c.req.json());
    return c.json(repo.updateTag(db, c.var.actor, id.parse(c.req.param("id")), body));
  });
  app.delete("/tags/:id", (c) => {
    repo.archiveTag(db, c.var.actor, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });

  // The grocery list. A phone sends its changes here, and an open one asks every few seconds
  // what is new. The changes may be hours old.
  app.post("/groceries/sync", async (c) =>
    c.json(syncGroceries(db, c.var.actor, tz, grocerySync.parse(await c.req.json()))),
  );
  app.post("/groceries/stores", async (c) =>
    c.json(createStore(db, c.var.actor, groceryStore.parse(await c.req.json())), 201),
  );
  app.patch("/groceries/stores/:id", async (c) => {
    const { name } = groceryStore.parse(await c.req.json());
    return c.json(renameStore(db, c.var.actor, id.parse(c.req.param("id")), name));
  });
  app.delete("/groceries/stores/:id", (c) => {
    archiveStore(db, c.var.actor, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });

  // Dinners. Suggesting and filling in run Cody and save nothing. A person approves first.
  const dinnerDeps = (): ChatDeps => ({
    db,
    config,
    notifier,
    calendar,
    ...(queryFn ? { queryFn } : {}),
  });
  /** What came out of an answer of Cody's is Cody's in the history, approved by a person. */
  const byCody = (user: User): repo.Actor => ({ userId: user.id, via: "cody" });
  app.get("/meals", (c) => {
    const week = dinnerWeek(db, tz);
    const body: MealsState = {
      ...week,
      meals: listMeals(db, week.today),
      avoid: foodsToAvoid(db),
      enabled: config.anthropicApiKey !== null,
    };
    return c.json(body);
  });
  app.post("/meals", async (c) =>
    c.json(createMeal(db, c.var.actor, mealFields.parse(await c.req.json())), 201),
  );
  app.post("/meals/several", async (c) => {
    const { meals } = z
      .object({ meals: z.array(mealFields).min(1).max(40) })
      .parse(await c.req.json());
    return c.json(createMeals(db, byCody(c.var.user), tz, meals), 201);
  });
  app.post("/meals/fill-in", async (c) => {
    const { said } = z
      .object({ said: z.string().trim().min(1).max(MEALS_SAID_MAX) })
      .parse(await c.req.json());
    return c.json({ meals: await fillInMeals(dinnerDeps(), c.var.user, said) });
  });
  app.put("/meals/avoid", async (c) => {
    const { avoid } = z.object({ avoid: z.string().max(AVOID_MAX) }).parse(await c.req.json());
    return c.json({ avoid: setAvoid(db, c.var.actor, avoid) });
  });
  app.patch("/meals/:id", async (c) => {
    const body = mealFields.partial().parse(await c.req.json());
    return c.json(updateMeal(db, c.var.actor, id.parse(c.req.param("id")), body));
  });
  app.delete("/meals/:id", (c) => {
    archiveMeal(db, c.var.actor, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });
  app.get("/dinners", (c) => c.json(dinnerWeek(db, tz)));
  app.get("/dinners/easy", (c) => c.json(easyTonight(db, tz)));
  app.post("/dinners/tonight", async (c) => {
    const pick = dinnerPick.parse(await c.req.json());
    const busy = await busyEvenings(calendar, tz);
    return c.json(easierTonight(db, c.var.actor, tz, pick, busy));
  });
  app.post("/dinners/suggest", async (c) => {
    const { asked } = z
      .object({ asked: z.string().trim().max(500).default("") })
      .parse(await c.req.json());
    return c.json(await suggestDinners(dinnerDeps(), c.var.user, asked));
  });
  app.post("/dinners", async (c) => {
    const { dinners } = z
      .object({ dinners: z.array(approvedDinner).min(1).max(7) })
      .parse(await c.req.json());
    return c.json(planDinners(db, byCody(c.var.user), tz, dinners), 201);
  });
  app.put("/dinners/:day", async (c) => {
    const { pick } = z.object({ pick: dinnerPick.nullable() }).parse(await c.req.json());
    planDinner(db, c.var.actor, tz, ymd.parse(c.req.param("day")), pick);
    return c.body(null, 204);
  });

  // The views people save on the list.
  app.get("/pause", (c) => c.json(currentPause(db, tz)));
  app.post("/pause", async (c) =>
    c.json(createPause(db, c.var.actor, tz, pauseBody.parse(await c.req.json())), 201),
  );
  app.put("/pause/:id", async (c) => {
    const body = pauseBody.parse(await c.req.json());
    return c.json(updatePause(db, c.var.actor, tz, id.parse(c.req.param("id")), body));
  });
  app.delete("/pause/:id", (c) => {
    endPause(db, c.var.actor, tz, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });
  app.get("/views", (c) => c.json(listViews(db, c.var.user.id)));
  app.post("/views", async (c) =>
    c.json(createListView(db, c.var.actor, viewCreate.parse(await c.req.json())), 201),
  );
  app.patch("/views/:id", async (c) => {
    const body = viewUpdate.parse(await c.req.json());
    return c.json(updateListView(db, c.var.actor, id.parse(c.req.param("id")), body));
  });
  app.delete("/views/:id", (c) => {
    archiveListView(db, c.var.actor, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });

  const tellGiven = (actor: repo.Actor, given: readonly Given[]) => {
    for (const { before, after } of given) later(choreAssigned(db, notifier, actor, before, after));
  };
  app.get("/chores", (c) => c.json(repo.listChores(db, tz, c.var.user.id)));
  app.post("/chores", async (c) => {
    const body = choreCreate.parse(await c.req.json());
    const { chore, given } = createForAll(db, c.var.actor, tz, body);
    tellGiven(c.var.actor, given);
    return c.json(chore, 201);
  });
  app.patch("/chores/:id", async (c) => {
    const { moveWaiting, ...body } = choreUpdate.parse(await c.req.json());
    const choreId = id.parse(c.req.param("id"));
    const { chore, given } = changeForAll(db, c.var.actor, tz, choreId, body, {
      moveWaiting: moveWaiting === true,
    });
    tellGiven(c.var.actor, given);
    return c.json(chore);
  });
  // What has to finish before this can start (issue 200).
  app.post("/chores/:id/waits", async (c) => {
    const { waitsForId } = waitAdd.parse(await c.req.json());
    const choreId = id.parse(c.req.param("id"));
    return c.json(waitForAll(db, c.var.actor, tz, choreId, waitsForId, true), 201);
  });
  app.delete("/chores/:id/waits/:waitsForId", (c) => {
    const choreId = id.parse(c.req.param("id"));
    const waitsForId = id.parse(c.req.param("waitsForId"));
    return c.json(waitForAll(db, c.var.actor, tz, choreId, waitsForId, false));
  });
  // Break it down (issue 90). Proposing saves nothing. Only the person's save writes.
  app.post("/chores/:id/breakdown", async (c) => {
    const { detail, hint } = breakDown.parse(await c.req.json());
    const deps = { db, config, notifier, calendar, weather, ...(queryFn ? { queryFn } : {}) };
    const choreId = id.parse(c.req.param("id"));
    const steps = await proposeSteps(deps, c.var.user, choreId, detail, hint ?? "");
    return c.json({ steps });
  });
  app.put("/chores/:id/steps", async (c) => {
    const body = stepsSave.parse(await c.req.json());
    const actor: repo.Actor = body.fromCody ? { userId: c.var.user.id, via: "cody" } : c.var.actor;
    return c.json(saveStepsForAll(db, actor, tz, id.parse(c.req.param("id")), body.steps));
  });
  app.patch("/chores/:id/steps/:stepId", async (c) => {
    const { done } = stepTick.parse(await c.req.json());
    const choreId = id.parse(c.req.param("id"));
    const stepId = id.parse(c.req.param("stepId"));
    return c.json(repo.tickChoreStep(db, c.var.actor, tz, choreId, stepId, done));
  });
  app.post("/chores/:id/done", (c) => {
    const choreId = id.parse(c.req.param("id"));
    // Done closes the person's open session on this chore. A new best is
    // announced here and nowhere else, so it shows once.
    const open = repo.openSessionFor(db, c.var.user.id);
    const chore = repo.completeChore(db, c.var.actor, tz, choreId);
    const finished = open?.choreId === choreId ? repo.getSession(db, open.id) : null;
    const done: ChoreDone = {
      ...chore,
      pointsEarned: repo.showsPoints(db, c.var.user.id) ? chore.pointsEarned : 0,
      newBestMs: finished
        ? newBest(repo.listDoneSessions(db, { userId: c.var.user.id, choreId }), finished)
        : null,
    };
    return c.json(done);
  });
  // "Not done after all", for a chore somebody did today.
  app.delete("/chores/:id/done", (c) => {
    notDone(db, c.var.actor, tz, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });
  // This round on another day.
  app.put("/chores/:id/day", async (c) => {
    const { day } = roundDay.parse(await c.req.json());
    const choreId = id.parse(c.req.param("id"));
    moveRound(db, c.var.actor, tz, c.var.user.id, choreId, day);
    return c.json(repo.getChore(db, choreId, tz, c.var.user.id));
  });
  app.post("/chores/:id/start", async (c) => {
    const { joinSessionId } = z
      .object({ joinSessionId: id.nullable().optional() })
      .parse(await c.req.json().catch(() => ({})));
    const before = repo.openSessionFor(db, c.var.user.id);
    const session = repo.startSession(db, c.var.actor, tz, id.parse(c.req.param("id")), {
      joinSessionId: joinSessionId ?? null,
    });
    // Starting the chore you're already on changes nothing, so tells nobody.
    if (session.id !== before?.id) later(sessionStarted(db, notifier, session));
    return c.json(session, 201);
  });
  // "I'll take it" on a task nobody owns (issue 198). The nudge's button posts here too.
  app.post("/chores/:id/take", (c) =>
    c.json(repo.takeTask(db, c.var.actor, tz, id.parse(c.req.param("id")))),
  );
  // "Later" on a chore notification: the same push again in an hour.
  app.post("/chores/:id/later", async (c) => {
    const body = laterRequest.parse(await c.req.json());
    remindLater(db, notifier, c.var.user.id, id.parse(c.req.param("id")), body);
    return c.body(null, 204);
  });
  app.delete("/chores/:id", (c) => {
    removeForAll(db, c.var.actor, tz, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });

  // Plans (issue 201). A plan's tasks come from /chores, and change there too.
  app.get("/plans", (c) => c.json(listPlans(db)));
  app.post("/plans", async (c) => {
    const { fromCody, offer, ...body } = planSave.parse(await c.req.json());
    const actor: repo.Actor = fromCody
      ? { userId: c.var.user.id, via: "cody", from: "plan" }
      : c.var.actor;
    const { plan, tasks } = repo.inBatch(db, () => {
      const saved = savePlan(db, actor, tz, body);
      if (offer) settleOffer(db, actor, offer, saved.plan);
      return saved;
    });
    later(planAssigned(db, notifier, actor, plan, tasks));
    return c.json(plan, 201);
  });
  // Cody drafts a plan (issue 202). It saves nothing. POST /plans does, once
  // someone has looked it over.
  app.get("/plans/draft", (c) => c.json({ enabled: config.anthropicApiKey !== null }));
  app.post("/plans/draft", async (c) => {
    const body = planDraft.parse(await c.req.json());
    const deps = { db, config, calendar, ...(queryFn ? { queryFn } : {}) };
    return c.json(await draftPlan(deps, c.var.user, body));
  });

  // The Sunday reset (issue 110). What people said comes in with each step and is
  // never saved or logged. Only /reset/finish writes, and only what they approved.
  app.get("/reset", async (c) => {
    const weekOf = resetWeekOf(localDate(new Date(), tz));
    const state: ResetState = {
      enabled: config.anthropicApiKey !== null,
      weekOf,
      agenda: await resetAgenda({ db, timezone: tz, calendar }, c.var.user),
      done: lastReset(db, weekOf),
      models: CHAT_MODELS.map((m) => ({ ...m, capUsd: config.chatBudgets[m.value] })),
      defaults: defaultChoice(db, c.var.user.id),
    };
    return c.json(state);
  });
  // What its owner says about a chore that keeps waiting (docs/redesign/PLAN.md).
  app.post("/chores/:id/slip", async (c) => {
    const body = slipAnswer.parse(await c.req.json());
    const choreId = id.parse(c.req.param("id"));
    const { undoId, handoff } = answerSlip(db, c.var.actor, tz, choreId, body);
    if (handoff) later(handoffAsked(db, notifier, handoff));
    return c.json({ undoId });
  });
  /** One step of a long talk, as a stream. The reset and Tell Cody share it. */
  const talkStream = <Step>(
    c: Context<Env>,
    { model, effort, ...body }: z.infer<typeof resetStep>,
    run: (
      deps: ChatDeps,
      me: User,
      request: TalkRequest,
      abort: AbortController,
    ) => AsyncIterable<TalkEvent<Step>>,
  ) => {
    // Refuse a secret with a status code, before the stream starts.
    guardWrite(body.talk, ...body.answers.map((a) => a.answer));
    const deps = { db, config, notifier, calendar, weather, ...(queryFn ? { queryFn } : {}) };
    const fallback = defaultChoice(db, c.var.user.id);
    const choice = { model: model ?? fallback.model, effort: effort ?? fallback.effort };
    return streamSSE(c, async (stream) => {
      const abort = new AbortController();
      // Someone who closed the page doesn't need the answer, so stop paying for it.
      stream.onAbort(() => abort.abort());
      const write = (event: TalkEvent<Step>) => stream.writeSSE({ data: JSON.stringify(event) });
      const beat = setInterval(() => void write({ type: "waiting" }), WAITING_MS);
      try {
        for await (const event of run(deps, c.var.user, { ...body, choice }, abort)) {
          await write(event);
        }
      } finally {
        clearInterval(beat);
      }
    });
  };
  app.post("/reset/step", async (c) =>
    talkStream(c, resetStep.parse(await c.req.json()), planWeek),
  );
  app.post("/reset/finish", async (c) => {
    const body = resetFinish.parse(await c.req.json());
    const { given, ...saved } = finishReset(db, c.var.user, tz, body);
    later(resetAssigned(db, notifier, c.var.user, given));
    return c.json(saved satisfies ResetSaved, 201);
  });

  // Tell Cody (issue 109). What people said is never saved or logged, as above. One
  // save keeps everything, and /check is where people go through it afterwards.
  app.get("/tell", (c) => {
    const state: TellState = {
      enabled: config.anthropicApiKey !== null,
      models: CHAT_MODELS.map((m) => ({
        ...m,
        capUsd: config.chatBudgets[m.value] * TELL_BUDGET,
      })),
      defaults: defaultChoice(db, c.var.user.id),
    };
    return c.json(state);
  });
  app.post("/tell/step", async (c) => talkStream(c, tellStep.parse(await c.req.json()), tellCody));
  app.post("/tell/finish", async (c) =>
    c.json(finishTell(db, c.var.user, tz, tellFinish.parse(await c.req.json())), 201),
  );

  // What Cody made that nobody has checked. Each change says which history line
  // undoes it, so the page can offer that at once.
  app.get("/check", (c) => c.json(toCheck(db, tz, c.var.user.id)));
  app.post("/check/keep", async (c) => {
    const { items } = checkKeep.parse(await c.req.json());
    return c.json(keepMade(db, c.var.actor, tz, items));
  });
  app.post("/check/remove", async (c) =>
    c.json(removeMade(db, c.var.actor, tz, checkItem.parse(await c.req.json()))),
  );

  // Events Cody offers to make a plan for (issue 206).
  const offerDeps = { db, config, timezone: tz, calendar, ...(queryFn ? { queryFn } : {}) };
  app.get("/plans/offers", async (c) => c.json(await offersFor(offerDeps, c.var.user.id)));
  app.post("/plans/offers/:id/hide", async (c) => {
    const actor = { userId: c.var.user.id, via: "app" as const };
    await hideOffer(offerDeps, actor, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });
  // "Make a plan" with no list written yet. Saves nothing, like any other draft.
  app.post("/plans/offers/:id/draft", async (c) => {
    const offer = await getOffer(offerDeps, c.var.user.id, id.parse(c.req.param("id")));
    return c.json(offer.draft ?? (await draftOffer(offerDeps, c.var.user, offer)));
  });
  // The plan's event moved on the calendar. It moves only when a person says so.
  app.get("/plans/:id/moved", async (c) =>
    c.json({ eventOn: await movedTo(offerDeps, id.parse(c.req.param("id"))) }),
  );
  app.post("/plans/:id/moved", async (c) => {
    const { eventOn, move } = planMoved.parse(await c.req.json());
    return c.json(answerMove(db, c.var.actor, tz, id.parse(c.req.param("id")), eventOn, move));
  });
  app.patch("/plans/:id", async (c) => {
    const body = planUpdate.parse(await c.req.json());
    return c.json(updatePlan(db, c.var.actor, tz, id.parse(c.req.param("id")), body));
  });
  // The event is over: keep some of what is left, drop the rest (issue 204).
  app.post("/plans/:id/close", async (c) => {
    const { keep } = planClose.parse(await c.req.json());
    return c.json(closePlan(db, c.var.actor, tz, id.parse(c.req.param("id")), keep));
  });
  app.delete("/plans/:id", (c) => {
    archivePlan(db, c.var.actor, tz, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });

  // Plan templates (issue 203). A plan starts from one through POST /plans, with
  // its templateId. The last three save a plan back.
  app.get("/plan-templates", (c) => c.json(listPlanTemplates(db)));
  app.patch("/plan-templates/:id", async (c) => {
    const body = z.object({ title: text }).parse(await c.req.json());
    return c.json(updatePlanTemplate(db, c.var.actor, id.parse(c.req.param("id")), body));
  });
  app.put("/plan-templates/:id", async (c) => {
    const body = templateUpdate.parse(await c.req.json());
    return c.json(updatePlanTemplate(db, c.var.actor, id.parse(c.req.param("id")), body));
  });
  app.delete("/plan-templates/:id", (c) => {
    archivePlanTemplate(db, c.var.actor, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });
  app.post("/plans/:id/template", async (c) => {
    const body = templateFromPlan.parse(await c.req.json());
    return c.json(saveAsTemplate(db, c.var.actor, tz, id.parse(c.req.param("id")), body), 201);
  });
  app.get("/plans/:id/template-changes", (c) =>
    c.json(changesForTemplate(db, c.var.actor, tz, id.parse(c.req.param("id")))),
  );
  app.put("/plans/:id/template", async (c) => {
    const { leaveOut } = templateFromPlanUpdate.parse(await c.req.json());
    return c.json(
      updateTemplateFromPlan(db, c.var.actor, tz, id.parse(c.req.param("id")), leaveOut),
    );
  });

  // One round of a chore, handed to someone else (issue 177).
  app.get("/handoffs", (c) => c.json(listHandoffs(db, c.var.user.id)));
  app.post("/chores/:id/handoff", async (c) => {
    const { toId } = handoffAsk.parse(await c.req.json());
    const handoff = askHandoff(db, c.var.actor, tz, id.parse(c.req.param("id")), toId);
    later(handoffAsked(db, notifier, handoff));
    return c.json(handoff, 201);
  });
  const handoffSteps = {
    accept: acceptHandoff,
    decline: declineHandoff,
    cancel: cancelHandoff,
    "give-back": giveBackHandoff,
  };
  for (const [path, run] of Object.entries(handoffSteps)) {
    // The notification's buttons POST here too, with the notification as the body.
    app.post(`/handoffs/:id/${path}`, (c) => {
      const handoff = run(db, c.var.actor, id.parse(c.req.param("id")));
      later(handoffAnswered(db, notifier, handoff));
      return c.json(handoff);
    });
  }

  app.get("/settings", (c) => c.json(repo.resolveSettings(db, c.var.user.id)));
  app.put("/settings/:key", async (c) => {
    const body = settingUpdate.parse(await c.req.json());
    const target = { userId: body.scope === "family" ? null : c.var.user.id };
    repo.setSetting(db, c.var.actor, target, c.req.param("key"), body.value);
    return c.json(repo.resolveSettings(db, c.var.user.id));
  });

  // Feedback about the app. The first call only sorts what they said, and saves nothing. The
  // second takes the text they approved.
  app.post("/feedback/draft", async (c) => {
    const { words, place, attachmentIds } = feedbackWords.parse(await c.req.json());
    return c.json(await draftFeedback(dinnerDeps(), c.var.user, words, place, attachmentIds));
  });
  app.post("/feedback", async (c) => {
    const { items, place, attachmentIds } = feedbackItems.parse(await c.req.json());
    const ids = saveFeedback(db, { userId: c.var.user.id, via: "app" }, items, place, {
      dir: feedbackDir(config.dataDir),
      attachmentIds,
    });
    await sendWaiting(db, issues);
    return c.json({ sent: sentFeedback(db, ids) }, 201);
  });

  app.get("/weather", async (c) => c.json(await weatherNow(db, weather, tz)));
  // The same for a device with its own weather. Cody keeps nothing about it but the answers of
  // the weather services, in memory.
  app.post("/weather", async (c) => {
    const { device } = forDevice.parse(await c.req.json());
    return c.json(await weatherNow(db, weather, tz, device));
  });
  // The device moved or turned it off.
  app.post("/weather/forget", async (c) => {
    weather.forget(forDevice.parse(await c.req.json()).device);
    return c.body(null, 204);
  });
  // A POST, so what somebody types about where they live is in no address and no log.
  app.post("/weather/towns", async (c) => {
    const { text } = townSearch.parse(await c.req.json());
    guardWrite(text);
    return c.json(await weather.search(text));
  });
  app.put("/weather/town", async (c) => {
    setTown(db, c.var.actor, townChoice.parse(await c.req.json()));
    return c.json(await weatherNow(db, weather, tz));
  });
  app.get("/weather/page", async (c) => c.json(await weatherPage(db, weather, tz)));
  // Today's brief shows the hours in the family's town. It says nothing about where that is.
  app.get("/weather/hours", async (c) =>
    c.json({ forecast: await townForecast(db, weather, tz, new Date()) }),
  );
  app.post("/weather/page", async (c) => {
    const { device } = forDevice.parse(await c.req.json());
    return c.json(await weatherPage(db, weather, tz, Date.now(), device));
  });
  app.get("/weather/rain", async (c) => c.json({ rain: await rainPage(db, weather, tz) }));
  app.post("/weather/rain", async (c) => {
    const { device } = forDevice.parse(await c.req.json());
    return c.json({ rain: await rainPage(db, weather, tz, device) });
  });
  app.get("/weather/radar", async (c) => c.json(await radarPage(db, weather, tz)));
  app.post("/weather/radar", async (c) => {
    const { device } = forDevice.parse(await c.req.json());
    return c.json(await radarPage(db, weather, tz, device));
  });
  // One picture. Its name is random, so this address says nothing about where it is.
  app.get("/weather/radar/:id", async (c) => {
    const bytes = await weather.radarPicture(z.uuid().parse(c.req.param("id")));
    if (!bytes) return c.json({ error: "That picture isn't there anymore." }, 404);
    return c.body(new Uint8Array(bytes), 200, {
      "content-type": "image/png",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    });
  });
  app.post("/weather/places/find", async (c) => {
    const { kind, text } = placeSearch.parse(await c.req.json());
    guardWrite(text);
    return c.json(
      await (kind === "mountain"
        ? weather.findMountains(text)
        : weather.findStations(text, readTown(db))),
    );
  });
  app.post("/weather/places", async (c) => {
    const choice = placeChoice.parse(await c.req.json());
    if (choice.kind === "mountain") addPlace(db, c.var.actor, { ...choice, station: null });
    else {
      const found = await weather.station(choice.station);
      addPlace(db, c.var.actor, { ...found, zone: found.zone ?? tz });
    }
    return c.json(await weatherPage(db, weather, tz));
  });
  app.delete("/weather/places/:id", async (c) => {
    removePlace(db, c.var.actor, id.parse(c.req.param("id")));
    return c.json(await weatherPage(db, weather, tz));
  });

  app.get("/jobs", (c) => c.json(jobStatuses(db)));
  // Everyone in the family sees what Cody costs, not only adults (issue 137).
  app.get("/agent/spend", (c) =>
    c.json({ ...repo.agentSpend(db, tz), limitUsd: monthlyLimit(db) }),
  );
  // The page "What Cody costs" (issue 144). None of these answers names a person.
  app.get("/agent/costs", (c) => c.json(costReport(db, tz, costRange.parse(c.req.query()))));
  app.get("/agent/costs/months", (c) => c.json(costMonths(db, tz, 6)));
  app.get("/agent/costs/runs", (c) =>
    c.json(costRuns(db, tz, costRange.and(runsQuery).parse(c.req.query()))),
  );

  // Chats are private: every route below reads and writes only the person's own.
  const chatState = (userId: number, conversationId: number | null): ChatState => {
    const conversation =
      conversationId === null
        ? latestConversation(db, userId)
        : getConversation(db, userId, conversationId);
    return {
      enabled: config.anthropicApiKey !== null,
      conversation,
      messages: conversation ? listChat(db, userId, conversation.id) : [],
      models: CHAT_MODELS.map((m) => ({ ...m, capUsd: config.chatBudgets[m.value] })),
      defaults: defaultChoice(db, userId),
    };
  };
  /** The chat the person used last. */
  app.get("/chat", (c) => c.json(chatState(c.var.user.id, null)));
  app.post("/chat", async (c) => {
    const body = chatMessage.parse(await c.req.json());
    const me = c.var.user;
    if (isBusy(me.id)) return c.json({ error: "Cody is still answering your last message." }, 409);
    const conversationId = body.conversationId ?? null;
    if (conversationId !== null) getConversation(db, me.id, conversationId);
    // Refuse a bad file list with a status code, before the stream starts.
    checkUnsent(db, me.id, body.attachmentIds);
    if (!body.text && body.attachmentIds.length === 0) {
      return c.json({ error: "Type a message or attach a file." }, 400);
    }
    return streamSSE(c, async (stream) => {
      const deps = { db, config, notifier, calendar, weather, ...(queryFn ? { queryFn } : {}) };
      const choice = {
        ...(body.model ? { model: body.model } : {}),
        ...(body.effort ? { effort: body.effort } : {}),
      };
      const events = answer(deps, me, body.text, body.page ?? null, {
        conversationId,
        choice,
        attachmentIds: body.attachmentIds,
        device: body.device ?? null,
        noteId: body.noteId ?? null,
      });
      for await (const event of events) {
        await stream.writeSSE({ data: JSON.stringify(event) });
      }
    });
  });
  // Yes or no to the changes that wait on a card in the chat.
  app.post("/chat/changes", async (c) => {
    const { ids, conversationId, yes } = chatChanges.parse(await c.req.json());
    const me = c.var.user;
    getConversation(db, me.id, conversationId);
    const deps = { db, config, notifier, calendar, weather };
    return c.json({ did: await settleChanges(deps, me, conversationId, ids, yes) });
  });
  // One file per request, before the message that carries it. The body is the
  // file's bytes and the name is in the query, so no multipart parsing.
  app.post(
    "/chat/attachments",
    bodyLimit({
      maxSize: ATTACHMENT_MAX_BYTES,
      onError: (c) =>
        c.json({ error: `Cody takes files up to ${formatBytes(ATTACHMENT_MAX_BYTES)}.` }, 413),
    }),
    async (c) => {
      const { name } = uploadName.parse(c.req.query());
      const bytes = Buffer.from(await c.req.arrayBuffer());
      return c.json(saveAttachment(db, c.var.user.id, name, bytes), 201);
    },
  );
  app.get("/chat/attachments/:id", (c) => {
    const file = readAttachment(db, c.var.user.id, id.parse(c.req.param("id")));
    const inline = file.type.startsWith("image/") || file.type === "application/pdf";
    return c.body(new Uint8Array(file.data), 200, {
      "content-type": file.type.startsWith("text/") ? `${file.type}; charset=utf-8` : file.type,
      "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      // A file someone uploaded never runs as a page on Cody's origin.
      "content-security-policy": "sandbox",
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=86400",
    });
  });
  app.delete("/chat/attachments/:id", (c) => {
    deleteUnsent(db, c.var.user.id, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });
  app.get("/chat/conversations", (c) => {
    const { q } = chatSearch.parse(c.req.query());
    return c.json(listConversations(db, c.var.user.id, q));
  });
  app.get("/chat/conversations/:id", (c) =>
    c.json(chatState(c.var.user.id, id.parse(c.req.param("id")))),
  );
  app.patch("/chat/conversations/:id", async (c) => {
    const body = chatUpdate.parse(await c.req.json());
    const change = {
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.pinned !== undefined ? { pinned: body.pinned } : {}),
    };
    return c.json(updateConversation(db, c.var.user.id, id.parse(c.req.param("id")), change));
  });
  app.delete("/chat/conversations/:id", (c) => {
    const me = c.var.user;
    // An answer on its way would have nowhere to land.
    if (isBusy(me.id)) return c.json({ error: "Wait for Cody to finish answering." }, 409);
    deleteConversation(db, me.id, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });

  const briefDeps = {
    db,
    timezone: tz,
    calendar,
    notifier,
    writer: briefWriter,
    searcher: topicSearcher,
    weather,
  };
  const briefKind = z.enum(["morning", "weekly"]);
  const briefSearch = z.strictObject({
    text: z.string().max(BRIEF_SEARCH_MAX),
    before: id.nullable().default(null),
  });
  app.get("/briefs", (c) => c.json(briefsFor(briefDeps, c.var.user)));
  // Reading them. Each one takes whoever is asking, and somebody else's brief is not found. What
  // somebody searches for comes in the body, so it is in no address and no log.
  app.get("/briefs/read", (c) => {
    const kind = briefKind.nullable().parse(c.req.query("kind") ?? null);
    return c.json(readBrief(briefDeps, c.var.user, { kind }));
  });
  app.get("/briefs/read/:id", (c) =>
    c.json(readBrief(briefDeps, c.var.user, { id: id.parse(c.req.param("id")) })),
  );
  app.get("/briefs/months", (c) => c.json(briefMonths(db, c.var.user.id)));
  app.get("/briefs/months/:month", (c) => {
    const month = z.string().refine(isMonth, "Use a YYYY-MM month.").parse(c.req.param("month"));
    const before = id.nullable().parse(c.req.query("before") ?? null);
    return c.json(briefsInMonth(db, c.var.user.id, month, before));
  });
  app.post("/briefs/search", async (c) => {
    const { text, before } = briefSearch.parse(await c.req.json());
    return c.json(searchBriefs(db, c.var.user.id, text, before));
  });
  app.post("/briefs/:kind", async (c) => {
    const kind = briefKind.parse(c.req.param("kind"));
    await askForBrief(briefDeps, c.var.user, kind);
    return c.json(briefsFor(briefDeps, c.var.user), 201);
  });
  // "Your brief". What somebody chose goes to them and to nobody else, so none of these takes
  // a person: it is always whoever is asking.
  app.get("/briefs/mine", (c) => c.json(briefPage(briefDeps, c.var.user, config.briefModel)));
  app.put("/briefs/:kind/mine", async (c) => {
    const kind = briefKind.parse(c.req.param("kind"));
    const form = briefForm(kind).parse(await c.req.json());
    saveForm(db, c.var.actor, kind, form);
    return c.json(briefPage(briefDeps, c.var.user, config.briefModel));
  });
  app.post("/briefs/:kind/try", async (c) => {
    const kind = briefKind.parse(c.req.param("kind"));
    const form = briefForm(kind).parse(await c.req.json());
    return c.json(await tryBrief(briefDeps, c.var.user, kind, form));
  });

  const calendarQuery = z.object({
    from: z.string().refine(isYmd, "Use a YYYY-MM-DD date.").optional(),
    days: z.coerce.number().int().min(1).max(MAX_CALENDAR_DAYS).default(7),
  });
  app.get("/calendar", async (c) => {
    const { from, days } = calendarQuery.parse(c.req.query());
    return c.json(await calendar.range(from, days));
  });
  const googleId = z.string().min(1).max(1024);
  app.get("/calendar/events/:calendarId/:eventId", async (c) =>
    c.json(
      await calendar.details(
        googleId.parse(c.req.param("calendarId")),
        googleId.parse(c.req.param("eventId")),
      ),
    ),
  );
  // Chores come from Cody's own database, not Google, so they load apart from events.
  const choreRange = z.object({
    from: z.iso.date().optional(),
    // Six weeks covers a month grid.
    days: z.coerce.number().int().min(1).max(42).default(7),
  });
  app.get("/calendar/chores", (c) => {
    const { from, days } = choreRange.parse(c.req.query());
    return c.json(repo.choresByDay(db, tz, from ?? localDate(new Date(), tz), days, c.var.user.id));
  });
  const weekQuery = z.object({
    days: z.coerce.number().int().min(1).max(AHEAD_DAYS).default(WEEK_DAYS),
  });
  app.get("/week", (c) => {
    const { days } = weekQuery.parse(c.req.query());
    return c.json(week(db, tz, c.var.user.id, new Date(), days));
  });

  // Tonight's list. Each change answers with the evening as it is now.
  const evening = (userId: number) => tonight(db, tz, userId);
  app.get("/tonight", (c) => c.json(evening(c.var.user.id)));
  app.put("/tonight/minutes", async (c) => {
    const { minutes } = eveningMinutes.parse(await c.req.json());
    setTonightMinutes(db, c.var.actor, tz, c.var.user.id, minutes);
    return c.json(evening(c.var.user.id));
  });
  app.put("/tonight/usual", async (c) => {
    const { usual } = usualWeek.parse(await c.req.json());
    setUsualEvenings(db, c.var.actor, tz, c.var.user.id, usual);
    return c.json(evening(c.var.user.id));
  });
  app.put("/tonight/chores/:id", (c) => {
    addToTonight(db, c.var.actor, tz, c.var.user.id, id.parse(c.req.param("id")));
    return c.json(evening(c.var.user.id));
  });
  // "Not tonight". It says when the chore is back.
  app.post("/tonight/chores/:id/later", (c) => {
    const { user, actor } = c.var;
    const backOn = notTonight(db, actor, tz, user.id, id.parse(c.req.param("id")));
    return c.json({ backOn, evening: evening(user.id) } satisfies PutOff);
  });
  // Doing somebody else's chore for them, and telling them so.
  app.post("/tonight/chores/:id/instead", (c) => {
    const { user, actor } = c.var;
    const handoff = doInstead(db, actor, tz, user.id, id.parse(c.req.param("id")));
    if (handoff) later(handoffAnswered(db, notifier, handoff));
    return c.json(evening(user.id));
  });
  app.delete("/tonight/chores/:id", (c) => {
    takeOffTonight(db, c.var.actor, tz, c.var.user.id, id.parse(c.req.param("id")));
    return c.json(evening(c.var.user.id));
  });

  /** The same actor object, because Undo finds a request's change by it. Here it is always a person. */
  const personOf = (c: Context<Env>) => c.var.actor as repo.Actor & { userId: number };
  const withDay = <T extends { backOn?: string | null | undefined }>(note: T): T =>
    note.backOn === "surprise" ? { ...note, backOn: surpriseDay(localDate(new Date(), tz)) } : note;
  // What the person was in the middle of, and the notes that come back.
  app.get("/notes/today", (c) => c.json(notesToday(db, c.var.user.id, localDate(new Date(), tz))));
  app.post("/notes/keep", async (c) => {
    const { ids } = noteKeep.parse(await c.req.json());
    for (const note of ids) keepNote(db, c.var.user.id, note);
    return c.json({ ok: true });
  });
  app.post("/notes/:id/photos", async (c) => {
    const { pictureIds } = notePictures.parse(await c.req.json());
    return c.json(addPhotos(db, personOf(c), id.parse(c.req.param("id")), pictureIds), 201);
  });
  // Whoever may read the note may see its photos. Nobody else, and no browser keeps one.
  app.get("/notes/:id/photos/:photo", (c) => {
    const note = id.parse(c.req.param("id"));
    const { type, data } = notePhoto(db, c.var.user.id, note, id.parse(c.req.param("photo")));
    return c.body(new Uint8Array(data), 200, {
      "content-type": type,
      "content-security-policy": "sandbox",
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
    });
  });
  app.delete("/notes/:id/photos/:photo", (c) => {
    const note = id.parse(c.req.param("id"));
    return c.json(removePhoto(db, personOf(c), note, id.parse(c.req.param("photo"))));
  });
  app.post("/notes/:id/photos/:photo/read", async (c) => {
    const note = id.parse(c.req.param("id"));
    const photo = id.parse(c.req.param("photo"));
    return c.json(await readPhoto(dinnerDeps(), c.var.user, note, photo));
  });
  // Cody sorts a note once it is saved, or when somebody taps Sort.
  app.post("/notes/:id/sort", async (c) => {
    const { asked } = noteSort.parse(await c.req.json());
    const noteId = id.parse(c.req.param("id"));
    return c.json(await sortNote(dinnerDeps(), c.var.user, noteId, asked));
  });
  // What the person takes of what Cody found. None of it settles it too.
  app.post("/notes/:id/finds", async (c) => {
    const { take } = noteTake.parse(await c.req.json());
    return c.json(takeFinds(db, personOf(c), tz, id.parse(c.req.param("id")), take));
  });
  app.post("/notes/ask", async (c) => {
    const { question, includeSensitive } = noteQuestion.parse(await c.req.json());
    guardWrite(question);
    const answer = await askNotes(dinnerDeps(), c.var.user, question, includeSensitive);
    if (!answer) return c.json({ error: "Cody couldn't answer that just now. Try again." }, 503);
    return c.json(answer);
  });
  // What Cody knows, then the person's own notes and the ones shared with them.
  app.get("/notes", (c) => c.json([...listNotes(db), ...ownNotes(db, c.var.user.id)]));
  app.post("/notes", async (c) => {
    const json = await c.req.json();
    if (json?.own === true) {
      const { own: _, pictureIds, ...note } = ownNote.parse(json);
      return c.json(noteWithPhotos(db, personOf(c), withDay(note), pictureIds), 201);
    }
    const body = noteCreate.parse(json);
    return c.json(createNote(db, c.var.actor, body), 201);
  });
  app.patch("/notes/:id", async (c) => {
    const body = noteUpdate.parse(await c.req.json());
    return c.json(updateNote(db, c.var.actor, id.parse(c.req.param("id")), withDay(body)));
  });
  app.delete("/notes/:id", (c) => {
    archiveNote(db, c.var.actor, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });

  // The questionnaire on the Notes page, for the person asking.
  app.get("/questionnaire", (c) => c.json({ done: questionnaireDone(db, c.var.user.id) }));
  app.post("/questionnaire", async (c) => {
    const { answers } = questionnaireAnswers.parse(await c.req.json());
    return c.json(answerQuestionnaire(db, c.var.actor, c.var.user, answers), 201);
  });
  app.post("/questionnaire/skip", (c) => {
    skipQuestionnaire(db, c.var.actor, c.var.user);
    return c.body(null, 204);
  });

  app.get("/perks", (c) => c.json(listPerks(db, tz)));
  app.get("/perks/library", (c) => c.json(perkLibrary(db, tz)));
  // Ask Cody for perks (issue 138). Proposing saves nothing. Confirming saves the offers.
  app.get("/perks/suggest", (c) => c.json({ enabled: config.anthropicApiKey !== null }));
  app.post("/perks/suggest", async (c) => {
    const body = perkSuggest.parse(await c.req.json());
    const deps = { db, config, notifier, calendar, weather, ...(queryFn ? { queryFn } : {}) };
    return c.json(await proposePerks(deps, c.var.user, body.span, body.ideas));
  });
  app.post("/perks/offers", async (c) => {
    const body = perkOffers.parse(await c.req.json());
    const actor: repo.Actor = body.fromCody ? { userId: c.var.user.id, via: "cody" } : c.var.actor;
    const offer = offerPerks(db, actor, tz, { span: body.span, items: body.items });
    later(perksOffered(db, notifier, c.var.user.id, offer));
    return c.json(offer, 201);
  });
  // Offer a past perk again by hand, at its own title and price.
  app.post("/perks/:id/offer", async (c) => {
    const { span } = z.object({ span: perkSpan }).parse(await c.req.json());
    const perkId = id.parse(c.req.param("id"));
    const perk = perkLibrary(db, tz).find((p) => p.id === perkId);
    if (!perk) throw new repo.NotFoundError(`No perk ${perkId}`);
    const offer = offerPerks(db, c.var.actor, tz, {
      span,
      items: [{ perkId, title: perk.title, price: perk.price }],
    });
    later(perksOffered(db, notifier, c.var.user.id, offer));
    return c.json(offer, 201);
  });
  app.post("/perks", async (c) => {
    const body = perkCreate.parse(await c.req.json());
    return c.json(createPerk(db, c.var.actor, body), 201);
  });
  app.patch("/perks/:id", async (c) => {
    const body = perkCreate.partial().parse(await c.req.json());
    return c.json(updatePerk(db, c.var.actor, id.parse(c.req.param("id")), body));
  });
  app.delete("/perks/:id", (c) => {
    archivePerk(db, c.var.actor, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });
  app.post("/perks/:id/buy", (c) => {
    const purchase = buyPerk(db, c.var.actor, id.parse(c.req.param("id")), tz);
    later(perkBought(db, notifier, purchase));
    return c.json(purchase, 201);
  });
  // Perks the signed-in person bought and hasn't used yet (issue 174).
  app.get("/perks/owned", (c) => c.json(ownedPerks(db, c.var.user.id)));
  app.post("/perks/owned/:id/use", (c) => {
    const use = usePerk(db, c.var.actor, id.parse(c.req.param("id")));
    later(perkUsed(db, notifier, use));
    return c.json(use);
  });

  app.get("/sessions", (c) => c.json(repo.listOpenSessions(db)));
  // The signed-in person's bests only. There is no leaderboard between people.
  app.get("/sessions/bests", (c) =>
    c.json(bestTimes(repo.listDoneSessions(db, { userId: c.var.user.id }), c.var.user.id)),
  );
  app.post("/sessions/:id/stop", (c) =>
    c.json(repo.stopSession(db, c.var.actor, id.parse(c.req.param("id")))),
  );

  app.get("/timer", (c) => c.json(repo.latestTimer(db)));
  app.post("/timer", async (c) => {
    const { minutes } = z
      .object({ minutes: z.number().int().min(1).max(60).default(15) })
      .parse(await c.req.json().catch(() => ({})));
    const before = repo.latestTimer(db);
    const timer = repo.startTimer(db, c.var.actor, minutes);
    if (timer.id !== before?.id) later(timerStarted(db, notifier, config, c.var.user, timer));
    return c.json(timer, 201);
  });
  app.post("/timer/stop", (c) => c.json(repo.stopTimer(db, c.var.actor)));

  app.get("/push/key", (c) => c.json({ publicKey: notifier.publicKey }));
  app.post("/push/subscriptions", async (c) => {
    saveSubscription(db, c.var.user.id, pushSubscription.parse(await c.req.json()));
    return c.body(null, 204);
  });
  app.delete("/push/subscriptions", async (c) => {
    const { endpoint } = z.object({ endpoint: z.string() }).parse(await c.req.json());
    deleteSubscription(db, c.var.user.id, endpoint);
    return c.body(null, 204);
  });
  app.post("/push/test", async (c) => {
    const delivered = await notifyUser(db, notifier, c.var.user.id, {
      title: "Cody",
      body: "Notifications work on this device.",
      url: "/settings",
      tag: "test",
    });
    return c.json({ delivered });
  });

  return app;
}
