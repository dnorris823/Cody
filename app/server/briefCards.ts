// The cards in a brief. Code fills each one from the same data the app has, and no word in them
// comes from the model that writes the brief. A part that is off has no card, and neither has
// one with nothing in it.

import type {
  BriefBlock,
  BriefCard,
  CardChore,
  CardDay,
  CardEvent,
  CardPart,
  Placed,
  TextBlock,
} from "../shared/briefBlocks.ts";
import { longDate } from "../shared/briefBlocks.ts";
import { type BriefForm, cardParts, hasPart } from "../shared/briefs.ts";
import { dayOf, type Forecast } from "../shared/forecast.ts";
import { minutesFor } from "../shared/load.ts";
import { mealFacts } from "../shared/meals.ts";
import { scanForNeverStore } from "../shared/neverStore.ts";
import { goesFirst, isMinimum } from "../shared/tags.ts";
import { isTask } from "../shared/tasks.ts";
import type { BriefKind, CalendarDay, CalendarEvent, Chore, User } from "../shared/types.ts";
import {
  choresFor,
  choresTomorrow,
  doneSince,
  dueSoon,
  lookBack,
  plansAhead,
  tonightFor,
  waitingFor,
} from "./briefFacts.ts";
import { addDays } from "./calendar.ts";
import type { Db } from "./db.ts";
import { openGroceries } from "./groceries.ts";
import { dinnerOn, dinnerWeek } from "./meals.ts";

/** What the cards need that isn't in the database. Each is null or empty when its part is off. */
export interface CardFacts {
  user: User;
  today: string;
  days: CalendarDay[] | null;
  tomorrow: CalendarDay[] | null;
  forecast: Forecast | null;
  /** The forecast in one sentence, as the brief has always said it. */
  sky: string | null;
  offers: string | null;
  topics: Extract<BriefCard, { is: "topics" }>["topics"];
  ideas: string[];
  fun: Omit<Extract<BriefCard, { is: "fun" }>, "is"> | null;
}

/**
 * An event's title, as long as Cody may keep it. A card has every event of the day, so one with
 * a password in it would cost somebody their brief each time.
 */
const keepable = (text: string): string =>
  scanForNeverStore(text).length > 0 ? "Something Cody doesn't keep" : text;

const toEvent = (e: CalendarEvent, day: readonly CalendarEvent[]): CardEvent => ({
  // Google's own name for it. A run of digits in one may look like a card number.
  key: scanForNeverStore(e.key).length > 0 ? `${day.indexOf(e)}` : e.key,
  title: keepable(e.title),
  time: e.time,
  allDay: e.allDay,
  start: e.start,
  end: e.end,
  color: e.color,
  calendar: keepable(e.calendar),
  clash: e.overlapsWith.some((key) => day.some((other) => other.key === key)),
});
const toDays = (days: CalendarDay[]): CardDay[] =>
  days.map((d) => ({ date: d.date, events: d.events.map((e) => toEvent(e, d.events)) }));

const toChore = (c: Chore): CardChore => ({
  id: c.id,
  title: c.title,
  note: [
    isMinimum(c) ? "On the minimum list" : goesFirst(c) ? "Goes first" : "",
    isTask(c) && c.dueOn !== null ? `Due by ${longDate(c.dueOn)}` : "",
  ]
    .filter(Boolean)
    .join(". "),
  minutes: minutesFor(c),
});

type Maker = () => BriefCard | null;

/** Every card this brief can have, by its part. */
export function makeCards(
  db: Db,
  timezone: string,
  kind: BriefKind,
  form: BriefForm,
  facts: CardFacts,
  now: Date,
): Map<CardPart, BriefCard> {
  const { user, today } = facts;
  let kept: Chore[] | null = null;
  const all = () => {
    kept ??= choresFor(db, timezone, user.id, now);
    return kept;
  };
  const evening = () => tonightFor(db, timezone, user.id, now, all());
  const make: Record<CardPart, Maker> = {
    events: () => {
      const { days } = facts;
      if (days !== null && !days.some((d) => d.events.length > 0)) return null;
      return { is: "events", kind, date: today, days: days && toDays(days) };
    },
    chores: () => {
      const { minutes, chores } = evening();
      return chores.length > 0 ? { is: "chores", minutes, chores: chores.map(toChore) } : null;
    },
    soon: () => {
      const tonights = hasPart(kind, form, "chores") ? evening().onIt : new Set<number>();
      const chores = dueSoon(db, user.id, today, all(), tonights);
      return chores.length > 0 ? { is: "soon", chores: chores.map(toChore) } : null;
    },
    waiting: () => {
      const chores = waitingFor(all(), user.id);
      return chores.length > 0 ? { is: "waiting", chores: chores.map(toChore) } : null;
    },
    dinner: () => {
      const dinner = dinnerOn(db, today);
      if (!dinner && !dinnerWeek(db, timezone, now).any) return null;
      return {
        is: "dinner",
        name: dinner?.name ?? null,
        facts: dinner?.kind === "meal" ? mealFacts(dinner) : "",
      };
    },
    weather: () => {
      const { forecast, sky } = facts;
      if (!forecast || !sky) return null;
      return {
        is: "weather",
        at: forecast.at,
        said: sky,
        zone: timezone,
        hours: forecast.hours
          .filter((h) => dayOf(h.at, timezone) === today)
          .map(({ at, temperature, chance, light, kind, strength, cloud, wind, gusts }) => ({
            at,
            temperature,
            chance,
            light,
            kind,
            strength,
            cloud,
            wind,
            gusts,
          })),
      };
    },
    offers: () => (facts.offers ? { is: "offers", text: facts.offers } : null),
    tomorrow: () => {
      const [day] = facts.tomorrow ? toDays(facts.tomorrow) : [];
      const chores = choresTomorrow(db, timezone, user.id, now).map(toChore);
      const events = facts.tomorrow === null ? null : (day?.events ?? []);
      if (events?.length === 0 && chores.length === 0) return null;
      return { is: "tomorrow", date: addDays(today, 1), events, chores };
    },
    groceries: () => ({
      is: "groceries",
      items: openGroceries(db).map((i) => [i.amount, i.name].filter(Boolean).join(" ")),
    }),
    plans: () => {
      const plans = plansAhead(db, today).map((p) => ({
        id: p.id,
        title: p.title,
        on: p.eventOn,
        ends: p.endsOn,
        tasks: p.tasks,
        left: p.tasks - p.done,
      }));
      return plans.length > 0 ? { is: "plans", date: today, plans } : null;
    },
    done: () => {
      const done = doneSince(db, new Date(now.getTime() - 7 * 86_400_000));
      const titles = [...new Set(done.map((d) => d.title))];
      return titles.length > 0 ? { is: "done", titles } : null;
    },
    back: () => {
      const days = lookBack(db, timezone, kind, today);
      return days.length > 0 ? { is: "back", kind, days } : null;
    },
    topics: () => (facts.topics.length > 0 ? { is: "topics", topics: facts.topics } : null),
    ideas: () => (facts.ideas.length > 0 ? { is: "ideas", kind, ideas: facts.ideas } : null),
    fun: () => (facts.fun ? { is: "fun", ...facts.fun } : null),
  };
  const cards = new Map<CardPart, BriefCard>();
  for (const part of cardParts(kind, form) as CardPart[]) {
    const card = make[part]();
    if (card) cards.set(part, card);
  }
  return cards;
}

/** The cards in the text where the model put them, and the rest at the end. */
export function withCards(
  text: Placed[],
  cards: ReadonlyMap<CardPart, BriefCard>,
  notes: string[],
): BriefBlock[] {
  const left = new Map(cards);
  const blocks = text.flatMap((block): BriefBlock[] => {
    if (block.t !== "place") return [block];
    const card = left.get(block.part);
    left.delete(block.part);
    return card ? [{ t: "card", card }] : [];
  });
  return [
    ...blocks,
    ...notes.map((text): TextBlock => ({ t: "note", text })),
    ...[...left.values()].map((card): BriefBlock => ({ t: "card", card })),
  ];
}
